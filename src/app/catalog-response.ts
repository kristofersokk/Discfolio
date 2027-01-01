import type { Album, AlbumSearchPage } from '@/catalog/musicbrainz-albums';
import { albumIdSchema } from '@/catalog/schemas';
import { ReadableError } from '@/app/readable-error';
import { isRecord } from '@/lib/records';
import { z } from 'zod';
import {
    albumMetadataSchema,
    artistCreditSchema,
    metadataProvenanceSchema,
    metadataValuesSchema,
    sourceIdentifiersSchema,
} from '@/library/schemas';

const artistPageSchema = z.object({
    artists: z.array(
        z.object({
            id: albumIdSchema,
            name: z.string(),
            disambiguation: z.string().nullable(),
            type: z.string().nullable(),
            country: z.string().nullable(),
        }),
    ),
    nextOffset: z.number().int().nonnegative().nullable(),
    incomplete: z.boolean().optional(),
    cacheState: z.enum(['live', 'fresh', 'stale']).optional(),
    cachedAt: z.string().datetime().optional(),
    refreshFailed: z.boolean().optional(),
});

export function readArtistPage(value: unknown) {
    const result = artistPageSchema.safeParse(value);
    if (!result.success)
        throw new ReadableError(
            'The catalog returned invalid artist results. Please retry.',
        );
    return result.data;
}

function isAlbum(value: unknown): value is Album {
    return (
        isRecord(value) &&
        typeof value.id === 'string' &&
        albumIdSchema.safeParse(value.id).success &&
        typeof value.title === 'string' &&
        typeof value.artist === 'string' &&
        (typeof value.year === 'string' || value.year === null) &&
        (value.credits === undefined ||
            z.array(artistCreditSchema).safeParse(value.credits).success) &&
        (value.metadataSources === undefined ||
            metadataProvenanceSchema.safeParse(value.metadataSources)
                .success) &&
        (value.metadataValues === undefined ||
            metadataValuesSchema.safeParse(value.metadataValues).success) &&
        (value.sourceIds === undefined ||
            sourceIdentifiersSchema.safeParse(value.sourceIds).success)
    );
}

export async function readCatalogResponse(
    response: Response,
): Promise<unknown> {
    let data: unknown;
    try {
        data = await response.json();
    } catch {
        throw new ReadableError(
            'The catalog returned an invalid response. Please retry.',
        );
    }
    if (!response.ok) {
        throw new ReadableError(
            isRecord(data) && typeof data.error === 'string'
                ? data.error
                : 'The catalog request failed. Please retry.',
        );
    }
    return data;
}

export function readAlbum(value: unknown) {
    const result = albumMetadataSchema.safeParse(value);
    if (!result.success)
        throw new ReadableError(
            'The catalog returned an invalid album. Please retry.',
        );
    return result.data;
}

export function readAlbumPage(
    value: unknown,
): AlbumSearchPage & { refreshFailed?: boolean } {
    if (
        !isRecord(value) ||
        !Array.isArray(value.albums) ||
        !value.albums.every(isAlbum) ||
        (value.nextOffset !== null &&
            (typeof value.nextOffset !== 'number' ||
                !Number.isSafeInteger(value.nextOffset) ||
                value.nextOffset < 0)) ||
        ('cachedAt' in value &&
            (typeof value.cachedAt !== 'string' ||
                !z.string().datetime().safeParse(value.cachedAt).success))
    ) {
        throw new ReadableError(
            'The catalog returned invalid search results. Please retry.',
        );
    }
    return {
        albums: value.albums,
        nextOffset: value.nextOffset,
        ...('incomplete' in value && typeof value.incomplete === 'boolean'
            ? { incomplete: value.incomplete }
            : {}),
        ...('cacheState' in value &&
        (value.cacheState === 'live' ||
            value.cacheState === 'fresh' ||
            value.cacheState === 'stale')
            ? { cacheState: value.cacheState }
            : {}),
        ...('cachedAt' in value && typeof value.cachedAt === 'string'
            ? { cachedAt: value.cachedAt }
            : {}),
        ...('refreshFailed' in value && value.refreshFailed === true
            ? { refreshFailed: true }
            : {}),
    };
}
