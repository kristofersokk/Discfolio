import { listLibrary } from '../../../library/store.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
    try {
        return Response.json(await listLibrary(), {
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch (error) {
        console.error('Library loading failed:', error);
        return Response.json(
            { error: 'Library could not be loaded. Check storage and retry.' },
            { status: 500 },
        );
    }
}
