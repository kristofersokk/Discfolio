import { z } from 'zod';
import { albumIdSchema } from '@/catalog/schemas';
import { LibraryError } from '@/library/store';

/** A parsed value, or the 400 response that refuses it. */
export type Parsed<T> = { data: T } | { response: Response };

function invalid(error: string): { response: Response } {
    return { response: Response.json({ error }, { status: 400 }) };
}

/**
 * Parses a JSON request body with the schema; a refused body is answered
 * with the schema's first message, else with `fallback`.
 */
export async function parseJsonBody<T>(
    request: Request,
    schema: z.ZodType<T>,
    fallback: string,
): Promise<Parsed<T>> {
    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return invalid('Invalid JSON.');
    }
    const parsed = schema.safeParse(body);
    return parsed.success
        ? { data: parsed.data }
        : invalid(parsed.error.issues[0]?.message ?? fallback);
}

/** Parses the Album ID from the path. */
export function parseAlbumId(albumId: string): Parsed<string> {
    const album = albumIdSchema.safeParse(albumId);
    return album.success ? { data: album.data } : invalid('Invalid Album ID.');
}

/** Parses the Album ID and the ID of a Release or Edition from the path. */
export function parsePathIds(
    albumId: string,
    id: string,
    label: 'Release ID' | 'Edition ID',
): Parsed<{ albumId: string; id: string }> {
    const album = parseAlbumId(albumId);
    if ('response' in album) return album;
    const parsed = z.uuid().safeParse(id);
    if (!parsed.success) return invalid(`Invalid ${label}.`);
    return { data: { albumId: album.data, id: parsed.data } };
}

/**
 * Answers with the result of an Edition correction: a refused correction
 * with its `LibraryError` status, any other failure as a logged 500.
 */
export async function correctionResponse(
    correct: () => Promise<unknown>,
    failure: { log: string; message: string },
    init?: ResponseInit,
): Promise<Response> {
    try {
        return Response.json(await correct(), init);
    } catch (error) {
        if (error instanceof LibraryError)
            return Response.json(
                { error: error.message },
                { status: error.status },
            );
        console.error(failure.log, error);
        return Response.json({ error: failure.message }, { status: 500 });
    }
}
