import { DiscogsCatalogError, getDiscogsRelease } from '@/catalog/discogs';
import {
    CatalogError,
    getDiscogsReleaseLinksFromMusicBrainz,
} from '@/catalog/musicbrainz';
import {
    musicBrainzDiscogsLinksSchema,
    type MusicBrainzDiscogsLinks,
} from '@/library/schemas';
import { albumIdSchema } from '@/catalog/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };
export async function GET(
    _request: Request,
    { params }: Context,
): Promise<Response> {
    const id = albumIdSchema.safeParse((await params).id);
    if (!id.success)
        return Response.json(
            { error: 'Invalid MusicBrainz Release ID.' },
            { status: 400 },
        );
    try {
        const links = await getDiscogsReleaseLinksFromMusicBrainz(id.data);
        const releases = [];
        let incomplete = false;
        let status: MusicBrainzDiscogsLinks['status'] = 'available';
        let message: string | null = null;
        for (const releaseId of links.releaseIds) {
            try {
                const release = await getDiscogsRelease(releaseId, {
                    cache: new Map(),
                });
                releases.push({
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
            musicBrainzDiscogsLinksSchema.parse({
                ...links,
                releases,
                status,
                message,
                incomplete,
            }),
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (error) {
        if (error instanceof CatalogError)
            return Response.json(
                { error: error.message },
                { status: error.status },
            );
        return Response.json(
            { error: 'Release relationships are unavailable. Please retry.' },
            { status: 502 },
        );
    }
}
