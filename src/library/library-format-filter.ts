import {
    ownedFormatSchema,
    ownedFormats,
    type OwnedFormat,
} from './schemas.ts';

export type LibraryFormatFilter = 'all' | 'unknown' | OwnedFormat;
type LibraryFormatEntry = {
    formats: OwnedFormat[];
    hasUnknownFormat?: boolean;
};

export function parseLibraryFormatFilter(
    value: string | string[] | undefined,
): LibraryFormatFilter {
    if (typeof value !== 'string') return 'all';
    if (value === 'unknown') return 'unknown';
    const format = ownedFormatSchema.safeParse(value);
    return format.success ? format.data : 'all';
}

export function getAvailableLibraryFormats(
    albums: readonly LibraryFormatEntry[],
): Array<OwnedFormat | 'unknown'> {
    const formats = new Set(albums.flatMap((album) => album.formats));
    return [
        ...ownedFormats.filter((format) => formats.has(format)),
        ...(albums.some((album) => album.hasUnknownFormat === true)
            ? (['unknown'] as const)
            : []),
    ];
}

export function filterLibraryByFormat<T extends LibraryFormatEntry>(
    albums: readonly T[],
    filter: LibraryFormatFilter,
): T[] {
    if (filter === 'all') return [...albums];
    return albums.filter((album) =>
        filter === 'unknown'
            ? album.hasUnknownFormat === true
            : album.formats.includes(filter),
    );
}
