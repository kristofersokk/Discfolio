import { z } from 'zod';
import { albumIdSchema } from '@/catalog/schemas';
import { renameEdition } from '@/library/editions';
import { editionRenameSchema } from '@/library/schemas';
import { LibraryError } from '@/library/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string; editionId: string }> };

async function rename(
    { params }: Context,
    name: () => Promise<string | null | Response>,
): Promise<Response> {
    const { id, editionId } = await params;
    const album = albumIdSchema.safeParse(id);
    if (!album.success)
        return Response.json({ error: 'Invalid album ID.' }, { status: 400 });
    const edition = z.uuid().safeParse(editionId);
    if (!edition.success)
        return Response.json({ error: 'Invalid Edition ID.' }, { status: 400 });
    const corrected = await name();
    if (corrected instanceof Response) return corrected;
    try {
        return Response.json(
            await renameEdition(album.data, edition.data, corrected),
        );
    } catch (error) {
        if (error instanceof LibraryError)
            return Response.json(
                { error: error.message },
                { status: error.status },
            );
        console.error('Edition rename failed:', error);
        return Response.json(
            { error: 'The Edition could not be renamed. Please retry.' },
            { status: 500 },
        );
    }
}

/** Renames the Edition to the name in the body (ADR 0002). */
export async function PUT(
    request: Request,
    context: Context,
): Promise<Response> {
    return rename(context, async () => {
        let body: unknown;
        try {
            body = await request.json();
        } catch {
            return Response.json({ error: 'Invalid JSON.' }, { status: 400 });
        }
        const parsed = editionRenameSchema.safeParse(body);
        return parsed.success
            ? parsed.data.name
            : Response.json(
                  {
                      error:
                          parsed.error.issues[0]?.message ??
                          'Invalid Edition name.',
                  },
                  { status: 400 },
              );
    });
}

/** Undoes the Edition's rename, back to its derived name. */
export async function DELETE(
    _request: Request,
    context: Context,
): Promise<Response> {
    return rename(context, async () => null);
}
