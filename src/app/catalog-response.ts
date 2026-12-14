import type { Album, AlbumSearchPage } from '../catalog/musicbrainz';
import { albumIdSchema } from '../catalog/schemas';

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAlbum(value: unknown): value is Album {
    return (
        isRecord(value) &&
        typeof value.id === 'string' &&
        albumIdSchema.safeParse(value.id).success &&
        typeof value.title === 'string' &&
        typeof value.artist === 'string' &&
        (typeof value.year === 'string' || value.year === null)
    );
}

export async function readCatalogResponse(
    response: Response,
): Promise<unknown> {
    let data: unknown;
    try {
        data = await response.json();
    } catch {
        throw new Error(
            'The catalog returned an invalid response. Please retry.',
        );
    }
    if (!response.ok) {
        throw new Error(
            isRecord(data) && typeof data.error === 'string'
                ? data.error
                : 'The catalog request failed. Please retry.',
        );
    }
    return data;
}

export function readAlbum(value: unknown): Album {
    if (!isAlbum(value))
        throw new Error('The catalog returned an invalid album. Please retry.');
    return value;
}

export function readAlbumPage(value: unknown): AlbumSearchPage {
    if (
        !isRecord(value) ||
        !Array.isArray(value.albums) ||
        !value.albums.every(isAlbum) ||
        (value.nextOffset !== null &&
            (typeof value.nextOffset !== 'number' ||
                !Number.isSafeInteger(value.nextOffset) ||
                value.nextOffset < 0))
    ) {
        throw new Error(
            'The catalog returned invalid search results. Please retry.',
        );
    }
    return { albums: value.albums, nextOffset: value.nextOffset };
}
