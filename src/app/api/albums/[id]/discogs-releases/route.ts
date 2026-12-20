import {
    assertDiscogsConfigured,
    DiscogsCatalogError,
    getDiscogsRelease,
    MAX_RELEASE_SEARCH_PAGE,
    searchDiscogsReleases,
} from '@/catalog/discogs';
import { getAlbum } from '@/catalog/musicbrainz';
import { albumIdSchema } from '@/catalog/schemas';
import { discogsReleaseDiscoveryPageSchema } from '@/library/schemas';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };

function emptyPage(
    page: number,
    status: 'available' | DiscogsCatalogError['reason'],
    message: string | null,
) {
    return {
        results: [],
        pagination: {
            page,
            items: 0,
            nextPage: null,
            nextUrl: null,
            capped: false,
        },
        status,
        message,
        incomplete: status !== 'available',
    };
}

function pageNumber(request: Request): number | null {
    const raw = new URL(request.url).searchParams.get('page') ?? '1';
    const parsed = z
        .string()
        .regex(/^\d+$/u)
        .transform(Number)
        .pipe(z.number().int().positive().safe().max(MAX_RELEASE_SEARCH_PAGE))
        .safeParse(raw);
    return parsed.success ? parsed.data : null;
}

export async function GET(
    request: Request,
    { params }: Context,
): Promise<Response> {
    const id = albumIdSchema.safeParse((await params).id);
    if (!id.success)
        return Response.json({ error: 'Invalid album ID.' }, { status: 400 });
    const page = pageNumber(request);
    if (page === null)
        return Response.json(
            { error: 'Invalid Discogs page.' },
            { status: 400 },
        );
    try {
        assertDiscogsConfigured();
        const album = await getAlbum(id.data);
        const url = new URL(request.url);
        const nextUrl = url.searchParams.get('next');
        const cache = new Map();
        const searchPage = await searchDiscogsReleases(
            { artist: album.artist, title: album.title },
            {
                page,
                cache,
                ...(nextUrl ? { nextUrl } : {}),
            },
        );
        const results = [];
        let incomplete = searchPage.pagination.capped;
        let status: DiscogsCatalogError['reason'] | 'available' = 'available';
        let message: string | null = null;
        for (const candidate of searchPage.results) {
            try {
                const release = await getDiscogsRelease(String(candidate.id), {
                    cache,
                });
                results.push({
                    ...release,
                    id: String(release.id),
                    resourceUrl: `https://www.discogs.com/release/${release.id}`,
                });
            } catch (error) {
                if (!(error instanceof DiscogsCatalogError)) throw error;
                incomplete = true;
                status = error.reason;
                message = error.message;
                if (error.reason !== 'not-found') break;
            }
        }

        return Response.json(
            discogsReleaseDiscoveryPageSchema.parse({
                results,
                pagination: {
                    page: searchPage.pagination.page,
                    items: searchPage.pagination.items,
                    nextPage: searchPage.pagination.nextPage,
                    nextUrl: searchPage.pagination.nextUrl,
                    capped: searchPage.pagination.capped,
                },
                status,
                message,
                incomplete,
            }),
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (error) {
        if (error instanceof DiscogsCatalogError) {
            return Response.json(emptyPage(page, error.reason, error.message), {
                headers: { 'Cache-Control': 'no-store' },
            });
        }
        console.error('Discogs Release discovery failed.');
        return Response.json(
            emptyPage(
                page,
                'provider-failure',
                'Discogs Release discovery failed. Please retry.',
            ),
            { headers: { 'Cache-Control': 'no-store' } },
        );
    }
}
