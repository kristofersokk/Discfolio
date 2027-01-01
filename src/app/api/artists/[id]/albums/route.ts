import { CatalogError } from '@/catalog/catalog-error';
import { loadDiscographyPage } from '@/library/discography-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
    try {
        const { id } = await params;
        const parameters = new URL(request.url).searchParams;
        return Response.json(
            await loadDiscographyPage(
                id,
                parameters.get('offset') ?? '0',
                parameters.get('load'),
            ),
            { headers: { 'Cache-Control': 'no-store' } },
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
