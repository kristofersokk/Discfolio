import {
    albumIdSchema,
    albumSearchSchema,
    artistSearchSchema,
    offsetSchema,
} from './schemas.ts';
import { z } from 'zod';
import {
    zArtist,
    zArtistCredit,
    zBrowseReleaseGroupsResponse,
    zBrowseReleasesResponse,
    zMbid,
    zRecording,
    zRelation,
    zRelease,
    zReleaseGroup,
    zSearchArtistsResponse,
    zSearchReleaseGroupsResponse,
    zTrack,
} from './musicbrainz-schemas.gen.ts';
import {
    droppedFields,
    lostItems,
    lostParts,
    parseMusicBrainzResponse,
    receivedCount,
} from './musicbrainz-response.ts';
import {
    albumMetadataFields,
    metadataProvenance,
    metadataValuesForAlbum,
    releaseMetadataFields,
    mergeMetadataValues,
    releaseDetailValues,
    type MetadataProvenance,
    type MetadataValues,
    type ReleaseDetails,
    type ReleaseIdentification,
    type SourceIdentifiers,
} from '@/library/metadata';
import type { ReleaseDisc } from '@/library/release-details';
import type { artistCreditSchema, OwnedFormat } from '@/library/schemas';

const MUSICBRAINZ_URL = 'https://musicbrainz.org/ws/2/';
const USER_AGENT =
    'Discfolio/0.1.0 ( https://github.com/kristofersokk/Discfolio )';
const PAGE_SIZE = 25;
const ARTIST_RELEASE_PAGE_SIZE = 100;
// MusicBrainz itself ends a page that includes recordings near 500 tracks, so
// a popular Album gets 20 to 50 Releases per page and a smaller limit would only
// add requests for Albums with short tracklists.
const RELEASE_BROWSE_PAGE_SIZE = 100;
const ARTIST_RELEASE_EVIDENCE_TTL = 5 * 60_000;
const MAX_CACHED_ARTIST_RELEASE_EVIDENCE = 50;
const REQUEST_INTERVAL = 1000;
// The waits after busy answers, so a request is tried once more than these.
const RETRY_DELAYS = [1_000, 1_500, 2_250, 3_400];
const MAX_RETRY_DELAY = 30_000;
// Covers all five tries: a second for the request's turn, 8.15 seconds of
// RETRY_DELAYS and five answers. The largest Release browse pages took about
// 0.6 seconds, so the whole takes about 12.3 seconds. A longer Retry-After can
// end the request before its last try.
const REFRESH_REQUEST_BUDGET = 14_000;

export type Album = {
    id: string;
    title: string;
    artist: string;
    year: string | null;
    credits?: z.infer<typeof artistCreditSchema>[];
    metadataSources?: MetadataProvenance | undefined;
    metadataValues?: MetadataValues | undefined;
    sourceIds?: SourceIdentifiers | undefined;
};

export type AlbumDetail = Album & {
    credits: z.infer<typeof artistCreditSchema>[];
};

export type AlbumSearchPage = {
    albums: Album[];
    nextOffset: number | null;
    /**
     * Whether parsing dropped an Album of this page. A page saved before this
     * was recorded lacks it.
     */
    incomplete?: boolean;
    cacheState?: 'live' | 'fresh' | 'stale';
    cachedAt?: string;
};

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

export type CatalogRelease = {
    id: string;
    title: string;
    status: string | null;
    date: string | null;
    country: string | null;
    formats: OwnedFormat[];
    vinylSizes: ('7-inch' | '10-inch' | '12-inch')[];
    vinylCount: number | null;
    lpCount: number | null;
    mediaKnown: boolean;
    classifications: { name: 'Album' | 'EP' | 'Single' }[];
    formatDescriptions: string[];
    uncertain: boolean;
    metadataSources?: MetadataProvenance | undefined;
    metadataValues?: MetadataValues | undefined;
    sourceIds?: SourceIdentifiers | undefined;
} & ReleaseDetails;

