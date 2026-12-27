import { z } from 'zod';
import { savedAlbumSchema, wishedAlbumSchema } from '@/library/schemas';
import { editionsChangedCode } from '@/library/store';

/** Whether a save was refused because its draft's Editions are outdated. */
export async function editionsChanged(response: Response): Promise<boolean> {
    if (response.status !== 409) return false;
    const body: unknown = await response
        .clone()
        .json()
        .catch(() => null);
    return z.object({ code: z.literal(editionsChangedCode) }).safeParse(body)
        .success;
}

export async function readLibraryResponse(
    response: Response,
    list = 'Library',
): Promise<unknown> {
    let data: unknown;
    try {
        data = await response.json();
    } catch {
        throw new Error(`${list} returned an invalid response. Please retry.`);
    }
    if (!response.ok) {
        const error = z.object({ error: z.string() }).safeParse(data);
        throw new Error(
            error.success
                ? error.data.error
                : `${list} request failed. Please retry.`,
        );
    }

    return data;
}

export function readWishedAlbum(value: unknown) {
    const result = wishedAlbumSchema.nullable().safeParse(value);
    if (!result.success)
        throw new Error('Wishlist returned an invalid album. Please retry.');
    return result.data;
}

export function readWishlist(value: unknown) {
    const result = z.array(wishedAlbumSchema).safeParse(value);
    if (!result.success)
        throw new Error('Wishlist returned invalid entries. Please retry.');
    return result.data;
}

export function readSavedAlbum(value: unknown) {
    const result = savedAlbumSchema.nullable().safeParse(value);
    if (!result.success)
        throw new Error('Library returned an invalid album. Please retry.');
    return result.data;
}

export function readLibrary(value: unknown) {
    const result = z.array(savedAlbumSchema).safeParse(value);
    if (!result.success)
        throw new Error('Library returned invalid entries. Please retry.');
    return result.data;
}
