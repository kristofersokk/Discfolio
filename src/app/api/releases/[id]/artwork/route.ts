import { createHash } from 'node:crypto';
import { albumIdSchema } from '@/catalog/schemas';
import { exactReleaseArtwork } from '@/library/artwork';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const revisionSchema = z.string().regex(/^[0-9a-f]{64}$/iu);
const noCache = { 'Cache-Control': 'no-store' };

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
        const revision = createHash('sha256')
            .update(result.artwork.data)
            .digest('hex');
        if (requested.data?.toLowerCase() !== revision) {
            url.searchParams.set('v', revision);
            return new Response(null, {
                status: 307,
                headers: {
                    ...noCache,
                    Location: `${url.pathname}${url.search}`,
                },
            });
        }
        return new Response(Buffer.from(result.artwork.data, 'base64'), {
            headers: {
                'Cache-Control': 'public, max-age=604800, immutable',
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
