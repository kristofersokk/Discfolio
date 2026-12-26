import { albumIdSchema } from '@/catalog/schemas';
import { exactReleaseArtwork, type Artwork } from '@/library/artwork';
import { imageRevision, redirectToRevision } from '@/library/image-revision';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const revisionSchema = z.string().regex(/^[0-9a-f]{64}$/iu);
const noCache = { 'Cache-Control': 'no-store' };

function imageResponse(artwork: Artwork): Response {
    return new Response(Buffer.from(artwork.data, 'base64'), {
        headers: {
            'Cache-Control': 'public, max-age=604800, immutable',
            'Content-Type': artwork.contentType,
            'X-Content-Type-Options': 'nosniff',
        },
    });
}

export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
    const id = albumIdSchema.safeParse((await params).id);
    if (!id.success)
        return Response.json(
            { error: 'Invalid Release ID.' },
            { status: 400, headers: noCache },
        );

    const url = new URL(request.url);
    const requested = revisionSchema
        .optional()
        .safeParse(url.searchParams.get('v') ?? undefined);
    if (!requested.success)
        return Response.json(
            { error: 'Invalid artwork revision.' },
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
        const revision = imageRevision(result.artwork.data);
        if (requested.data?.toLowerCase() === revision)
            return imageResponse(result.artwork);
        // No hash, or a stale one: send the browser to the current one.
        return redirectToRevision(url, revision);
    } catch (error) {
        console.error('Release artwork request failed:', error);
        return Response.json(
            { error: 'Release artwork could not be loaded. Please retry.' },
            { status: 503, headers: noCache },
        );
    }
}
