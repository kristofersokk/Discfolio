import { z } from 'zod';
import { savedAlbumSchema, wishedAlbumSchema } from '@/library/schemas';
import type { OutdatedCode } from '@/library/store';
import { ReadableError } from './readable-error';

/** Why a change was refused because it was made from an outdated page, or null. */
export async function outdatedCode(
    response: Response,
): Promise<OutdatedCode | null> {
    if (response.status !== 409) return null;
    const body: unknown = await response
        .clone()
        .json()
        .catch(() => null);
    const refusal = z
        .object({ code: z.enum(['editions-changed', 'selections-changed']) })
        .safeParse(body);
    return refusal.data?.code ?? null;
}

export async function readLibraryResponse(
    response: Response,
    list = 'Library',
): Promise<unknown> {
    let data: unknown;
    try {
        data = await response.json();
    } catch {
        throw new ReadableError(
            `${list} returned an invalid response. Please retry.`,
        );
    }
    if (!response.ok) {
        const error = z.object({ error: z.string() }).safeParse(data);
        throw new ReadableError(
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
        throw new ReadableError(
            'Wishlist returned an invalid album. Please retry.',
        );
    return result.data;
}

export function readWishlist(value: unknown) {
    const result = z.array(wishedAlbumSchema).safeParse(value);
    if (!result.success)
        throw new ReadableError(
            'Wishlist returned invalid entries. Please retry.',
        );
    return result.data;
}

export function readSavedAlbum(value: unknown) {
    const result = savedAlbumSchema.nullable().safeParse(value);
    if (!result.success)
        throw new ReadableError(
            'Library returned an invalid album. Please retry.',
        );
    return result.data;
}

export function readLibrary(value: unknown) {
    const result = z.array(savedAlbumSchema).safeParse(value);
    if (!result.success)
        throw new ReadableError(
            'Library returned invalid entries. Please retry.',
        );
    return result.data;
}
