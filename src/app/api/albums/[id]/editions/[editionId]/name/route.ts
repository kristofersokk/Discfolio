import {
    correctionResponse,
    parseJsonBody,
    parsePathIds,
} from '@/app/api/albums/[id]/edition-correction-route';
import { renameEdition } from '@/library/editions';
import { editionRenameSchema } from '@/library/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string; editionId: string }> };

async function rename(
    { params }: Context,
    name: string | null,
): Promise<Response> {
    const { id, editionId } = await params;
    const ids = parsePathIds(id, editionId, 'Edition ID');
    if ('response' in ids) return ids.response;
    return correctionResponse(
        () => renameEdition(ids.data.albumId, ids.data.id, name),
        {
            log: 'Edition rename failed:',
            message: 'The Edition could not be renamed. Please retry.',
        },
    );
}

/** Renames the Edition to the name in the body (ADR 0002). */
export async function PUT(
    request: Request,
    context: Context,
): Promise<Response> {
    const body = await parseJsonBody(
        request,
        editionRenameSchema,
        'Invalid Edition name.',
    );
    if ('response' in body) return body.response;
    return rename(context, body.data.name);
}

/** Undoes the Edition's rename, back to its derived name. */
export async function DELETE(
    _request: Request,
    context: Context,
): Promise<Response> {
    return rename(context, null);
}
