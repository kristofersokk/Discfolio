import { randomUUID } from 'node:crypto';
import { MikroORM } from '@mikro-orm/sqlite';
import { CatalogError } from '@/catalog/catalog-error';
import { getArtist, type Artist } from '@/catalog/musicbrainz-artists';
import {
    browseDiscography,
    type DiscographyPage,
} from '@/catalog/musicbrainz-discography';
import { keepArtistLinks } from '@/catalog/artist-links';
import { albumIdSchema } from '@/catalog/schemas';
import { createDatabaseConfig } from '@/db/config';
import {
    ArtistDescriptionEntity,
    ArtistDiscographyEntity,
    ArtistWithoutImageEntity,
} from '@/db/entities';
import { queueWrite } from '@/db/write-queue';
import {
    changedBetweenPages,
    DISCOGRAPHY_FRESH_FOR,
    replaceDiscography,
    type StoredDiscography,
} from '@/library/discography-pages';
import {
    readDescription,
    type KnownDescription,
} from '@/library/artist-description';
import { recordAlbumEligibility } from '@/library/eligibility';

const LOAD_KEPT_FOR = 30 * 60_000;
const MAX_LOADS = 50;

type LoadedPage = DiscographyPage & {
    /** Whether the eligibility found with the page could not be saved. */
    eligibilityError: boolean;
    /**
     * Whether this is the last page of a load during which the discography
     * changed at MusicBrainz, so that an Album may be missing.
     */
    changed: boolean;
};

/**
 * What one visit has received from MusicBrainz so far. It is kept in memory
 * only, so that a load that never completes leaves nothing behind.
 */
type DiscographyLoad = {
    artist: Artist;
    /** The pages by their offset. A page asked for again replaces itself. */
    pages: Map<number, LoadedPage>;
    /** When it began, by a clock that is never set back. */
    startedAt: number;
    /** Whether the discography of a load that began later is stored. */
    outdated: boolean;
    expiresAt: number;
};

declare global {
    // Shared by route modules within the server process.
    var discfolioDiscographyLoads: Map<string, DiscographyLoad> | undefined;
}

// The one used last is at the end.
const loads = (globalThis.discfolioDiscographyLoads ??= new Map());

function keepLoad(loadId: string, load: DiscographyLoad) {
    load.expiresAt = Date.now() + LOAD_KEPT_FOR;
    loads.delete(loadId);
    loads.set(loadId, load);
}

function startLoad(artist: Artist): string {
    for (const [loadId, load] of loads)
        if (load.expiresAt <= Date.now() || loads.size >= MAX_LOADS)
            loads.delete(loadId);
    const loadId = randomUUID();
    keepLoad(loadId, {
        artist,
        pages: new Map(),
        startedAt: performance.now(),
        outdated: false,
        expiresAt: 0,
    });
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

async function readStored(artistId: string): Promise<{
    artist: Artist;
    description: KnownDescription;
    discography: StoredDiscography;
} | null> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const em = orm.em.fork();
        const stored = await em.findOne(ArtistDiscographyEntity, { artistId });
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
            description: await readDescription(em, artistId),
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

/** Stores a complete load, unless a later one is stored already. */
async function store(load: DiscographyLoad, pages: LoadedPage[]) {
    const { artist, startedAt } = load;
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        await queueWrite(orm, async (em) => {
            if (load.outdated) return;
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
            // All loads are in memory, so none that began earlier is missed.
            for (const other of loads.values())
                if (other.artist.id === artistId && other.startedAt < startedAt)
                    other.outdated = true;
        });
    } finally {
        await orm.close();
    }
}

/**
 * What is stored about the description of an Artist that comes from
 * MusicBrainz. An update or a refresh fetches it again and looks again for a
 * missing image: both are marked as due, and what is stored stays until then.
 */
async function descriptionOf(
    artistId: string,
    refresh: boolean,
): Promise<KnownDescription> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        if (refresh)
            await queueWrite(orm, async (em) => {
                const due = { due: true };
                await em.nativeUpdate(
                    ArtistDescriptionEntity,
                    { artistId },
                    due,
                );
                await em.nativeUpdate(
                    ArtistWithoutImageEntity,
                    { artistId },
                    due,
                );
            });
        return await readDescription(orm.em.fork(), artistId);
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
): Promise<
    Artist &
        KnownDescription &
        ({ discography: StoredDiscography } | { load: string })
> {
    const parsed = albumIdSchema.safeParse(artistId);
    if (parsed.success && !refresh)
        try {
            const stored = await readStored(parsed.data);
            if (stored)
                return {
                    ...stored.artist,
                    ...stored.description,
                    discography: stored.discography,
                };
        } catch (error) {
            console.error('Stored discography could not be read:', error);
        }
    const { artist, links } = await getArtist(artistId);
    if (links) keepArtistLinks(artist.id, links);
    let description: KnownDescription = { descriptionDue: true };
    try {
        description = await descriptionOf(artist.id, refresh);
    } catch (error) {
        console.error('Stored description could not be read:', error);
    }
    return { ...artist, ...description, load: startLoad(artist) };
}

/**
 * A discography page from MusicBrainz. With the ID of a load it is kept for
 * that load alone, and the last page stores the discography in one write, unless
 * it changed at MusicBrainz meanwhile or a later load is stored already.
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
        changed: false,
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
    page.changed = pages !== null && changedBetweenPages(pages);
    // Saved eligibility is newer than a stored discography and wins over it,
    // so one whose own was not saved would later show other Albums.
    if (
        !pages ||
        page.changed ||
        pages.some((loaded) => loaded.eligibilityError)
    )
        return page;
    try {
        await store(load, pages);
    } catch (error) {
        console.error('Discography could not be stored:', error);
    }
    return page;
}
