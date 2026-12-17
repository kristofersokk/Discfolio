import { albumIdSchema } from '../../../../../catalog/schemas.ts';
import { exactReleaseArtwork } from '../../../../../library/artwork.ts';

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
            { error: 'Invalid Release ID.' },
            { status: 400, headers: noCache },
        );

    try {
        const result = await exactReleaseArtwork(id.data);
        if (result.status === 'missing')
            return new Response(null, { status: 404, headers: noCache });
        if (result.status !== 'found')
            return Response.json(
                { error: 'Release artwork could not be loaded. Please retry.' },
                { status: 503, headers: noCache },
            );
        return new Response(Buffer.from(result.artwork.data, 'base64'), {
            headers: {
                ...noCache,
                'Content-Type': result.artwork.contentType,
                'X-Content-Type-Options': 'nosniff',
            },
        });
    } catch (error) {
        console.error('Release artwork request failed:', error);
        return Response.json(
            { error: 'Release artwork could not be loaded. Please retry.' },
            { status: 503, headers: noCache },
        );
    }
}
