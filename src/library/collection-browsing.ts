import { z } from 'zod';
import { ownedFormatSchema, type OwnedFormat } from './schemas.ts';
import { anyEditionLabel } from './wishes.ts';

const collectionFormatFilterSchema = z
    .union([z.literal('all'), z.literal('unknown'), ownedFormatSchema])
    .catch('all');
const collectionQuerySchema = z.string().max(500).catch('');
const collectionSortSchema = z
    .enum(['title', 'artist', 'dateAdded'])
    .catch('title');

export type CollectionFormatFilter = z.infer<
    typeof collectionFormatFilterSchema
>;
export type CollectionSort = z.infer<typeof collectionSortSchema>;
export type CollectionList = 'library' | 'wishlist';

export type CollectionBrowseState = {
    format: CollectionFormatFilter;
    query: string;
    sort: CollectionSort;
};

type CollectionEntry = {
    id: string;
    title: string;
    artist: string;
    formats: OwnedFormat[];
    /** Whether this is the Album wish, which is for any Edition. */
    anyEdition?: boolean | undefined;
    editionId?: string | undefined;
    editionName?: string | undefined;
    hasUnknownFormat?: boolean | undefined;
    dateAdded?: string | null | undefined;
};

export function parseCollectionBrowseState(
    searchParams:
        | URLSearchParams
        | Record<string, string | string[] | undefined>,
    list: CollectionList = 'library',
): CollectionBrowseState {
    const get = (key: string) => {
        if (searchParams instanceof URLSearchParams)
            return searchParams.get(key) ?? undefined;
        const value = searchParams[key];
        return typeof value === 'string'
            ? value
            : value?.length === 1
              ? value[0]
              : undefined;
    };
    const parsedFormat = collectionFormatFilterSchema.parse(get('format'));
    const format: CollectionFormatFilter =
        parsedFormat === 'unknown' && list === 'wishlist'
            ? 'all'
            : parsedFormat;
    return {
        format,
        query: collectionQuerySchema.parse(get('q')),
        sort: collectionSortSchema.parse(get('sort')),
    };
}

export function serializeCollectionBrowseState(
    state: CollectionBrowseState,
): string {
    const params = new URLSearchParams();
    if (state.format !== 'all') params.set('format', state.format);
    if (state.query) params.set('q', state.query);
    if (state.sort !== 'title') params.set('sort', state.sort);
    const serialized = params.toString();
    return serialized ? `?${serialized}` : '';
}

function normalized(value: string | undefined): string {
    return value?.trim().toLocaleLowerCase() ?? '';
}

function dateTimestamp(value: string | null | undefined): number | null {
    if (!value) return null;
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp) ? timestamp : null;
}

function compareText(left: string, right: string): number {
    return left.localeCompare(right, undefined, { sensitivity: 'base' });
}

function mergeCollectionEntries<T extends CollectionEntry>(
    entries: readonly T[],
    list: CollectionList,
): T[] {
    const merged = new Map<string, T>();
    for (const entry of entries) {
        // The Album wish stays apart from the wish for the Standard edition,
        // which has no name either.
        const key = `${entry.id}:${entry.anyEdition ? 'any' : 'edition'}:${normalized(entry.editionName)}`;
        const existing = merged.get(key);
        if (!existing) {
            merged.set(key, entry);
            continue;
        }
        const existingDate = dateTimestamp(existing.dateAdded);
        const entryDate = dateTimestamp(entry.dateAdded);
        merged.set(key, {
            ...existing,
            editionId: entry.editionId ?? existing.editionId,
            editionName: existing.editionName ?? entry.editionName,
            formats:
                list === 'wishlist' &&
                (!existing.formats.length || !entry.formats.length)
                    ? []
                    : [...new Set([...existing.formats, ...entry.formats])],
            dateAdded:
                existingDate === null
                    ? entryDate === null
                        ? null
                        : entry.dateAdded
                    : entryDate === null || existingDate >= entryDate
                      ? existing.dateAdded
                      : entry.dateAdded,
            ...(list === 'library'
                ? {
                      hasUnknownFormat:
                          existing.hasUnknownFormat === true ||
                          entry.hasUnknownFormat === true,
                  }
                : {}),
        });
    }
    return [...merged.values()];
}

export function filterAndSortCollectionEntries<T extends CollectionEntry>(
    entries: readonly T[],
    state: CollectionBrowseState,
    list: CollectionList = 'library',
): T[] {
    const query = normalized(state.query);
    const matching = mergeCollectionEntries(entries, list).filter((entry) => {
        const matchesFormat =
            state.format === 'all' ||
            (state.format === 'unknown'
                ? list === 'library' && entry.hasUnknownFormat === true
                : (list === 'wishlist' && entry.formats.length === 0) ||
                  entry.formats.includes(state.format));
        if (!matchesFormat) return false;
        if (!query) return true;
        return [
            normalized(entry.title),
            normalized(entry.artist),
            normalized(entry.anyEdition ? anyEditionLabel : entry.editionName),
        ].some((value) => value.includes(query));
    });

    const newestByAlbum = new Map<string, number>();
    for (const entry of matching) {
        const timestamp = dateTimestamp(entry.dateAdded);
        if (timestamp === null) continue;
        newestByAlbum.set(
            entry.id,
            Math.max(newestByAlbum.get(entry.id) ?? timestamp, timestamp),
        );
    }

    return matching.sort((left, right) => {
        let albumOrder = 0;
        if (state.sort === 'artist')
            albumOrder =
                compareText(left.artist, right.artist) ||
                compareText(left.title, right.title);
        else if (state.sort === 'dateAdded') {
            const leftDate = newestByAlbum.get(left.id);
            const rightDate = newestByAlbum.get(right.id);
            albumOrder =
                (leftDate === undefined
                    ? rightDate === undefined
                        ? 0
                        : 1
                    : rightDate === undefined
                      ? -1
                      : rightDate - leftDate) ||
                compareText(left.title, right.title);
        } else albumOrder = compareText(left.title, right.title);
        return (
            albumOrder ||
            left.id.localeCompare(right.id) ||
            Number(right.anyEdition ?? false) -
                Number(left.anyEdition ?? false) ||
            compareText(left.editionName ?? '', right.editionName ?? '') ||
            (left.editionId ?? '').localeCompare(right.editionId ?? '')
        );
    });
}

export function countCollectionAlbums(
    entries: readonly Pick<CollectionEntry, 'id'>[],
): number {
    return new Set(entries.map((entry) => entry.id)).size;
}