export type CatalogReleasePage = {
    releases: (CatalogRelease & {
        formatsKnown: boolean;
        /**
         * The sorted set of recording MBIDs on all discs; null when a disc
         * lists no tracks.
         */
        tracklistFingerprint: string[] | null;
        /**
         * The Album (Release Group) the Release belongs to; null while
         * unknown. It can differ from the browsed Album, as when that one was
         * merged into another.
         */
        albumId: string | null;
    })[];
    nextOffset: number | null;
    /**
     * Whether parsing dropped a Release, or a disc, a disc's format, or any
     * part of a label or a release event of one. A page with fewer Releases
     * than its limit is not incomplete, nor is a disc whose format MusicBrainz
     * does not know.
     */
    incomplete: boolean;
};

export class CatalogError extends Error {
    readonly status: number;
    /** The status MusicBrainz answered with, when that was the error. */
    readonly sourceStatus: number | undefined;

    constructor(message: string, status: number, sourceStatus?: number) {
        super(message);
        this.status = status;
        this.sourceStatus = sourceStatus;
    }
}

type RequestQueue = {
    tail: Promise<void>;
    nextRequestAt: number;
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
    var discfolioMusicBrainzQueue: RequestQueue | undefined;
    var discfolioArtistReleaseEvidence:
        | Map<string, ArtistReleaseEvidence>
        | undefined;
}

const queue = (globalThis.discfolioMusicBrainzQueue ??= {
    tail: Promise.resolve(),
    nextRequestAt: 0,
});
const artistReleaseEvidence = (globalThis.discfolioArtistReleaseEvidence ??=
    new Map());

function sleep(milliseconds: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function retryDelay(response: Response, attempt: number): number {
    const header = response.headers.get('retry-after');
    let delay = RETRY_DELAYS[attempt] ?? REQUEST_INTERVAL;
    if (header) {
        const seconds = Number(header);
        const date = Date.parse(header);
        if (Number.isFinite(seconds)) {
            delay = Math.max(delay, seconds * 1000);
        } else if (Number.isFinite(date)) {
            delay = Math.max(delay, date - Date.now());
        }
    }
    return delay;
}

/**
 * Once the signal aborts, the request is not sent, or not tried again after a
 * busy answer. An answer that still comes is returned.
 */
async function request(
    path: string,
    parameters: URLSearchParams,
    budget?: number,
    signal?: AbortSignal,
): Promise<unknown> {
    const deadline = budget === undefined ? Infinity : Date.now() + budget;
    const timeoutError = () =>
        new CatalogError('MusicBrainz request timed out. Please retry.', 503);
    const run = async (): Promise<unknown> => {
        const base = process.env.DISCFOLIO_MUSICBRAINZ_URL ?? MUSICBRAINZ_URL;
        const url = new URL(path, base.endsWith('/') ? base : `${base}/`);
        url.search = parameters.toString();

        for (let attempt = 0; ; attempt += 1) {
            const wait = Math.max(0, queue.nextRequestAt - Date.now());
            if (Date.now() + wait >= deadline) throw timeoutError();
            if (wait > MAX_RETRY_DELAY) {
                throw new CatalogError(
                    'MusicBrainz is busy or rate-limiting requests. Please retry later.',
                    503,
                );
            }
            await sleep(wait);
            if (Date.now() >= deadline) throw timeoutError();
            if (signal?.aborted)
                throw new CatalogError('The request was cancelled.', 499);
            queue.nextRequestAt = Date.now() + REQUEST_INTERVAL;
            let response: Response;
            try {
                response = await fetch(url, {
                    headers: {
                        'User-Agent': USER_AGENT,
                        Accept: 'application/json',
                    },
                    cache: 'no-store',
                    signal: AbortSignal.timeout(
                        Math.max(1, Math.min(15_000, deadline - Date.now())),
                    ),
                });
            } catch (error) {
                console.error('MusicBrainz request failed:', error);
                throw new CatalogError(
                    'MusicBrainz could not be reached. Please retry.',
                    502,
                );
            } finally {
                queue.nextRequestAt = Math.max(
                    queue.nextRequestAt,
                    Date.now() + REQUEST_INTERVAL,
                );
            }

            if (response.status === 429 || response.status === 503) {
                const delay = retryDelay(response, attempt);
                queue.nextRequestAt = Math.max(
                    queue.nextRequestAt,
                    Date.now() + delay,
                );
                if (attempt < RETRY_DELAYS.length && delay <= MAX_RETRY_DELAY)
                    continue;
                throw new CatalogError(
                    'MusicBrainz is busy or rate-limiting requests. Please retry.',
                    503,
                );
            }
            if (!response.ok) {
                if (
                    response.status === 404 &&
                    path.startsWith('release-group/')
                ) {
                    throw new CatalogError(
                        'Album not found in MusicBrainz.',
                        404,
                    );
                }
                throw new CatalogError(
                    `MusicBrainz returned HTTP ${response.status}. Please retry.`,
                    502,
                    response.status,
                );
            }
            try {
                return await response.json();
            } catch (error) {
                console.error('Invalid MusicBrainz JSON:', error);
                throw new CatalogError(
                    'MusicBrainz returned an invalid response. Please retry.',
                    502,
                );
            }
        }
    };

    const result = queue.tail.then(run);
    queue.tail = result.then(
        () => undefined,
        () => undefined,
    );
    if (budget === undefined) return result;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([
            result,
            new Promise<never>((_, reject) => {
                timer = setTimeout(() => reject(timeoutError()), budget);
            }),
        ]);
    } finally {
        clearTimeout(timer);
    }
}

