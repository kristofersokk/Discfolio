import { albumIdSchema } from '@/catalog/schemas';
import { listEditions, makeEdition } from '@/library/editions';
import { editionCreateSchema } from '@/library/schemas';
import { LibraryError } from '@/library/store';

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
        return Response.json(await listEditions(id.data), {
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch (error) {
        console.error('Edition request failed:', error);
        return Response.json(
            { error: 'Edition storage failed. Please retry.' },
            { status: 500 },
        );
    }
}

/**
 * Makes a collector-made Edition with the name in the body and moves the
 * body's Release into it (ADR 0002).
 */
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
    const parsed = editionCreateSchema.safeParse(body);
    if (!parsed.success)
        return Response.json(
            {
                error:
                    parsed.error.issues[0]?.message ?? 'Invalid new Edition.',
            },
            { status: 400 },
        );
    try {
        return Response.json(
            await makeEdition(id.data, parsed.data.releaseId, parsed.data.name),
            { status: 201 },
        );
    } catch (error) {
        if (error instanceof LibraryError)
            return Response.json(
                { error: error.message },
                { status: error.status },
            );
        console.error('Edition create failed:', error);
        return Response.json(
            { error: 'The Edition could not be made. Please retry.' },
            { status: 500 },
        );
    }
}
