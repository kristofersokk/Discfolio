import { albumIdSchema } from '@/catalog/schemas';
import { listEditions } from '@/library/editions';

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
