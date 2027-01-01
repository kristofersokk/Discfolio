import type { z } from 'zod';
import type { Album } from '@/catalog/musicbrainz-albums';
import { readLibraryResponse } from '@/app/library-response';
import { ReadableError } from '@/app/readable-error';
import {
    editionSelectionsResponseSchema,
    fulfilledWishRemovalResponseSchema,
    type OwnedFormat,
    type WishTarget,
} from '@/library/schemas';

/** The Album's Copies and wishes, by Edition and Release, as they are saved. */
export type Selections = z.infer<typeof editionSelectionsResponseSchema>;

/** The Copies that a change added and the wishes that they fulfil. */
export type Fulfilled = NonNullable<Selections['fulfilled']>;

async function readAnswer<T>(
    schema: z.ZodType<T>,
    response: Response,
): Promise<T> {
    const result = schema.safeParse(
        await readLibraryResponse(response, 'Editions'),
    );
    if (!result.success)
        throw new ReadableError(
            'Editions returned an invalid response. Please retry.',
        );
    return result.data;
}
export const readSelections = (response: Response) =>
    readAnswer(editionSelectionsResponseSchema, response);
export const readFulfilledWishRemoval = (response: Response) =>
    readAnswer(fulfilledWishRemovalResponseSchema, response);

const selectionsPath = (albumId: string) =>
    `/api/albums/${encodeURIComponent(albumId)}/selections`;

const send = (path: string, method: string, body: object) =>
    fetch(path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });

/** Loads the Album's selections. */
export async function loadSelections(albumId: string, init?: RequestInit) {
    return readSelections(await fetch(selectionsPath(albumId), init));
}

/**
 * Sends a change of the Album's selections: PUT saves the Library dialog,
 * PATCH adds one Release, POST moves a Release's entries here, and DELETE
 * removes Copies.
 */
export const sendSelections = (
    albumId: string,
    method: 'PUT' | 'PATCH' | 'POST' | 'DELETE',
    body: object,
) => send(selectionsPath(albumId), method, body);

/** What saves the Album with its first entry. */
export const albumDetails = (album: Album) => ({
    ...album,
    credits: album.credits ?? [],
});

/** Saves or removes a wish, or removes the wishes that new Copies fulfil. */
export const sendWish = (
    albumId: string,
    method: 'PUT' | 'DELETE',
    body:
        | {
              target: WishTarget;
              formats?: OwnedFormat[];
              album?: ReturnType<typeof albumDetails>;
          }
        | { fulfilled: { copyIds: string[]; wishIds: string[] } },
) => send(`/api/albums/${encodeURIComponent(albumId)}/wish`, method, body);
