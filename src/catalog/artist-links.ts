import { CatalogError } from './catalog-error.ts';
import {
    getArtistLinks,
    type ArtistLink,
    type ArtistLinks,
} from './musicbrainz-artists.ts';

const RECEIVED_KEPT_FOR = 60_000;

declare global {
    // Shared by route modules within the server process.
    var discfolioArtistLinks:
        | {
              /** Links that came with an Artist, for the lookups that follow. */
              received: Map<string, { links: ArtistLink[]; expiresAt: number }>;
              /** The requests for links that still run. */
              running: Map<string, Promise<ArtistLinks>>;
          }
        | undefined;
}

const { received, running } = (globalThis.discfolioArtistLinks ??= {
    received: new Map(),
    running: new Map(),
});

/**
 * Keeps the links that came with an Artist for a minute, so that the lookups
 * of its image and description, which follow at once, do not delay the
 * discography by another request to MusicBrainz.
 */
export function keepArtistLinks(artistId: string, links: ArtistLink[]): void {
    const now = Date.now();
    for (const [id, { expiresAt }] of received)
        if (expiresAt <= now) received.delete(id);
    received.set(artistId, { links, expiresAt: now + RECEIVED_KEPT_FOR });
}

/**
 * The Artist's links to its image and Wikidata item, none when MusicBrainz does
 * not have the Artist. Lookups that ask at the same time share one request.
 * Throws when MusicBrainz failed.
 */
export async function artistLinks(artistId: string): Promise<ArtistLinks> {
    const kept = received.get(artistId);
    if (kept && kept.expiresAt > Date.now())
        return { links: kept.links, incomplete: false };
    let request = running.get(artistId);
    if (!request) {
        request = getArtistLinks(artistId).finally(() =>
            running.delete(artistId),
        );
        running.set(artistId, request);
    }
    try {
        return await request;
    } catch (error) {
        if (error instanceof CatalogError && error.sourceStatus === 404)
            return { links: [], incomplete: false };
        throw error;
    }
}
