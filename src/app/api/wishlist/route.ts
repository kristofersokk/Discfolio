import { listWishlist } from '../../../library/store.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
    try {
        return Response.json(await listWishlist(), {
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch (error) {
        console.error('Wishlist loading failed:', error);
        return Response.json(
            { error: 'Wishlist could not be loaded. Check storage and retry.' },
            { status: 500 },
        );
    }
}
