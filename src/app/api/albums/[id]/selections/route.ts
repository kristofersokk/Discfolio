import { albumIdSchema } from '../../../../../catalog/schemas.ts';
import {
    editionSelectionsChangeSchema,
    scopedCollectionRemovalSchema,
} from '../../../../../library/schemas.ts';
import {
    listEditionSelections,
    saveEditionSelections,
    removeScopedCollection,
} from '../../../../../library/selections.ts';
import { LibraryError } from '../../../../../library/store.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };

export async function GET(
    _request: Request,
    { params }: Context,
): Promise<Response> {
    const id = albumIdSchema.safeParse((await params).id);
    if (!id.success)
        return Response.json({ error: 'Invalid album ID.' }, { status: 400 });
    try {
        return Response.json(await listEditionSelections(id.data), {
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch (error) {
        console.error('Edition selections loading failed:', error);
        return Response.json(
            { error: 'Edition selections could not be loaded. Please retry.' },
            { status: 500 },
        );
    }
}

export async function DELETE(
    request: Request,
    { params }: Context,
): Promise<Response> {
    const id = albumIdSchema.safeParse((await params).id);
    if (!id.success)
        return Response.json({ error: 'Invalid album ID.' }, { status: 400 });
    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: 'Invalid JSON.' }, { status: 400 });
    }
    const change = scopedCollectionRemovalSchema.safeParse(body);
    if (!change.success)
        return Response.json({ error: 'Invalid removal.' }, { status: 400 });
    try {
        return Response.json(
            await removeScopedCollection(id.data, change.data),
        );
    } catch (error) {
        if (error instanceof LibraryError)
            return Response.json(
                { error: error.message },
                { status: error.status },
            );
        console.error('Scoped collection removal failed:', error);
        return Response.json(
            { error: 'Removal failed. Please retry.' },
            { status: 500 },
        );
    }
}

export async function PUT(
    request: Request,
    { params }: Context,
): Promise<Response> {
    const id = albumIdSchema.safeParse((await params).id);
    if (!id.success)
        return Response.json({ error: 'Invalid album ID.' }, { status: 400 });
    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: 'Invalid JSON.' }, { status: 400 });
    }
    const change = editionSelectionsChangeSchema.safeParse(body);
    if (!change.success)
        return Response.json(
            { error: change.error.issues[0]?.message ?? 'Invalid selection.' },
            { status: 400 },
        );
    if (change.data.album && change.data.album.id !== id.data)
        return Response.json(
            { error: 'Album ID does not match.' },
            { status: 400 },
        );
    try {
        return Response.json(await saveEditionSelections(id.data, change.data));
    } catch (error) {
        if (error instanceof LibraryError)
            return Response.json(
                { error: error.message },
                { status: error.status },
            );
        console.error('Edition selections saving failed:', error);
        return Response.json(
            { error: 'Selections were not saved. Please retry.' },
            { status: 500 },
        );
    }
}
