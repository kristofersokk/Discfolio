import { albumIdSchema } from '../../../../../catalog/schemas.ts';
import { savedAlbumEligibility } from '../../../../../library/eligibility.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
    if (!albumIdSchema.safeParse((await params).id).success)
        return Response.json({ error: 'Invalid artist ID.' }, { status: 400 });
    try {
        return Response.json(await savedAlbumEligibility(), {
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch (error) {
        console.error('Album eligibility lookup failed:', error);
        return Response.json(
            {
                error: 'Saved album eligibility could not be loaded. Please retry.',
            },
            { status: 500 },
        );
    }
}
