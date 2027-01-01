import { albumIdSchema, artistSearchSchema, offsetSchema } from './schemas.ts';
import { z } from 'zod';
import {
    zArtist,
    zBrowseReleaseGroupsResponse,
    zBrowseReleasesResponse,
    zMbid,
    zRelation,
    zReleaseGroup,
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
import {
    type AlbumDetail,
    groupReleaseSchema,
    albumWithCreditsSchema,
    artistCredits,
    isPseudoOnly,
    parseAlbum,
    releaseEligibility,
} from './musicbrainz-albums.ts';

const ARTIST_RELEASE_PAGE_SIZE = 100;
const ARTIST_RELEASE_EVIDENCE_TTL = 5 * 60_000;
const MAX_CACHED_ARTIST_RELEASE_EVIDENCE = 50;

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

export type DiscographyPage = {
    albums: AlbumDetail[];
    ineligibleIds: string[];
    pseudoOnlyIds: string[];
    eligibleIds: string[];
    nextOffset: number | null;
    total: number;
    /** Whether parsing dropped a Release Group of this page. */
    incomplete: boolean;
};

type ArtistReleaseEvidence = {
    nextOffset: number;
    total: number | null;
    eligibleIds: Set<string>;
    lastDiscographyOffset: number | null;
    expiresAt: number;
    inFlight?: Promise<void>;
};

declare global {
    // Shared by route modules within the server process.
    var discfolioArtistReleaseEvidence:
        | Map<string, ArtistReleaseEvidence>
        | undefined;
}

const artistReleaseEvidence = (globalThis.discfolioArtistReleaseEvidence ??=
    new Map());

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

function getArtistReleaseEvidence(
    id: string,
    discographyOffset: number,
): ArtistReleaseEvidence {
    const now = Date.now();
    for (const [artistId, evidence] of artistReleaseEvidence) {
        if (evidence.expiresAt <= now) artistReleaseEvidence.delete(artistId);
    }

    let evidence =
        discographyOffset === 0 ? undefined : artistReleaseEvidence.get(id);
    if (!evidence) {
        while (
            artistReleaseEvidence.size >= MAX_CACHED_ARTIST_RELEASE_EVIDENCE
        ) {
            const oldest = artistReleaseEvidence.keys().next().value;
            if (oldest === undefined) break;
            artistReleaseEvidence.delete(oldest);
        }
        evidence = {
            nextOffset: 0,
            total: null,
            eligibleIds: new Set(),
            lastDiscographyOffset: null,
            expiresAt: now + ARTIST_RELEASE_EVIDENCE_TTL,
        };
    }

    evidence.expiresAt = now + ARTIST_RELEASE_EVIDENCE_TTL;
    artistReleaseEvidence.delete(id);
    artistReleaseEvidence.set(id, evidence);
    return evidence;
}

const artistReleaseBrowse = {
    inc: 'release-groups',
    schema: zBrowseReleasesResponse.pick({ 'release-count': true }).extend({
        'release-count': count,
        releases: z.array(
            groupReleaseSchema.extend({
                'release-group': zReleaseGroup,
            }),
        ),
    }),
    label: 'Release browse',
    invalid:
        'MusicBrainz returned an incomplete artist release page. Please retry.',
} satisfies MusicBrainzRequest<z.ZodType>;

async function browseArtistReleaseEvidence(
    id: string,
    discographyOffset: number,
): Promise<Set<string>> {
    const evidence = getArtistReleaseEvidence(id, discographyOffset);
    if (evidence.inFlight) await evidence.inFlight;
    if (
        evidence.lastDiscographyOffset === discographyOffset ||
        (evidence.total !== null && evidence.nextOffset >= evidence.total)
    ) {
        evidence.lastDiscographyOffset = discographyOffset;
        return evidence.eligibleIds;
    }

    const requestOffset = evidence.nextOffset;
    const pending = (async () => {
        const data = await requestValidated(
            'release',
            new URLSearchParams({
                artist: id,
                fmt: 'json',
                limit: String(ARTIST_RELEASE_PAGE_SIZE),
                offset: String(requestOffset),
            }),
            artistReleaseBrowse,
        );
        const received = receivedCount(data.releases);
        if (received === 0 && requestOffset < data['release-count'])
            throw new CatalogError(artistReleaseBrowse.invalid, 502);

        for (const release of data.releases) {
            const groupId = release['release-group'].id;
            if (
                release.status?.trim() &&
                release.status !== 'Pseudo-Release' &&
                groupId !== undefined
            )
                evidence.eligibleIds.add(groupId);
        }

        evidence.nextOffset = requestOffset + received;
        evidence.total = data['release-count'];
    })();
    evidence.inFlight = pending;
    try {
        await pending;
        evidence.lastDiscographyOffset = discographyOffset;
    } finally {
        if (evidence.inFlight === pending) delete evidence.inFlight;
    }
    return evidence.eligibleIds;
}

const discographyBrowse = {
    inc: 'artist-credits',
    schema: zBrowseReleaseGroupsResponse
        .pick({ 'release-group-count': true })
        .extend({
            'release-group-count': count,
            'release-groups': z.array(albumWithCreditsSchema),
        }),
    label: 'Release Group browse',
    invalid:
        'MusicBrainz returned an incomplete discography page. Please retry.',
} satisfies MusicBrainzRequest<z.ZodType>;

export async function browseDiscography(
    id: string,
    value: unknown,
): Promise<DiscographyPage> {
    const parsedId = albumIdSchema.safeParse(id);
    const parsedOffset = offsetSchema.safeParse(value);
    if (!parsedId.success || !parsedOffset.success)
        throw new CatalogError('Invalid artist ID or offset.', 400);
    const offset = parsedOffset.data;
    const data = await requestValidated(
        'release-group',
        new URLSearchParams({
            artist: parsedId.data,
            fmt: 'json',
            limit: String(PAGE_SIZE),
            offset: String(offset),
            type: 'album',
            'release-group-status': 'all',
        }),
        discographyBrowse,
    );
    const groups = data['release-groups'];
    const received = receivedCount(groups);
    if (groups.length === 0 && offset < data['release-group-count'])
        throw new CatalogError(discographyBrowse.invalid, 502);
    const hasAlbumGroups = groups.some(
        (group) => group['primary-type'] === 'Album',
    );
    const batchEligibleIds = hasAlbumGroups
        ? await browseArtistReleaseEvidence(parsedId.data, offset)
        : new Set<string>();
    const albums: AlbumDetail[] = [];
    const ineligibleIds: string[] = [];
    const pseudoOnlyIds: string[] = [];
    const eligibleIds: string[] = [];
    for (const group of groups) {
        const album = parseAlbum(group);
        const credits = artistCredits(group['artist-credit']);
        if (group['primary-type'] !== 'Album') {
            ineligibleIds.push(album.id);
            continue;
        }
        const hasArtistCredit = credits.some(
            (credit) => credit.id === parsedId.data,
        );
        if (
            !hasArtistCredit &&
            (group['artist-credit'].length === 0 ||
                credits.length !== group['artist-credit'].length ||
                credits.some((credit) => credit.id === null))
        )
            throw new CatalogError(
                'MusicBrainz returned incomplete album artist credits. Please retry.',
                502,
            );
        const eligibility = batchEligibleIds.has(album.id)
            ? 'eligible'
            : isPseudoOnly(group)
              ? 'ineligible'
              : group.releases === undefined
                ? await releaseEligibility(album.id)
                : group.releases.some(
                        (release) =>
                            release.status?.trim() &&
                            release.status !== 'Pseudo-Release',
                    )
                  ? 'eligible'
                  : 'unknown';
        if (eligibility === 'ineligible') {
            ineligibleIds.push(album.id);
            pseudoOnlyIds.push(album.id);
            continue;
        }
        if (eligibility === 'eligible') eligibleIds.push(album.id);
        if (!hasArtistCredit) continue;
        albums.push({ ...album, credits });
    }
    const next = offset + received;
    return {
        albums,
        ineligibleIds,
        pseudoOnlyIds,
        eligibleIds,
        nextOffset:
            next < data['release-group-count'] && received > 0 ? next : null,
        total: data['release-group-count'],
        incomplete: lostItems(groups),
    };
}
