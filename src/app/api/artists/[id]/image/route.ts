import { albumIdSchema } from '../../../../../catalog/schemas.ts';
import { getArtistImage } from '../../../../../library/artist-image.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
    const id = albumIdSchema.safeParse((await params).id);
    if (!id.success)
        return Response.json({ error: 'Invalid artist ID.' }, { status: 400 });
    try {
        return Response.json(await getArtistImage(id.data), {
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch (error) {
        console.error('Artist image unavailable:', error);
        return Response.json(
            { error: 'Artist image unavailable.' },
            { status: 503, headers: { 'Cache-Control': 'no-store' } },
        );
    }
}
