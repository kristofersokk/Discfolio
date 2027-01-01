import { randomUUID } from 'node:crypto';
import { MikroORM } from '@mikro-orm/sqlite';
import {
    browseDiscography,
    CatalogError,
    getArtist,
    type Artist,
    type DiscographyPage,
} from '@/catalog/musicbrainz';
import { albumIdSchema } from '@/catalog/schemas';
import { createDatabaseConfig } from '@/db/config';
import {
    ArtistDiscographyEntity,
    ArtistWithoutImageEntity,
} from '@/db/entities';
import { queueWrite } from '@/db/write-queue';
import {
    DISCOGRAPHY_FRESH_FOR,
    replaceDiscography,
    type StoredDiscography,
} from '@/library/discography-pages';
import { recordAlbumEligibility } from '@/library/eligibility';

const LOAD_KEPT_FOR = 30 * 60_000;
const MAX_LOADS = 50;

type LoadedPage = DiscographyPage & {
    /** Whether the eligibility found with the page could not be saved. */
    eligibilityError: boolean;
};

/**
 * What one visit has received from MusicBrainz so far. It is kept in memory
 * only, so that a load that never completes leaves nothing behind.
 */
type DiscographyLoad = {
    artist: Artist;
    /** The pages by their offset. A page asked for again replaces itself. */
    pages: Map<number, LoadedPage>;
    expiresAt: number;
};

declare global {
    // Shared by route modules within the server process.
    var discfolioDiscographyLoads: Map<string, DiscographyLoad> | undefined;
}

// The one used last is at the end.
const loads = (globalThis.discfolioDiscographyLoads ??= new Map());

function keepLoad(loadId: string, load: Omit<DiscographyLoad, 'expiresAt'>) {
    loads.delete(loadId);
    loads.set(loadId, { ...load, expiresAt: Date.now() + LOAD_KEPT_FOR });
}

function startLoad(artist: Artist): string {
    for (const [loadId, load] of loads)
        if (load.expiresAt <= Date.now() || loads.size >= MAX_LOADS)
            loads.delete(loadId);
    const loadId = randomUUID();
    keepLoad(loadId, { artist, pages: new Map() });
    return loadId;
}

/** The pages from the first to the last, or null while one is missing. */
function allPages({ pages }: DiscographyLoad): LoadedPage[] | null {
    const found: LoadedPage[] = [];
    for (let offset: number | null = 0; offset !== null;) {
        const page = pages.get(offset);
        if (!page) return null;
        found.push(page);
        offset = page.nextOffset;
    }
    return found;
}

async function readStored(
    artistId: string,
): Promise<{ artist: Artist; discography: StoredDiscography } | null> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const stored = await orm.em
            .fork()
            .findOne(ArtistDiscographyEntity, { artistId });
        if (!stored) return null;
        const age = Date.now() - Date.parse(stored.completedAt);
        return {
            artist: {
                id: stored.artistId,
                name: stored.name,
                disambiguation: stored.disambiguation ?? null,
                type: stored.type ?? null,
                country: stored.country ?? null,
            },
            discography: {
                albums: stored.albums,
                ineligibleIds: stored.ineligibleIds,
                pseudoOnlyIds: stored.pseudoOnlyIds,
                lostAlbums: stored.lostAlbums,
                // One from the future, after the clock was set back, is old.
                freshFor:
                    age >= 0 ? Math.max(0, DISCOGRAPHY_FRESH_FOR - age) : 0,
            },
        };
    } finally {
        await orm.close();
    }
}

async function store(artist: Artist, pages: LoadedPage[]): Promise<void> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        await queueWrite(orm, async (em) => {
            const previous = await em.findOne(
                ArtistDiscographyEntity,
                { artistId: artist.id },
                { disableIdentityMap: true },
            );
            const { id: artistId, ...details } = artist;
            await em.upsert(ArtistDiscographyEntity, {
                artistId,
                ...details,
                ...replaceDiscography(previous, pages),
                completedAt: new Date(Date.now()).toISOString(),
            });
        });
    } finally {
        await orm.close();
    }
}

/**
 * Lets the next visit look again for what an update or a refresh of the
 * discography fetches again with it. What is stored stays until then.
 */
async function markArtistLookupsDue(artistId: string): Promise<void> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        await queueWrite(orm, (em) =>
            em.nativeUpdate(
                ArtistWithoutImageEntity,
                { artistId },
                { due: true },
            ),
        );
    } finally {
        await orm.close();
    }
}

/**
 * The Artist with the stored discography, or, when none is stored or for a
 * refresh, the Artist from MusicBrainz with the ID of a new load, whose pages
 * `loadDiscographyPage` gets.
 */
export async function openArtist(
    artistId: string,
    refresh = false,
): Promise<Artist & ({ discography: StoredDiscography } | { load: string })> {
    const parsed = albumIdSchema.safeParse(artistId);
    if (parsed.success && !refresh)
        try {
            const stored = await readStored(parsed.data);
            if (stored)
                return { ...stored.artist, discography: stored.discography };
        } catch (error) {
            console.error('Stored discography could not be read:', error);
        }
    const artist = await getArtist(artistId);
    if (refresh)
        try {
            await markArtistLookupsDue(artist.id);
        } catch (error) {
            console.error('Artist lookups could not be marked as due:', error);
        }
    return { ...artist, load: startLoad(artist) };
}

/**
 * A discography page from MusicBrainz. With the ID of a load it is kept for
 * that load alone, and the last page stores the discography in one write.
 */
export async function loadDiscographyPage(
    artistId: string,
    offset: unknown,
    loadId: string | null,
): Promise<LoadedPage> {
    const load = loadId === null ? undefined : loads.get(loadId);
    if (loadId !== null) {
        if (
            !load ||
            load.expiresAt <= Date.now() ||
            load.artist.id !== artistId.toLowerCase()
        )
            throw new CatalogError(
                'Discography progress expired. Please start again.',
                409,
            );
        keepLoad(loadId, load);
    }
    const page = {
        ...(await browseDiscography(artistId, offset)),
        eligibilityError: false,
    };
    try {
        await recordAlbumEligibility(page.pseudoOnlyIds, page.eligibleIds);
    } catch (error) {
        console.error('Album eligibility could not be saved:', error);
        page.eligibilityError = true;
    }
    if (!load) return page;
    load.pages.set(Number(offset), page);
    if (page.nextOffset !== null) return page;
    const pages = allPages(load);
    // Saved eligibility is newer than a stored discography and wins over it,
    // so one whose own was not saved would later show other Albums.
    if (!pages || pages.some((loaded) => loaded.eligibilityError)) return page;
    try {
        await store(load.artist, pages);
    } catch (error) {
        console.error('Discography could not be stored:', error);
    }
    return page;
}
