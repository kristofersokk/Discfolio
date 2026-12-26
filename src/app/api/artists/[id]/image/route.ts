import { createHash } from 'node:crypto';
import { albumIdSchema } from '@/catalog/schemas';
import { getArtistImage } from '@/library/artist-image';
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
            { error: 'Invalid artist ID.' },
            { status: 400, headers: noCache },
        );
    const url = new URL(request.url);
    const requestedRevision = revisionSchema
        .optional()
        .safeParse(url.searchParams.get('v') ?? undefined);
    if (!requestedRevision.success)
        return Response.json(
            { error: 'Invalid artist image revision.' },
            { status: 400, headers: noCache },
        );
    let image;
    try {
        image = await getArtistImage(id.data.toLowerCase());
    } catch (error) {
        console.error('Artist image unavailable:', error);
        return Response.json(
            { error: 'Artist image unavailable.' },
            { status: 503, headers: noCache },
        );
    }
    if (!image) return new Response(null, { status: 404, headers: noCache });
    const revision = createHash('sha256').update(image.data).digest('hex');
    if (!requestedRevision.data) {
        url.searchParams.set('v', revision);
        return new Response(null, {
            status: 307,
            headers: { Location: `${url.pathname}${url.search}`, ...noCache },
        });
    }
    if (requestedRevision.data.toLowerCase() !== revision)
        return new Response(null, { status: 404, headers: noCache });
    return new Response(Buffer.from(image.data, 'base64'), {
        headers: {
            'Content-Type': image.contentType,
            'Cache-Control': 'public, max-age=604800, immutable',
            'X-Content-Type-Options': 'nosniff',
            // The credit and licence caption travels with the cached image.
            'X-Artist-Image-Credit': encodeURIComponent(
                JSON.stringify({
                    credit: image.credit,
                    license: image.license,
                    licenseUrl: image.licenseUrl,
                    sourceUrl: image.sourceUrl,
                }),
            ),
        },
    });
}
