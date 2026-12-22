import { z } from 'zod';
import { albumIdSchema } from '@/catalog/schemas';
import { deleteEdition } from '@/library/editions';
import { LibraryError } from '@/library/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string; editionId: string }> };

/** Deletes a collector-made Edition that no Release, Copy or wish uses. */
export async function DELETE(
    _request: Request,
    { params }: Context,
): Promise<Response> {
    const { id, editionId } = await params;
    const album = albumIdSchema.safeParse(id);
    if (!album.success)
        return Response.json({ error: 'Invalid album ID.' }, { status: 400 });
    const edition = z.uuid().safeParse(editionId);
    if (!edition.success)
        return Response.json({ error: 'Invalid Edition ID.' }, { status: 400 });
    try {
        return Response.json(await deleteEdition(album.data, edition.data));
    } catch (error) {
        if (error instanceof LibraryError)
            return Response.json(
                { error: error.message },
                { status: error.status },
            );
        console.error('Edition delete failed:', error);
        return Response.json(
            { error: 'The Edition could not be deleted. Please retry.' },
            { status: 500 },
        );
    }
}
