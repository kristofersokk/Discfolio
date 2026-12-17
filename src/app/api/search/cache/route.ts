import { clearSearchCache } from '../../../../catalog/search-cache.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(): Promise<Response> {
    try {
        const cleared = await clearSearchCache();
        return Response.json(
            { cleared: true, count: cleared },
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (error) {
        console.error('Search cache clearing failed:', error);
        return Response.json(
            { error: 'Search history could not be cleared. Please retry.' },
            { status: 500 },
        );
    }
}
