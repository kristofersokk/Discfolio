import { CatalogError } from '@/catalog/catalog-error';
import { getAlbum } from '@/catalog/musicbrainz-albums';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
    try {
        const { id } = await params;
        return Response.json(await getAlbum(id), {
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch (error) {
        if (error instanceof CatalogError) {
            return Response.json(
                { error: error.message },
                { status: error.status },
            );
        }
        console.error('Album lookup failed:', error);
        return Response.json(
            { error: 'Album lookup failed. Please retry.' },
            { status: 500 },
        );
    }
}
