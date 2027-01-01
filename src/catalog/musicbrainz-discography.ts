import { albumIdSchema, offsetSchema } from './schemas.ts';
import { z } from 'zod';
import {
    zBrowseReleaseGroupsResponse,
    zBrowseReleasesResponse,
    zReleaseGroup,
} from './musicbrainz-schemas.gen.ts';
import { lostItems, receivedCount } from './musicbrainz-response.ts';
import { CatalogError } from './catalog-error.ts';
import {
    PAGE_SIZE,
    type MusicBrainzRequest,
    requestValidated,
    count,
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
