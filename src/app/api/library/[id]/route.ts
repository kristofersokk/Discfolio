import { CatalogError } from '../../../../catalog/musicbrainz.ts';
import { albumIdSchema } from '../../../../catalog/schemas.ts';
import { libraryChangeSchema } from '../../../../library/schemas.ts';
import { listSelectedAlbums } from '../../../../library/selections.ts';
import {
    changeLibrary,
    findSavedAlbum,
    LibraryError,
} from '../../../../library/store.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

function failure(error: unknown): Response {
    if (error instanceof CatalogError || error instanceof LibraryError) {
        return Response.json(
            { error: error.message },
            { status: error.status },
        );
    }
    console.error('Library request failed:', error);
    return Response.json(
        {
            error: 'Library storage failed. Your changes were not saved. Please retry.',
        },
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
        const legacy = await findSavedAlbum(id.data);
        const selected = legacy
            ? null
            : ((await listSelectedAlbums('library', id.data))[0] ?? null);
        return Response.json(legacy ?? selected, {
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch (error) {
        return failure(error);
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
    const change = libraryChangeSchema.safeParse(body);
    if (!change.success) {
        return Response.json(
            {
                error:
                    change.error.issues[0]?.message ??
                    'Invalid Library update.',
            },
            { status: 400 },
        );
    }
    try {
        return Response.json(await changeLibrary(id.data, change.data));
    } catch (error) {
        return failure(error);
    }
}
