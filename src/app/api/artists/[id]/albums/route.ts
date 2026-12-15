import {
    browseDiscography,
    CatalogError,
} from '../../../../../catalog/musicbrainz.ts';
import { recordAlbumEligibility } from '../../../../../library/eligibility.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
    try {
        const { id } = await params;
        const page = await browseDiscography(
            id,
            new URL(request.url).searchParams.get('offset') ?? '0',
        );
        let eligibilityError = false;
        try {
            await recordAlbumEligibility(page.pseudoOnlyIds, page.eligibleIds);
        } catch (error) {
            console.error('Album eligibility could not be saved:', error);
            eligibilityError = true;
        }
        return Response.json(
            { ...page, eligibilityError },
            {
                headers: { 'Cache-Control': 'no-store' },
            },
        );
    } catch (error) {
        if (error instanceof CatalogError)
            return Response.json(
                { error: error.message },
                { status: error.status },
            );
        console.error('Discography lookup failed:', error);
        return Response.json(
            { error: 'Discography lookup failed. Please retry.' },
            { status: 500 },
        );
    }
}
