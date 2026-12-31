import type { AlbumDetail, DiscographyPage } from '@/catalog/musicbrainz';

/** How long a stored discography is shown without updating it. */
export const DISCOGRAPHY_FRESH_FOR = 7 * 24 * 60 * 60 * 1000;

/** What the pages of a discography say together. */
export type DiscographyContents = {
    albums: AlbumDetail[];
    /** The Albums to hide: the next ones, and those of another type. */
    ineligibleIds: string[];
    /** The Albums that have only Pseudo-Releases. */
    pseudoOnlyIds: string[];
    /** Whether a page lost an Album that could not be read. */
    lostAlbums: boolean;
};

/** A discography from the database, as the Artist route answers it. */
export type StoredDiscography = DiscographyContents & {
    /** The milliseconds until it needs an update, 0 when it needs one now. */
    freshFor: number;
};

type PageContents = Pick<
    DiscographyPage,
    'albums' | 'ineligibleIds' | 'pseudoOnlyIds' | 'eligibleIds' | 'incomplete'
>;

/** The contents so far with those of the next page. */
export function addDiscographyPage(
    contents: DiscographyContents,
    page: PageContents,
): DiscographyContents {
    const known = new Set(contents.albums.map((album) => album.id));
    const pseudoOnlyIds = [
        ...new Set([
            ...contents.pseudoOnlyIds.filter(
                (id) => !page.eligibleIds.includes(id),
            ),
            ...page.pseudoOnlyIds,
        ]),
    ];
    return {
        albums: [
            ...contents.albums,
            ...page.albums.filter((album) => !known.has(album.id)),
        ],
        ineligibleIds: [
            ...new Set([
                ...contents.ineligibleIds.filter(
                    (id) =>
                        !page.eligibleIds.includes(id) &&
                        (!page.albums.some((album) => album.id === id) ||
                            pseudoOnlyIds.includes(id)),
                ),
                ...page.ineligibleIds,
            ]),
        ],
        pseudoOnlyIds,
        lostAlbums: contents.lostAlbums || page.incomplete,
    };
}

/**
 * The contents of all pages of a new load. The Albums hidden before stay
 * hidden unless a page shows otherwise, because MusicBrainz not knowing a status
 * now does not make them eligible. The server and the page both use this, so
 * that a stored discography shows what its load showed.
 */
export function replaceDiscography(
    previous: Pick<
        DiscographyContents,
        'ineligibleIds' | 'pseudoOnlyIds'
    > | null,
    pages: PageContents[],
): DiscographyContents {
    return pages.reduce<DiscographyContents>(addDiscographyPage, {
        albums: [],
        ineligibleIds: previous?.ineligibleIds ?? [],
        pseudoOnlyIds: previous?.pseudoOnlyIds ?? [],
        lostAlbums: false,
    });
}
