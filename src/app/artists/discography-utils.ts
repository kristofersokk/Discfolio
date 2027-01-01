import type { AlbumDetail } from '@/catalog/musicbrainz-albums';

export type DiscographySort = 'year-desc' | 'year-asc' | 'title';

export function sortDiscography(
    albums: AlbumDetail[],
    sort: DiscographySort,
): AlbumDetail[] {
    return [...albums].sort((a, b) => {
        if (sort === 'title') return a.title.localeCompare(b.title, 'en');
        if (a.year === null && b.year !== null) return 1;
        if (a.year !== null && b.year === null) return -1;
        const yearOrder = (a.year ?? '').localeCompare(b.year ?? '');
        return (
            (sort === 'year-desc' ? -yearOrder : yearOrder) ||
            a.title.localeCompare(b.title, 'en')
        );
    });
}

export function filterDiscography(
    albums: AlbumDetail[],
    query: string,
): AlbumDetail[] {
    const filter = query.trim().toLocaleLowerCase('en');
    if (!filter) return albums;
    return albums.filter((album) =>
        [
            album.title,
            album.artist,
            ...album.credits.map((credit) => credit.name),
        ].some((value) => value.toLocaleLowerCase('en').includes(filter)),
    );
}
