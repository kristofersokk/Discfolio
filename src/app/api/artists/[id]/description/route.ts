import { albumIdSchema } from '@/catalog/schemas';
import { getArtistDescription } from '@/library/artist-description';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const noCache = { 'Cache-Control': 'no-store' };

export async function GET(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
    const id = albumIdSchema.safeParse((await params).id);
    if (!id.success)
        return Response.json(
            { error: 'Invalid artist ID.' },
            { status: 400, headers: noCache },
        );
    try {
        return Response.json(
            { description: await getArtistDescription(id.data.toLowerCase()) },
            { headers: noCache },
        );
    } catch (error) {
        console.error('Artist description unavailable:', error);
        return Response.json(
            { error: 'Artist description unavailable.' },
            { status: 503, headers: noCache },
        );
    }
}
