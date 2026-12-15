import { CatalogError } from '../../../../../catalog/musicbrainz.ts';
import { albumIdSchema } from '../../../../../catalog/schemas.ts';
import {
    assignCatalogRelease,
    createNamedEdition,
    listNamedEditions,
    updateNamedEdition,
} from '../../../../../library/editions.ts';
import { editionChangeSchema } from '../../../../../library/schemas.ts';
import { LibraryError } from '../../../../../library/store.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };

function failure(error: unknown): Response {
    if (error instanceof CatalogError || error instanceof LibraryError)
        return Response.json(
            { error: error.message },
            { status: error.status },
        );
    console.error('Edition request failed:', error);
    return Response.json(
        { error: 'Edition storage failed. Please retry.' },
        { status: 500 },
    );
}

export async function GET(
    _request: Request,
    { params }: Context,
): Promise<Response> {
    const id = albumIdSchema.safeParse((await params).id);
    if (!id.success)
        return Response.json({ error: 'Invalid album ID.' }, { status: 400 });
    try {
        return Response.json(await listNamedEditions(id.data), {
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch (error) {
        return failure(error);
    }
}

export async function POST(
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
    const change = editionChangeSchema.safeParse(body);
    if (!change.success)
        return Response.json(
            { error: change.error.issues[0]?.message ?? 'Invalid edition.' },
            { status: 400 },
        );
    try {
        if (change.data.action === 'assign-release') {
            return Response.json(
                await assignCatalogRelease(id.data, change.data),
            );
        }
        return Response.json(
            change.data.action === 'create'
                ? await createNamedEdition(id.data, change.data)
                : await updateNamedEdition(id.data, change.data),
        );
    } catch (error) {
        return failure(error);
    }
}
