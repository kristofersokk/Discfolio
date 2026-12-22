import {
    correctionResponse,
    parseJsonBody,
    parsePathIds,
} from '@/app/api/albums/[id]/edition-correction-route';
import { moveRelease } from '@/library/editions';
import { releaseMoveSchema } from '@/library/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string; releaseId: string }> };

async function move(
    { params }: Context,
    editionId: string | null,
): Promise<Response> {
    const { id, releaseId } = await params;
    const ids = parsePathIds(id, releaseId, 'Release ID');
    if ('response' in ids) return ids.response;
    return correctionResponse(
        () => moveRelease(ids.data.albumId, ids.data.id, editionId),
        {
            log: 'Release move failed:',
            message: 'The Release could not be moved. Please retry.',
        },
    );
}

/** Moves the Release to the Edition in the body (ADR 0002). */
export async function PUT(
    request: Request,
    context: Context,
): Promise<Response> {
    const body = await parseJsonBody(
        request,
        releaseMoveSchema,
        'Choose an Edition.',
    );
    if ('response' in body) return body.response;
    return move(context, body.data.editionId);
}

/** Undoes the Release's move, back to its derived Edition. */
export async function DELETE(
    _request: Request,
    context: Context,
): Promise<Response> {
    return move(context, null);
}
