import { DELETE, PUT } from '@/app/api/albums/[id]/wish/route';
import { listEditionSelections } from '@/library/selections';

type Details = { album?: object };

/** Sends a change of a wish to the route that the hearts use. */
export const changeWish = async (
    method: 'PUT' | 'DELETE',
    albumId: string,
    body: object,
): Promise<Response> =>
    (method === 'PUT' ? PUT : DELETE)(
        new Request(`http://localhost/api/albums/${albumId}/wish`, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        }),
        { params: Promise.resolve({ id: albumId }) },
    );

/**
 * What the heart of an Edition's card names: the Edition with its kind, or the
 * Album's Unknown edition for null, which may not be stored yet.
 */
async function editionTarget(albumId: string, editionId: string | null) {
    const { editions } = await listEditionSelections(albumId);
    const edition = editions.find(({ id, kind }) =>
        editionId === null ? kind === 'unknown' : id === editionId,
    );
    return {
        type: 'edition',
        editionId: edition?.id ?? editionId,
        kind: edition?.kind ?? 'unknown',
    };
}

/** Saves an Edition's wish as its heart does. */
export const wishForEdition = async (
    albumId: string,
    editionId: string | null,
    formats: string[],
    details: Details = {},
) =>
    changeWish('PUT', albumId, {
        target: await editionTarget(albumId, editionId),
        formats,
        ...details,
    });

/** Removes an Edition's wish as its heart does. */
export const unwishEdition = async (
    albumId: string,
    editionId: string | null,
) =>
    changeWish('DELETE', albumId, {
        target: await editionTarget(albumId, editionId),
    });

/** Saves the wish for an exact Release as its heart does. */
export const wishForRelease = (
    albumId: string,
    releaseId: string,
    details: Details = {},
) =>
    changeWish('PUT', albumId, {
        target: { type: 'release', releaseId },
        ...details,
    });

/** Removes the wish for an exact Release as its heart does. */
export const unwishRelease = (albumId: string, releaseId: string) =>
    changeWish('DELETE', albumId, { target: { type: 'release', releaseId } });
