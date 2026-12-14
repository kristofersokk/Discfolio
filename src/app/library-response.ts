import { z } from 'zod';
import { savedAlbumSchema } from '../library/schemas';

export async function readLibraryResponse(
    response: Response,
): Promise<unknown> {
    let data: unknown;
    try {
        data = await response.json();
    } catch {
        throw new Error('Library returned an invalid response. Please retry.');
    }
    if (!response.ok) {
        const error = z.object({ error: z.string() }).safeParse(data);
        throw new Error(
            error.success
                ? error.data.error
                : 'Library request failed. Please retry.',
        );
    }
    return data;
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
