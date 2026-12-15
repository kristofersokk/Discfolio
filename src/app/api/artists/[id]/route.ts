import { CatalogError, getArtist } from '../../../../catalog/musicbrainz.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
    try {
        const { id } = await params;
        return Response.json(await getArtist(id), {
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch (error) {
        if (error instanceof CatalogError)
            return Response.json(
                { error: error.message },
                { status: error.status },
            );
        console.error('Artist lookup failed:', error);
        return Response.json(
            { error: 'Artist lookup failed. Please retry.' },
            { status: 500 },
        );
    }
}
