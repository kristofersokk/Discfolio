import {
    browseDiscography,
    CatalogError,
} from '../../../../../catalog/musicbrainz.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
    try {
        const { id } = await params;
        return Response.json(
            await browseDiscography(
                id,
                new URL(request.url).searchParams.get('offset') ?? '0',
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
