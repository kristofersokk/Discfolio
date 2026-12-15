import { albumIdSchema } from '../../../../../catalog/schemas.ts';
import { CatalogError } from '../../../../../catalog/musicbrainz.ts';
import { refreshSavedAlbum } from '../../../../../library/refresh.ts';
import { refreshCursorSchema } from '../../../../../library/schemas.ts';
import { LibraryError } from '../../../../../library/store.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
    const id = albumIdSchema.safeParse((await params).id);
    if (!id.success)
        return Response.json({ error: 'Invalid album ID.' }, { status: 400 });
    try {
        const body = await request.text();
        let value: unknown;
        try {
            value = body ? JSON.parse(body) : undefined;
        } catch {
            return Response.json(
                { error: 'Invalid refresh cursor.' },
                { status: 400 },
            );
        }
        const cursor = refreshCursorSchema.optional().safeParse(value);
        if (!cursor.success)
            return Response.json(
                { error: 'Invalid refresh cursor.' },
                { status: 400 },
            );
        return Response.json(await refreshSavedAlbum(id.data, cursor.data));
    } catch (error) {
        if (error instanceof CatalogError || error instanceof LibraryError)
            return Response.json(
                { error: error.message },
                { status: error.status },
            );
        console.error('Catalog refresh failed:', error);
        return Response.json(
            { error: 'Catalog refresh failed. Please retry.' },
            { status: 500 },
        );
    }
}
