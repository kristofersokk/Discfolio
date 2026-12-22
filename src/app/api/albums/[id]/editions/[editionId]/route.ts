import {
    correctionResponse,
    parsePathIds,
} from '@/app/api/albums/[id]/edition-correction-route';
import { deleteEdition } from '@/library/editions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string; editionId: string }> };

/** Deletes a collector-made Edition that no Release, Copy or wish uses. */
export async function DELETE(
    _request: Request,
    { params }: Context,
): Promise<Response> {
    const { id, editionId } = await params;
    const ids = parsePathIds(id, editionId, 'Edition ID');
    if ('response' in ids) return ids.response;
    return correctionResponse(
        () => deleteEdition(ids.data.albumId, ids.data.id),
        {
            log: 'Edition delete failed:',
            message: 'The Edition could not be deleted. Please retry.',
        },
    );
}