type MusicBrainzRequest<S extends z.ZodType> = {
    /**
     * The `inc` parameter. The schema requires the fields it adds, so that a
     * forgotten include fails loudly.
     */
    inc?: string;
    schema: S;
    /** What the response holds, for logs. */
    label: string;
    /** The error reported when the response is invalid. */
    invalid: string;
};

async function requestValidated<S extends z.ZodType>(
    path: string,
    parameters: URLSearchParams,
    definition: MusicBrainzRequest<S>,
    budget?: number,
    signal?: AbortSignal,
): Promise<z.output<S>> {
    if (definition.inc !== undefined) parameters.set('inc', definition.inc);
    const parsed = parseMusicBrainzResponse(
        definition.schema,
        await request(path, parameters, budget, signal),
        definition.label,
    );
    if (!parsed.success) throw new CatalogError(definition.invalid, 502);
    return parsed.data;
}

const count = z.int().nonnegative();

type ArtistCredits = z.output<typeof zArtistCredit>[] | undefined;

// A Release of a Release Group, as Release Group searches and `inc=releases`
// list them.
const groupReleaseSchema = zRelease.pick({ status: true });
type GroupReleases = z.output<typeof groupReleaseSchema>[] | undefined;

const albumSchema = zReleaseGroup.extend({
    id: zMbid,
    title: z.string(),
    'primary-type': z.string(),
    releases: z.array(groupReleaseSchema).optional(),
});
type AlbumGroup = z.output<typeof albumSchema>;

const albumWithCreditsSchema = albumSchema.extend({
    'artist-credit': z.array(zArtistCredit),
});

const artistSchema = zArtist.extend({ id: zMbid, name: z.string() });
type ArtistValue = z.output<typeof artistSchema>;

