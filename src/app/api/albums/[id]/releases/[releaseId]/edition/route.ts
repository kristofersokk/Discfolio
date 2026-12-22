import { z } from 'zod';
import { albumIdSchema } from '@/catalog/schemas';
import { moveRelease } from '@/library/editions';
import { releaseMoveSchema } from '@/library/schemas';
import { LibraryError } from '@/library/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string; releaseId: string }> };

async function move(
    { params }: Context,
    editionId: () => Promise<string | null | Response>,
): Promise<Response> {
    const { id, releaseId } = await params;
    const album = albumIdSchema.safeParse(id);
    if (!album.success)
        return Response.json({ error: 'Invalid album ID.' }, { status: 400 });
    const release = z.uuid().safeParse(releaseId);
    if (!release.success)
        return Response.json({ error: 'Invalid release ID.' }, { status: 400 });
    const target = await editionId();
    if (target instanceof Response) return target;
    try {
        return Response.json(
            await moveRelease(album.data, release.data, target),
        );
    } catch (error) {
        if (error instanceof LibraryError)
            return Response.json(
                { error: error.message },
                { status: error.status },
            );
        console.error('Release move failed:', error);
        return Response.json(
            { error: 'The Release could not be moved. Please retry.' },
            { status: 500 },
        );
    }
}

/** Moves the Release to the Edition in the body (ADR 0002). */
export async function PUT(
    request: Request,
    context: Context,
): Promise<Response> {
    return move(context, async () => {
        let body: unknown;
        try {
            body = await request.json();
        } catch {
            return Response.json({ error: 'Invalid JSON.' }, { status: 400 });
        }
        const parsed = releaseMoveSchema.safeParse(body);
        return parsed.success
            ? parsed.data.editionId
            : Response.json({ error: 'Choose an Edition.' }, { status: 400 });
    });
}

/** Undoes the Release's move, back to its derived Edition. */
export async function DELETE(
    _request: Request,
    context: Context,
): Promise<Response> {
    return move(context, async () => null);
}
