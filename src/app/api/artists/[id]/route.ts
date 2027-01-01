import { CatalogError } from '@/catalog/catalog-error';
import { openArtist } from '@/library/discography-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
    try {
        const { id } = await params;
        const refresh =
            new URL(request.url).searchParams.get('refresh') === '1';
        return Response.json(await openArtist(id, refresh), {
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