function terms(value: string, fields: string[]): string[] {
    return value
        .trim()
        .split(/\s+/u)
        .filter(Boolean)
        .map((term) => {
            const escaped = term.replace(/[+\-&|!(){}[\]^"~*?:\\/]/gu, '\\$&');
            return `(${fields.map((field) => `${field}:${escaped}*`).join(' OR ')})`;
        });
}

function artistCredit(credits: ArtistCredits): string {
    const names = (credits ?? []).map(
        (credit) =>
            (credit.name ?? credit.artist?.name ?? '') +
            (credit.joinphrase ?? ''),
    );
    return names.join('') || 'Unknown artist';
}

function artistCredits(credits: ArtistCredits): AlbumDetail['credits'] {
    return (credits ?? []).flatMap((credit) => {
        const name = credit.name ?? credit.artist?.name ?? '';
        if (!name) return [];
        return [
            {
                id: credit.artist?.id ?? null,
                name,
                joinPhrase: credit.joinphrase ?? '',
            },
        ];
    });
}

function isPseudoOnly(group: {
    count?: number | undefined;
    releases?: GroupReleases;
}): boolean {
    const releases = group.releases;
    return (
        releases !== undefined &&
        releases.length > 0 &&
        group.count === releases.length &&
        releases.every((release) => release.status === 'Pseudo-Release')
    );
}

function parseAlbum(
    group: AlbumGroup & { 'artist-credit'?: ArtistCredits },
): Album {
    const date = group['first-release-date'];
    const credits = artistCredits(group['artist-credit']);
    const album = {
        id: group.id,
        title: group.title,
        artist: artistCredit(group['artist-credit']),
        year:
            date !== undefined && /^\d{4}/u.test(date)
                ? date.slice(0, 4)
                : null,
        ...(credits.some((credit) => credit.id !== null) ? { credits } : {}),
    };
    return {
        ...album,
        metadataSources: metadataProvenance(
            metadataValuesForAlbum(album, 'musicbrainz'),
            albumMetadataFields,
        ),
    };
}

function releaseFormat(value: unknown): OwnedFormat | null {
    if (typeof value !== 'string') return null;
    const format = value.trim().toLowerCase();
    if (
        format.includes('vinyl') ||
        /\blp\b/iu.test(format) ||
        format === '12"' ||
        format === '7"' ||
        format === '10"' ||
        format === 'single-sided'
    )
        return 'vinyl';
    if (format === 'cd' || format === 'compact disc') return 'cd';
    if (format === 'digital media' || format === 'digital' || format === 'file')
        return 'digital';
    if (format.includes('cassette')) return 'cassette';
    return null;
}

type ReleaseClassification = CatalogRelease['classifications'][number];

/** MusicBrainz has types only on the Release Group, not on a Release. */
function releaseClassifications(
    group: Pick<
        z.output<typeof zReleaseGroup>,
        'primary-type' | 'secondary-types'
    >,
): ReleaseClassification[] {
    const types = [group['primary-type'], ...(group['secondary-types'] ?? [])];
    return (['Album', 'EP', 'Single'] as const)
        .filter((name) => types.includes(name))
        .map((name) => ({ name }));
}

function isVinylFormat(format: string): boolean {
    return (
        format.includes('vinyl') ||
        /\blps?\b/iu.test(format) ||
        /\b(?:7|10|12)\s*(?:"|″|”|in(?:ch(?:es)?)?)(?=$|[\s,;/])/iu.test(format)
    );
}

function lpCountInFormat(format: string): number | null {
    const count = /\b(\d+)\s*[x×]?\s*lp\b/iu.exec(format)?.[1];
    if (count !== undefined) {
        const parsed = Number(count);
        return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
    }
    return /\blp\b/iu.test(format) ? 1 : null;
}

function vinylSize(format: string): '7-inch' | '10-inch' | '12-inch' | null {
    const match =
        /\b(7|10|12)\s*(?:"|″|”|in(?:ch(?:es)?)?)(?=$|[\s,;/])/iu.exec(format);
    if (!match) return null;
    const size = Number(match[1]);
    return size === 7
        ? '7-inch'
        : size === 10
          ? '10-inch'
          : size === 12
            ? '12-inch'
            : null;
}

function mediumDetails(
    media: { format?: string | null | undefined }[] | undefined = [],
): {
    formats: OwnedFormat[];
    formatsKnown: boolean;
    mediaKnown: boolean;
    vinylSizes: CatalogRelease['vinylSizes'];
    vinylCount: number | null;
    lpCount: number | null;
    formatDescriptions: string[];
} {
    const formats = new Set<OwnedFormat>();
    const sizes = new Set<CatalogRelease['vinylSizes'][number]>();
    const formatDescriptions: string[] = [];
    let vinylCount = 0;
    let lpCount = 0;
    for (const medium of media) {
        if (typeof medium.format !== 'string') continue;
        const sourceFormat = medium.format.trim();
        if (sourceFormat) formatDescriptions.push(medium.format);
        const normalized = sourceFormat.toLowerCase();
        const format = releaseFormat(sourceFormat);
        if (format) formats.add(format);
        if (!isVinylFormat(normalized)) continue;
        const lpCountForMedium = lpCountInFormat(normalized);
        vinylCount += lpCountForMedium ?? 1;
        const size = vinylSize(normalized);
        if (size) sizes.add(size);
        if (lpCountForMedium !== null) lpCount += lpCountForMedium;
    }
    // A disc dropped as invalid had no known format.
    const mediaKnown =
        media.length > 0 &&
        receivedCount(media) === media.length &&
        media.every(
            (medium) =>
                typeof medium.format === 'string' &&
                medium.format.trim().length > 0,
        );
    return {
        formats: [...formats],
        formatsKnown: mediaKnown,
        mediaKnown,
        vinylSizes: [...sizes].sort(
            (a, b) => Number.parseInt(a, 10) - Number.parseInt(b, 10),
        ),
        vinylCount: mediaKnown && vinylCount > 0 ? vinylCount : null,
        lpCount: mediaKnown && lpCount > 0 ? lpCount : null,
        formatDescriptions,
    };
}

// `inc=recordings` lists every track with its recording.
const releaseTrackSchema = zTrack.extend({
    recording: zRecording.extend({ id: zMbid }),
});
const releaseMediumSchema = zRelease.shape.media.unwrap().element.extend({
    tracks: z.array(releaseTrackSchema),
    pregap: releaseTrackSchema.optional(),
    'data-tracks': z.array(releaseTrackSchema).optional(),
});
type ReleaseMedium = z.output<typeof releaseMediumSchema>;

// Every Release of a Release Group with what Release discovery stores.
const releaseBrowse = {
    inc: 'recordings media labels artist-credits release-groups',
    schema: zBrowseReleasesResponse.pick({ 'release-count': true }).extend({
        'release-count': count,
        releases: z.array(
            zRelease.extend({
                id: zMbid,
                title: z.string(),
                media: z.array(releaseMediumSchema),
                'label-info': zRelease.shape['label-info'].unwrap(),
                'artist-credit': z.array(zArtistCredit),
                'release-group': zReleaseGroup,
            }),
        ),
    }),
    label: 'Release browse',
    invalid: 'MusicBrainz returned an invalid release page. Please retry.',
} satisfies MusicBrainzRequest<z.ZodType>;

/**
 * Discs and tracks as MusicBrainz lists them. A Release without media, or
 * with a disc dropped as invalid, has unknown discs; a disc without tracks,
 * or with a track dropped as invalid, has an unknown track count, and then
 * the Release has no total and no fingerprint.
 */
export function tracklistDetails(
    media: Pick<
        ReleaseMedium,
        'position' | 'format' | 'title' | 'tracks' | 'pregap' | 'data-tracks'
    >[],
): {
    discs: ReleaseDisc[] | null;
    trackCount: number | null;
    tracklistFingerprint: string[] | null;
} {
    if (media.length === 0 || receivedCount(media) > media.length)
        return { discs: null, trackCount: null, tracklistFingerprint: null };
    // A hidden pregap track and data tracks are listed apart from the others.
    // A tracklist is unknown when it is empty or lost a track, a pregap or
    // data tracks.
    const tracklists = media.map((medium) => {
        const dataTracks = medium['data-tracks'] ?? [];
        const tracks = [
            ...(medium.pregap ? [medium.pregap] : []),
            ...medium.tracks,
            ...dataTracks,
        ];
        const lost = droppedFields(medium);
        const dropped =
            lost.has('pregap') ||
            lost.has('data-tracks') ||
            receivedCount(medium.tracks) > medium.tracks.length ||
            receivedCount(dataTracks) > dataTracks.length;
        return tracks.length > 0 && !dropped ? tracks : null;
    });
    const discs = media.map((medium, index) => ({
        position: medium.position ?? null,
        format: medium.format?.trim() || null,
        title: medium.title?.trim() || null,
        trackCount: tracklists[index]?.length ?? null,
    }));
    const known = tracklists.filter((tracks) => tracks !== null);
    const complete = known.length === tracklists.length;
    return {
        discs,
        trackCount: complete
            ? known.reduce((total, tracks) => total + tracks.length, 0)
            : null,
        tracklistFingerprint: complete
            ? [
                  ...new Set(
                      known.flatMap((tracks) =>
                          tracks.map((track) => track.recording.id),
                      ),
                  ),
              ].toSorted()
            : null,
    };
}

type ReleaseIdentificationSource = Pick<
    z.output<typeof zRelease>,
    | 'packaging'
    | 'disambiguation'
    | 'barcode'
    | 'label-info'
    | 'release-events'
    | 'quality'
>;

function knownText(value: string | null | undefined): string | null {
    return value?.trim() || null;
}

/**
 * Packaging, disambiguation, barcode, labels, release events and data
 * quality as MusicBrainz lists them. Empty values and empty lists are
 * unknown, because MusicBrainz sends them for details nobody entered, apart
 * from an empty barcode, which says that the Release has none. A list that
 * lost an item, or any part of one, is unknown too, so that it never replaces
 * a complete one.
 */
export function releaseIdentification(
    release: ReleaseIdentificationSource,
): ReleaseIdentification {
    const labels = (release['label-info'] ?? []).map((info) => ({
        id: info.label?.id ?? null,
        name: knownText(info.label?.name),
        catalogNumber: knownText(info['catalog-number']),
    }));
    const releaseEvents = (release['release-events'] ?? []).map((event) => ({
        country: knownText(event.area?.['iso-3166-1-codes']?.[0]),
        date: knownText(event.date),
    }));
    return {
        packaging: knownText(release.packaging),
        disambiguation: knownText(release.disambiguation),
        barcode: release.barcode?.trim() ?? null,
        labels:
            labels.length > 0 && !lostParts(release['label-info'])
                ? labels
                : null,
        releaseEvents:
            releaseEvents.length > 0 && !lostParts(release['release-events'])
                ? releaseEvents
                : null,
        quality: release.quality ?? null,
    };
}

export async function browseReleases(
    albumId: string,
    offset: number,
    bounded = false,
): Promise<CatalogReleasePage> {
    const parsed = albumIdSchema.safeParse(albumId);
    if (!parsed.success) throw new CatalogError('Invalid album ID.', 400);
    if (!Number.isSafeInteger(offset) || offset < 0)
        throw new CatalogError('Invalid release offset.', 400);

    const data = await requestValidated(
        'release',
        new URLSearchParams({
            'release-group': parsed.data,
            fmt: 'json',
            limit: String(RELEASE_BROWSE_PAGE_SIZE),
            offset: String(offset),
        }),
        releaseBrowse,
        bounded ? REFRESH_REQUEST_BUDGET : undefined,
    );
    const received = receivedCount(data.releases);
    if (received === 0 && offset < data['release-count'])
        throw new CatalogError(
            'MusicBrainz returned an incomplete release page. Please retry.',
            502,
        );

    const releases: CatalogReleasePage['releases'] = [];
    for (const value of data.releases) {
        const details = mediumDetails(value.media);
        const tracklist = tracklistDetails(value.media);
        const status = value.status ?? null;
        const release = {
            id: value.id,
            title: value.title,
            status,
            date: value.date ?? null,
            country: value.country ?? null,
            ...details,
            discs: tracklist.discs,
            trackCount: tracklist.trackCount,
            ...releaseIdentification(value),
            classifications: releaseClassifications(value['release-group']),
            uncertain: status !== 'Official',
        };
        const metadataValues = mergeMetadataValues(
            {},
            {
                title: release.title,
                status: release.status ?? undefined,
                date: release.date ?? undefined,
                country: release.country ?? undefined,
                formats: release.formatsKnown ? release.formats : undefined,
                formatDescriptions:
                    release.formatDescriptions.length > 0
                        ? release.formatDescriptions
                        : undefined,
                ...releaseDetailValues(release),
            },
            'musicbrainz',
        );
        releases.push({
            ...release,
            tracklistFingerprint: tracklist.tracklistFingerprint,
            albumId: value['release-group'].id ?? null,
            metadataSources: metadataProvenance(
                metadataValues,
                releaseMetadataFields,
            ),
        });
    }
    const next = offset + received;
    return {
        releases,
        nextOffset: received > 0 && next < data['release-count'] ? next : null,
        incomplete:
            lostItems(data.releases) ||
            data.releases.some(
                (release) =>
                    lostItems(release.media) ||
                    release.media.some((medium) =>
                        droppedFields(medium).has('format'),
                    ) ||
                    lostParts(release['label-info']) ||
                    lostParts(release['release-events']) ||
                    droppedFields(release).has('release-events'),
            ),
    };
}

const albumLookup = {
    inc: 'artist-credits',
    schema: albumWithCreditsSchema,
    label: 'Release Group',
    invalid: 'MusicBrainz returned an invalid album. Please retry.',
} satisfies MusicBrainzRequest<z.ZodType>;

export async function getAlbumForRefresh(
    id: string,
    bounded = false,
): Promise<{
    album: AlbumDetail;
    /**
     * Whether the credits can replace stored ones: parsing dropped no part of
     * them, and each has a name and an Artist ID, also when MusicBrainz is
     * what left it out.
     */
    creditsComplete: boolean;
}> {
    const parsed = albumIdSchema.safeParse(id);
    if (!parsed.success) throw new CatalogError('Invalid album ID.', 400);
    id = parsed.data;
    const data = await requestValidated(
        `release-group/${id}`,
        new URLSearchParams({ fmt: 'json' }),
        albumLookup,
        bounded ? REFRESH_REQUEST_BUDGET : undefined,
    );
    const album = parseAlbum(data);
    if (data['primary-type'] !== 'Album' || album.id !== id) {
        throw new CatalogError('Album not found in MusicBrainz.', 404);
    }
    const rawCredits = data['artist-credit'];
    const credits = artistCredits(rawCredits);
    return {
        album: { ...album, credits },
        creditsComplete:
            rawCredits.length > 0 &&
            !lostParts(rawCredits) &&
            rawCredits.length === credits.length &&
            credits.every(
                (credit) => credit.id !== null && credit.name.trim().length > 0,
            ),
    };
}

export async function getAlbum(id: string): Promise<AlbumDetail> {
    return (await getAlbumForRefresh(id)).album;
}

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

const releaseEligibilityBrowse = {
    schema: zBrowseReleasesResponse.pick({ 'release-count': true }).extend({
        'release-count': count,
        releases: z.array(groupReleaseSchema),
    }),
    label: 'Release browse',
    invalid: 'MusicBrainz returned an incomplete release page. Please retry.',
} satisfies MusicBrainzRequest<z.ZodType>;

export async function browseReleaseEligibilityPage(
    id: string,
    offset: number,
    bounded = false,
): Promise<{
    eligible: boolean;
    sawPseudo: boolean;
    unknown: boolean;
    nextOffset: number | null;
}> {
    const data = await requestValidated(
        'release',
        new URLSearchParams({
            'release-group': id,
            fmt: 'json',
            limit: '100',
            offset: String(offset),
        }),
        releaseEligibilityBrowse,
        bounded ? REFRESH_REQUEST_BUDGET : undefined,
    );
    const received = receivedCount(data.releases);
    if (received === 0 && offset < data['release-count'])
        throw new CatalogError(releaseEligibilityBrowse.invalid, 502);
    let eligible = false;
    let sawPseudo = false;
    // A dropped Release may be the one that makes the Album eligible.
    let unknown = received === 0 || received > data.releases.length;
    for (const release of data.releases) {
        if (!release.status?.trim()) {
            unknown = true;
            continue;
        }
        if (release.status !== 'Pseudo-Release') eligible = true;
        else sawPseudo = true;
    }
    const next = offset + received;
    return {
        eligible,
        sawPseudo,
        unknown,
        nextOffset: next < data['release-count'] ? next : null,
    };
}

async function releaseEligibility(
    id: string,
): Promise<'eligible' | 'ineligible' | 'unknown'> {
    let offset = 0;
    let sawPseudo = false;
    let unknown = false;
    for (;;) {
        const page = await browseReleaseEligibilityPage(id, offset);
        if (page.eligible) return 'eligible';
        sawPseudo ||= page.sawPseudo;
        unknown ||= page.unknown;
        if (page.nextOffset === null)
            return sawPseudo && !unknown ? 'ineligible' : 'unknown';
        offset = page.nextOffset;
    }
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

const albumSearch = {
    schema: zSearchReleaseGroupsResponse.pick({ count: true }).extend({
        count,
        'release-groups': z.array(
            albumSchema.extend({
                // Search results only: how many Releases the Release Group has.
                count: z.int().optional(),
            }),
        ),
    }),
    label: 'Release Group search',
    invalid: 'MusicBrainz returned an invalid search response. Please retry.',
} satisfies MusicBrainzRequest<z.ZodType>;

export async function searchAlbums(
    input: unknown,
    signal?: AbortSignal,
): Promise<AlbumSearchPage> {
    const parsed = albumSearchSchema.safeParse(input);
    if (!parsed.success) {
        throw new CatalogError(
            parsed.error.issues[0]?.message ?? 'Invalid search input.',
            400,
        );
    }
    const search = parsed.data;
    const clauses = [
        ...terms(search.query, ['artist', 'releasegroup']),
        ...terms(search.artist, ['artist']),
        ...terms(search.album, ['releasegroup']),
    ];
    const data = await requestValidated(
        'release-group',
        new URLSearchParams({
            query: `primarytype:album AND ${clauses.join(' AND ')}`,
            fmt: 'json',
            limit: String(PAGE_SIZE),
            offset: String(search.offset),
        }),
        albumSearch,
        undefined,
        signal,
    );
    const groups = data['release-groups'];
    const received = receivedCount(groups);
    if (groups.length === 0 && search.offset < data.count) {
        throw new CatalogError(
            'MusicBrainz returned an incomplete search page. Please retry.',
            502,
        );
    }
    const albums: Album[] = [];
    for (const group of groups) {
        const album = parseAlbum(group);
        if (group['primary-type'] !== 'Album' || isPseudoOnly(group)) continue;
        albums.push(album);
    }

    const next = search.offset + received;
    return {
        albums,
        nextOffset: received > 0 && next < data.count ? next : null,
        incomplete: lostItems(groups),
    };
}
