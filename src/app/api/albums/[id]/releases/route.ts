import { CatalogError } from '../../../../../catalog/musicbrainz.ts';
import { z } from 'zod';
import { albumIdSchema } from '../../../../../catalog/schemas.ts';
import {
    assignCatalogRelease,
    listCachedCatalogReleases,
} from '../../../../../library/editions.ts';
import {
    discoverReleasePage,
    releasesAreFresh,
} from '../../../../../library/release-discovery.ts';
import { catalogReleasePageSchema } from '../../../../../library/schemas.ts';
import { LibraryError } from '../../../../../library/store.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };

function releaseOffset(request: Request): number | null {
    const raw = new URL(request.url).searchParams.get('offset') ?? '0';
    const parsed = z
        .string()
        .regex(/^\d+$/u)
        .transform(Number)
        .pipe(z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER))
        .safeParse(raw);
    return parsed.success ? parsed.data : null;
}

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
    const offset = releaseOffset(request);
    if (offset === null)
        return Response.json(
            { error: 'Invalid release offset.' },
            { status: 400 },
        );
    try {
        const page = await listCachedCatalogReleases(id.data, offset);
        const fresh = await releasesAreFresh(id.data);
        return Response.json(
            catalogReleasePageSchema.parse({
                ...page,
                fresh,
                incomplete: !fresh,
            }),
            {
                headers: { 'Cache-Control': 'no-store' },
            },
        );
    } catch (error) {
        return failure(error);
    }
}

export async function PUT(
    request: Request,
    { params }: Context,
): Promise<Response> {
    const id = albumIdSchema.safeParse((await params).id);
    if (!id.success)
        return Response.json({ error: 'Invalid album ID.' }, { status: 400 });
    const offset = releaseOffset(request);
    if (offset === null)
        return Response.json(
            { error: 'Invalid release offset.' },
            { status: 400 },
        );
    try {
        return Response.json(
            catalogReleasePageSchema.parse(
                await discoverReleasePage(
                    id.data,
                    offset,
                    new URL(request.url).searchParams.get('token'),
                ),
            ),
        );
    } catch (error) {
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
