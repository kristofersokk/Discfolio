import { createHash } from 'node:crypto';
import { albumIdSchema } from '../../../../../catalog/schemas.ts';
import {
    albumArtwork,
    ArtworkUnavailableError,
    cachedAlbumArtwork,
} from '../../../../../library/artwork.ts';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const editionSchema = z.union([z.literal('standard'), z.uuid()]);
const revisionSchema = z.string().regex(/^[0-9a-f]{64}$/iu);
const noCache = { 'Cache-Control': 'no-store' };

function responseForArtwork(
    image: { contentType: string; data: string },
    cacheControl: string,
): Response {
    return new Response(Buffer.from(image.data, 'base64'), {
        headers: {
            'Content-Type': image.contentType,
            'Cache-Control': cacheControl,
            'X-Content-Type-Options': 'nosniff',
        },
    });
}

function revisionOf(data: string): string {
    return createHash('sha256').update(data).digest('hex');
}

export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
    const id = albumIdSchema.safeParse((await params).id);
    if (!id.success)
        return Response.json(
            { error: 'Invalid album ID.' },
            { status: 400, headers: noCache },
        );
    const url = new URL(request.url);
    const edition = editionSchema
        .optional()
        .safeParse(url.searchParams.get('edition') ?? undefined);
    if (!edition.success)
        return Response.json(
            { error: 'Invalid artwork edition.' },
            { status: 400, headers: noCache },
        );
    const release = albumIdSchema
        .optional()
        .safeParse(url.searchParams.get('release') ?? undefined);
    if (!release.success)
        return Response.json(
            { error: 'Invalid artwork release ID.' },
            { status: 400, headers: noCache },
        );
    const requestedRevision = revisionSchema
        .optional()
        .safeParse(url.searchParams.get('v') ?? undefined);
    if (!requestedRevision.success)
        return Response.json(
            { error: 'Invalid artwork revision.' },
            { status: 400, headers: noCache },
        );
    let image;
    try {
        image = requestedRevision.data
            ? await cachedAlbumArtwork(
                  id.data,
                  edition.data,
                  release.data?.toLowerCase(),
              )
            : await albumArtwork(
                  id.data,
                  edition.data,
                  release.data?.toLowerCase(),
              );
    } catch (error) {
        if (error instanceof ArtworkUnavailableError)
            return Response.json(
                { error: error.message },
                { status: 503, headers: noCache },
            );
        console.error('Artwork storage failed:', error);
        return Response.json(
            { error: 'Artwork storage failed. Please retry.' },
            { status: 500, headers: noCache },
        );
    }
    if (!image)
        return new Response(null, {
            status: 404,
            headers: noCache,
        });
    const revision = revisionOf(image.data);
    if (requestedRevision.data) {
        if (requestedRevision.data.toLowerCase() !== revision)
            return new Response(null, { status: 404, headers: noCache });
        return responseForArtwork(image, 'public, max-age=604800, immutable');
    }

    url.searchParams.set('v', revision);
    return new Response(null, {
        status: 307,
        headers: { Location: `${url.pathname}${url.search}`, ...noCache },
    });
}
