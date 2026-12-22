import {
    correctionResponse,
    parseAlbumId,
    parseJsonBody,
} from '@/app/api/albums/[id]/edition-correction-route';
import { listEditions, makeEdition } from '@/library/editions';
import { editionCreateSchema } from '@/library/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };

export async function GET(
    _request: Request,
    { params }: Context,
): Promise<Response> {
    const id = parseAlbumId((await params).id);
    if ('response' in id) return id.response;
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
    const body = await parseJsonBody(
        request,
        editionCreateSchema,
        'Invalid new Edition.',
    );
    if ('response' in body) return body.response;
    const id = parseAlbumId((await params).id);
    if ('response' in id) return id.response;
    return correctionResponse(
        () => makeEdition(id.data, body.data.releaseId, body.data.name),
        {
            log: 'Edition create failed:',
            message: 'The Edition could not be made. Please retry.',
        },
        { status: 201 },
    );
}
