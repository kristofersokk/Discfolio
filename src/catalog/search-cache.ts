import { createHash } from 'node:crypto';
import { MikroORM } from '@mikro-orm/sqlite';
import { albumSearchSchema, artistSearchSchema } from './schemas.ts';
import { CatalogError } from './catalog-error.ts';
import { searchAlbums, type AlbumSearchPage } from './musicbrainz-albums.ts';
import { searchArtists, type ArtistSearchPage } from './musicbrainz-artists.ts';
import { createDatabaseConfig } from '@/db/config';
import { CatalogSearchCacheEntity } from '@/db/entities';
import { queueWrite } from '@/db/write-queue';

const FRESH_FOR = 24 * 60 * 60 * 1000;
const RETAIN_FOR = 30 * 24 * 60 * 60 * 1000;

type SearchKind = 'artist' | 'album';
type SearchPage = AlbumSearchPage | ArtistSearchPage;

function cacheIdentity(
    kind: SearchKind,
    values: object,
): {
    id: string;
    queryHash: string;
    offset: number;
} {
    const normalized = JSON.stringify(
        Object.fromEntries(
            Object.entries(values).filter(([key]) => key !== 'offset'),
        ),
    );
    const queryHash = createHash('sha256').update(normalized).digest('hex');
    const offset = 'offset' in values ? Number(values.offset) : 0;
    return {
        id: `${kind}:${queryHash}:${offset}`,
        queryHash,
        offset,
    };
}

async function loadCachedPage(
    kind: SearchKind,
    values: object,
): Promise<{ page: SearchPage; completedAt: string } | null> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const em = orm.em.fork();
        const expiresBefore = new Date(Date.now() - RETAIN_FOR).toISOString();
        await queueWrite(orm, (write) =>
            write.nativeDelete(CatalogSearchCacheEntity, {
                completedAt: { $lt: expiresBefore },
            }),
        );
        const { id } = cacheIdentity(kind, values);
        const cached = await em.findOne(CatalogSearchCacheEntity, { id });
        if (!cached) return null;
        const age = Date.now() - Date.parse(cached.completedAt);
        if (!Number.isFinite(age) || age >= RETAIN_FOR) {
            await queueWrite(orm, (write) =>
                write.nativeDelete(CatalogSearchCacheEntity, { id }),
            );
            return null;
        }
        return {
            page: cached.page as SearchPage,
            completedAt: cached.completedAt,
        };
    } finally {
        await orm.close();
    }
}

async function saveSearchPage(
    kind: SearchKind,
    values: object,
    page: SearchPage,
): Promise<string> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const completedAt = new Date(Date.now()).toISOString();
        const identity = cacheIdentity(kind, values);
        await queueWrite(orm, (em) =>
            em.upsert(CatalogSearchCacheEntity, {
                ...identity,
                kind,
                page,
                completedAt,
            }),
        );
        return completedAt;
    } finally {
        await orm.close();
    }
}

function cachedResponse<T extends SearchPage>(
    page: T,
    cacheState: 'fresh' | 'stale' | 'live',
    cachedAt?: string,
): T & { cacheState: 'fresh' | 'stale' | 'live'; cachedAt?: string } {
    return {
        ...page,
        cacheState,
        ...(cachedAt ? { cachedAt } : {}),
    };
}

async function fetchAndCache<T extends SearchPage>(
    kind: SearchKind,
    values: object,
    fetchPage: () => Promise<T>,
): Promise<T & { cacheState: 'live'; cachedAt?: string }> {
    const page = await fetchPage();
    try {
        const cachedAt = await saveSearchPage(kind, values, page);
        return { ...page, cacheState: 'live', cachedAt };
    } catch {
        console.warn('Search cache is unavailable; returning live results.');
        return { ...page, cacheState: 'live' };
    }
}

async function searchWithCache<T extends SearchPage>(
    kind: SearchKind,
    values: object,
    refresh: boolean,
    fetchPage: () => Promise<T>,
): Promise<
    T & {
        cacheState: 'fresh' | 'stale' | 'live';
        cachedAt?: string;
        refreshFailed?: boolean;
    }
> {
    let cached: { page: SearchPage; completedAt: string } | null;
    try {
        cached = await loadCachedPage(kind, values);
    } catch {
        console.warn('Search cache is unavailable; using the live catalog.');
        return fetchAndCache(kind, values, fetchPage);
    }
    const age = cached ? Date.now() - Date.parse(cached.completedAt) : Infinity;
    const saved =
        cached && age < RETAIN_FOR
            ? cachedResponse(
                  cached.page as T,
                  age >= 0 && age < FRESH_FOR ? 'fresh' : 'stale',
                  cached.completedAt,
              )
            : null;
    if (saved && !refresh) return saved;
    try {
        return await fetchAndCache(kind, values, fetchPage);
    } catch (error) {
        if (!saved) throw error;
        // The saved page hides the error from the route, which logs these.
        if (!(error instanceof CatalogError))
            console.error(`Refreshing the ${kind} search failed:`, error);
        return { ...saved, refreshFailed: true };
    }
}

export async function searchArtistPage(
    input: unknown,
    refresh = false,
    signal?: AbortSignal,
) {
    const parsed = artistSearchSchema.safeParse(input);
    if (!parsed.success)
        throw new CatalogError(
            parsed.error.issues[0]?.message ?? 'Invalid search input.',
            400,
        );

    return searchWithCache('artist', parsed.data, refresh, () =>
        searchArtists(parsed.data, signal),
    );
}

export async function searchAlbumPage(
    input: unknown,
    refresh = false,
    signal?: AbortSignal,
) {
    const parsed = albumSearchSchema.safeParse(input);
    if (!parsed.success)
        throw new CatalogError(
            parsed.error.issues[0]?.message ?? 'Invalid search input.',
            400,
        );

    return searchWithCache('album', parsed.data, refresh, () =>
        searchAlbums(parsed.data, signal),
    );
}
