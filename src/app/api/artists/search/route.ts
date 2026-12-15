import {
    CatalogError,
    searchArtists,
} from '../../../../catalog/musicbrainz.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
    const parameters = new URL(request.url).searchParams;
    try {
        return Response.json(
            await searchArtists({
                query: parameters.get('q') ?? '',
                offset: parameters.get('offset') ?? '0',
            }),
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (error) {
        if (error instanceof CatalogError)
            return Response.json(
                { error: error.message },
                { status: error.status },
            );
        console.error('Artist search failed:', error);
        return Response.json(
            { error: 'Artist search failed. Please retry.' },
            { status: 500 },
        );
    }
}
