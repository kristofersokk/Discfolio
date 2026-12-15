import { albumIdSchema } from '../../../../../catalog/schemas.ts';
import {
    albumArtwork,
    ArtworkUnavailableError,
} from '../../../../../library/artwork.ts';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
    const id = albumIdSchema.safeParse((await params).id);
    if (!id.success) return new Response(null, { status: 400 });
    const rawEdition = new URL(request.url).searchParams.get('edition');
    const edition = z
        .union([z.literal('standard'), z.uuid()])
        .optional()
        .safeParse(rawEdition ?? undefined);
    if (!edition.success) return new Response(null, { status: 400 });
    let image;
    try {
        image = await albumArtwork(id.data, edition.data);
    } catch (error) {
        if (error instanceof ArtworkUnavailableError)
            return Response.json(
                { error: error.message },
                { status: 503, headers: { 'Cache-Control': 'no-store' } },
            );
        console.error('Artwork storage failed:', error);
        return Response.json(
            { error: 'Artwork storage failed. Please retry.' },
            { status: 500, headers: { 'Cache-Control': 'no-store' } },
        );
    }
    if (!image)
        return new Response(null, {
            status: 404,
            headers: { 'Cache-Control': 'no-store' },
        });
    return new Response(Buffer.from(image.data, 'base64'), {
        headers: {
            'Content-Type': image.contentType,
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
        },
    });
}
