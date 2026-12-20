import {
    DiscogsCatalogError,
    getDiscogsRelease,
} from '../../../../../catalog/discogs.ts';
import {
    CatalogError,
    getDiscogsReleaseLinksFromMusicBrainz,
} from '../../../../../catalog/musicbrainz.ts';
import {
    musicBrainzDiscogsLinksSchema,
    type MusicBrainzDiscogsLinks,
} from '../../../../../library/schemas.ts';
import { albumIdSchema } from '../../../../../catalog/schemas.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };
const MAX_EXPLICIT_RELEASES = 5;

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
        let incomplete = links.releaseIds.length > MAX_EXPLICIT_RELEASES;
        let status: MusicBrainzDiscogsLinks['status'] = 'available';
        let message: string | null = incomplete
            ? `Only the first ${MAX_EXPLICIT_RELEASES} linked Discogs Releases are shown.`
            : null;
        for (const releaseId of links.releaseIds.slice(
            0,
            MAX_EXPLICIT_RELEASES,
        )) {
            try {
                const release = await getDiscogsRelease(releaseId);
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
