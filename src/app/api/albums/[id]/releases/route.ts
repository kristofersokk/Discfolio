import { CatalogError } from '../../../../../catalog/musicbrainz.ts';
import { z } from 'zod';
import { albumIdSchema } from '../../../../../catalog/schemas.ts';
import {
    assignCatalogRelease,
    listCachedCatalogReleases,
    listCatalogReleases,
} from '../../../../../library/editions.ts';
import { catalogReleasePageSchema } from '../../../../../library/schemas.ts';
import { LibraryError } from '../../../../../library/store.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };

function failure(error: unknown): Response {
    if (error instanceof CatalogError || error instanceof LibraryError)
        return Response.json(
            { error: error.message },
            { status: error.status },
        );
    console.error('Release request failed:', error);
    return Response.json(
        { error: 'Release storage failed. Please retry.' },
        { status: 500 },
    );
}

export async function GET(
    request: Request,
    { params }: Context,
): Promise<Response> {
    const id = albumIdSchema.safeParse((await params).id);
    if (!id.success)
        return Response.json({ error: 'Invalid album ID.' }, { status: 400 });
    const rawOffset = new URL(request.url).searchParams.get('offset') ?? '0';
    const offset = /^\d+$/u.test(rawOffset) ? Number(rawOffset) : Number.NaN;
    if (!Number.isSafeInteger(offset) || offset < 0)
        return Response.json(
            { error: 'Invalid release offset.' },
            { status: 400 },
        );
    try {
        const page = await listCatalogReleases(id.data, offset);
        return Response.json(catalogReleasePageSchema.parse(page), {
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch (error) {
        if (error instanceof CatalogError) {
            try {
                const cached = await listCachedCatalogReleases(id.data, offset);
                return Response.json(catalogReleasePageSchema.parse(cached), {
                    headers: { 'Cache-Control': 'no-store' },
                });
            } catch (cachedError) {
                return failure(cachedError);
            }
        }
        return failure(error);
    }
}

export async function POST(
    request: Request,
    { params }: Context,
): Promise<Response> {
    const id = albumIdSchema.safeParse((await params).id);
    if (!id.success)
        return Response.json({ error: 'Invalid album ID.' }, { status: 400 });
    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return Response.json({ error: 'Invalid JSON.' }, { status: 400 });
    }
    const change = z
        .object({
            releaseId: z.uuid(),
            editionId: z.uuid().nullable(),
            standard: z.boolean(),
        })
        .safeParse(body);
    if (!change.success)
        return Response.json(
            { error: change.error.issues[0]?.message ?? 'Invalid release.' },
            { status: 400 },
        );
    try {
        return Response.json(await assignCatalogRelease(id.data, change.data));
    } catch (error) {
        return failure(error);
    }
}
