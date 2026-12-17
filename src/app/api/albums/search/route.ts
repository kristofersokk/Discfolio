import { CatalogError } from '../../../../catalog/musicbrainz.ts';
import { searchAlbumPage } from '../../../../catalog/search-cache.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
    const parameters = new URL(request.url).searchParams;
    try {
        const result = await searchAlbumPage(
            {
                query: parameters.get('q') ?? '',
                artist: parameters.get('artist') ?? '',
                album: parameters.get('album') ?? '',
                offset: parameters.get('offset') ?? '0',
            },
            parameters.get('refresh') === '1',
        );
        return Response.json(result, {
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch (error) {
        if (error instanceof CatalogError) {
            return Response.json(
                { error: error.message },
                { status: error.status },
            );
        }
        console.error('Album search failed:', error);
        return Response.json(
            { error: 'Album search failed. Please retry.' },
            { status: 500 },
        );
    }
}
