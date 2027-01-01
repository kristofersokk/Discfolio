import { albumIdSchema, artistSearchSchema } from './schemas.ts';
import { z } from 'zod';
import {
    zArtist,
    zMbid,
    zRelation,
    zSearchArtistsResponse,
} from './musicbrainz-schemas.gen.ts';
import { lostItems, receivedCount } from './musicbrainz-response.ts';
import { CatalogError } from './catalog-error.ts';
import {
    PAGE_SIZE,
    type MusicBrainzRequest,
    requestValidated,
    count,
    terms,
} from './musicbrainz-request.ts';

export type Artist = {
    id: string;
    name: string;
    disambiguation: string | null;
    type: string | null;
    country: string | null;
};

export type ArtistSearchPage = {
    artists: Artist[];
    nextOffset: number | null;
    /**
     * Whether parsing dropped an Artist of this page. A page saved before this
     * was recorded lacks it.
     */
    incomplete?: boolean;
    cacheState?: 'live' | 'fresh' | 'stale';
    cachedAt?: string;
};

const artistSchema = zArtist.extend({ id: zMbid, name: z.string() });

type ArtistValue = z.output<typeof artistSchema>;

function artist(value: ArtistValue): Artist {
    return {
        id: value.id,
        name: value.name,
        disambiguation: value.disambiguation ?? null,
        type: value.type ?? null,
        country: value.country ?? null,
    };
}

const artistSearch = {
    schema: zSearchArtistsResponse.pick({ count: true }).extend({
        count,
        artists: z.array(artistSchema),
    }),
    label: 'Artist search',
    invalid:
        'MusicBrainz returned an invalid artist search response. Please retry.',
} satisfies MusicBrainzRequest<z.ZodType>;

export async function searchArtists(
    input: unknown,
    signal?: AbortSignal,
): Promise<ArtistSearchPage> {
    const parsed = artistSearchSchema.safeParse(input);
    if (!parsed.success)
        throw new CatalogError(
            parsed.error.issues[0]?.message ?? 'Invalid search input.',
            400,
        );
    const { query, offset } = parsed.data;
    const data = await requestValidated(
        'artist',
        new URLSearchParams({
            query: terms(query, ['artist', 'alias']).join(' AND '),
            fmt: 'json',
            limit: String(PAGE_SIZE),
            offset: String(offset),
        }),
        artistSearch,
        undefined,
        signal,
    );
    const received = receivedCount(data.artists);
    // A page that lost all its items is an error instead of an empty page.
    if (data.artists.length === 0 && offset < data.count)
        throw new CatalogError(artistSearch.invalid, 502);
    const next = offset + received;
    return {
        artists: data.artists.map(artist),
        nextOffset: next < data.count && received > 0 ? next : null,
        incomplete: lostItems(data.artists),
    };
}

/** A link of an Artist that leads to its image or description. */
export type ArtistLink = { type: 'image' | 'wikidata'; resource: string };

export type ArtistLinks = {
    links: ArtistLink[];
    /**
     * Whether MusicBrainz sent another one that could not be read, or one that
     * may have been such a link.
     */
    incomplete: boolean;
};

function artistLinksIn(relations: z.output<typeof zRelation>[]): ArtistLinks {
    const links: ArtistLink[] = [];
    let incomplete = lostItems(relations);
    for (const { type, url, 'target-type': target } of relations) {
        // An unreadable link of a kind that is not used is no loss.
        if (type !== undefined && type !== 'image' && type !== 'wikidata')
            continue;
        if (target !== undefined && target !== 'url') continue;
        if (!type || !target || url?.resource === undefined) incomplete = true;
        else links.push({ type, resource: url.resource });
    }
    return { links, incomplete };
}

const artistLookup = {
    inc: 'url-rels',
    schema: artistSchema,
    label: 'Artist',
    invalid: 'MusicBrainz returned an invalid artist. Please retry.',
} satisfies MusicBrainzRequest<z.ZodType>;

/** The Artist, with its links unless one of them could not be read. */
export async function getArtist(
    id: string,
): Promise<{ artist: Artist; links: ArtistLink[] | null }> {
    const parsed = albumIdSchema.safeParse(id);
    if (!parsed.success) throw new CatalogError('Invalid artist ID.', 400);
    const value = await requestValidated(
        `artist/${parsed.data}`,
        new URLSearchParams({ fmt: 'json' }),
        artistLookup,
    );
    if (value.id !== parsed.data)
        throw new CatalogError(artistLookup.invalid, 502);
    const found = value.relations && artistLinksIn(value.relations);
    return {
        artist: artist(value),
        links: found && !found.incomplete ? found.links : null,
    };
}

const artistRelationshipsLookup = {
    inc: 'url-rels',
    schema: zArtist.extend({ id: zMbid, relations: z.array(zRelation) }),
    label: 'Artist with URL relationships',
    invalid: 'Invalid artist relationships.',
} satisfies MusicBrainzRequest<z.ZodType>;

export async function getArtistLinks(id: string): Promise<ArtistLinks> {
    const parsed = albumIdSchema.safeParse(id);
    if (!parsed.success) throw new CatalogError('Invalid artist ID.', 400);
    const value = await requestValidated(
        `artist/${parsed.data}`,
        new URLSearchParams({ fmt: 'json' }),
        artistRelationshipsLookup,
    );
    if (value.id !== parsed.data)
        throw new CatalogError(artistRelationshipsLookup.invalid, 502);
    return artistLinksIn(value.relations);
}
