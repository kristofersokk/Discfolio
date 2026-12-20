import {
    albumIdSchema,
    albumSearchSchema,
    artistSearchSchema,
    offsetSchema,
} from './schemas.ts';
import type { z } from 'zod';
import {
    albumMetadataFields,
    metadataProvenance,
    metadataValuesForAlbum,
    releaseMetadataFields,
    mergeMetadataValues,
    type MetadataProvenance,
    type MetadataValues,
    type SourceIdentifiers,
} from '../library/metadata.ts';
import type { artistCreditSchema, OwnedFormat } from '../library/schemas.ts';

const MUSICBRAINZ_URL = 'https://musicbrainz.org/ws/2/';
const USER_AGENT =
    'Discfolio/0.1.0 ( https://github.com/kristofersokk/Discfolio )';
const PAGE_SIZE = 25;
const ARTIST_RELEASE_PAGE_SIZE = 100;
const ARTIST_RELEASE_EVIDENCE_TTL = 5 * 60_000;
const MAX_CACHED_ARTIST_RELEASE_EVIDENCE = 50;
const REQUEST_INTERVAL = 1000;
const MAX_RETRIES = 2;
const MAX_RETRY_DELAY = 30_000;
const REFRESH_REQUEST_BUDGET = 8_000;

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
    classifications: {
        name: 'Album' | 'EP' | 'Single';
        appliesTo: 'release' | 'album-group';
    }[];
    formatDescriptions: string[];
    uncertain: boolean;
    metadataSources?: MetadataProvenance | undefined;
    metadataValues?: MetadataValues | undefined;
    sourceIds?: SourceIdentifiers | undefined;
};

export type CatalogReleasePage = {
    releases: (CatalogRelease & { formatsKnown: boolean })[];
    nextOffset: number | null;
};

export class CatalogError extends Error {
    readonly status: number;

    constructor(message: string, status: number) {
        super(message);
        this.status = status;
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
    let delay = 1000 * 2 ** attempt;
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

async function request(
    path: string,
    parameters: URLSearchParams,
    budget?: number,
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
                if (attempt < MAX_RETRIES && delay <= MAX_RETRY_DELAY) continue;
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

function record(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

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

function artistCredit(value: unknown): string {
    if (!Array.isArray(value)) return 'Unknown artist';
    const names = value.map((credit: unknown) => {
        if (!record(credit)) return '';
        const artist = record(credit.artist) ? credit.artist : null;
        const name =
            typeof credit.name === 'string'
                ? credit.name
                : typeof artist?.name === 'string'
                  ? artist.name
                  : '';
        return (
            name +
            (typeof credit.joinphrase === 'string' ? credit.joinphrase : '')
        );
    });
    return names.join('') || 'Unknown artist';
}

function artistCredits(value: unknown): AlbumDetail['credits'] {
    if (!Array.isArray(value)) return [];
    return value.flatMap((credit: unknown) => {
        if (!record(credit)) return [];
        const artist = record(credit.artist) ? credit.artist : null;
        const name =
            typeof credit.name === 'string'
                ? credit.name
                : typeof artist?.name === 'string'
                  ? artist.name
                  : '';
        if (!name) return [];
        const id = albumIdSchema.safeParse(artist?.id);
        return [
            {
                id: id.success ? id.data : null,
                name,
                joinPhrase:
                    typeof credit.joinphrase === 'string'
                        ? credit.joinphrase
                        : '',
            },
        ];
    });
}

function isPseudoOnly(group: Record<string, unknown>): boolean {
    const releases = group.releases;
    return (
        Array.isArray(releases) &&
        releases.length > 0 &&
        Number.isInteger(group.count) &&
        group.count === releases.length &&
        releases.every(
            (release: unknown) =>
                record(release) && release.status === 'Pseudo-Release',
        )
    );
}

function parseAlbum(group: unknown): Album {
    if (
        !record(group) ||
        typeof group.id !== 'string' ||
        !albumIdSchema.safeParse(group.id).success ||
        typeof group.title !== 'string' ||
        typeof group['primary-type'] !== 'string'
    ) {
        throw new CatalogError(
            'MusicBrainz returned an invalid album. Please retry.',
            502,
        );
    }
    const date = group['first-release-date'];
    const credits = artistCredits(group['artist-credit']);
    const album = {
        id: group.id.toLowerCase(),
        title: group.title,
        artist: artistCredit(group['artist-credit']),
        year:
            typeof date === 'string' && /^\d{4}/u.test(date)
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

function releaseClassifications(
    release: Record<string, unknown>,
): ReleaseClassification[] {
    const classifications: ReleaseClassification[] = [];
    const add = (
        source: Record<string, unknown>,
        appliesTo: ReleaseClassification['appliesTo'],
    ) => {
        const values = [
            source['primary-type'],
            ...(Array.isArray(source['secondary-types'])
                ? source['secondary-types']
                : []),
        ];
        for (const value of values) {
            const name =
                typeof value === 'string'
                    ? (['Album', 'EP', 'Single'] as const).find(
                          (candidate) => candidate === value,
                      )
                    : undefined;
            if (
                name &&
                !classifications.some(
                    (item) =>
                        item.name === name && item.appliesTo === appliesTo,
                )
            )
                classifications.push({
                    name,
                    appliesTo,
                });
        }
    };
    add(release, 'release');
    if (record(release['release-group']))
        add(release['release-group'], 'album-group');
    return classifications;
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

function mediumDetails(release: Record<string, unknown>): {
    formats: OwnedFormat[];
    formatsKnown: boolean;
    mediaKnown: boolean;
    vinylSizes: CatalogRelease['vinylSizes'];
    vinylCount: number | null;
    lpCount: number | null;
    formatDescriptions: string[];
} {
    const media = Array.isArray(release.media) ? release.media : [];
    const formats = new Set<OwnedFormat>();
    const sizes = new Set<CatalogRelease['vinylSizes'][number]>();
    const formatDescriptions: string[] = [];
    let vinylCount = 0;
    let lpCount = 0;
    for (const medium of media) {
        if (!record(medium) || typeof medium.format !== 'string') continue;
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
    const mediaKnown =
        media.length > 0 &&
        media.every(
            (medium) =>
                record(medium) &&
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

export async function searchReleases(
    albumId: string,
    offset: number,
    bounded = false,
): Promise<CatalogReleasePage> {
    const parsed = albumIdSchema.safeParse(albumId);
    if (!parsed.success) throw new CatalogError('Invalid album ID.', 400);
    if (!Number.isSafeInteger(offset) || offset < 0)
        throw new CatalogError('Invalid release offset.', 400);

    const parameters = new URLSearchParams({
        query: `rgid:${parsed.data}`,
        fmt: 'json',
        limit: String(PAGE_SIZE),
        offset: String(offset),
        inc: 'media+release-groups',
    });
    const data = await request(
        'release',
        parameters,
        bounded ? REFRESH_REQUEST_BUDGET : undefined,
    );
    if (
        !record(data) ||
        !Number.isSafeInteger(data.count) ||
        typeof data.count !== 'number' ||
        data.count < 0 ||
        !Array.isArray(data.releases)
    )
        throw new CatalogError(
            'MusicBrainz returned an invalid release page. Please retry.',
            502,
        );
    if (data.releases.length === 0 && offset < data.count)
        throw new CatalogError(
            'MusicBrainz returned an incomplete release page. Please retry.',
            502,
        );

    const releases: CatalogReleasePage['releases'] = [];
    for (const value of data.releases) {
        if (
            !record(value) ||
            typeof value.id !== 'string' ||
            !albumIdSchema.safeParse(value.id).success ||
            typeof value.title !== 'string'
        )
            throw new CatalogError(
                'MusicBrainz returned an invalid release. Please retry.',
                502,
            );
        const details = mediumDetails(value);
        const status = typeof value.status === 'string' ? value.status : null;
        const release = {
            id: value.id.toLowerCase(),
            title: value.title,
            status,
            date: typeof value.date === 'string' ? value.date : null,
            country: typeof value.country === 'string' ? value.country : null,
            ...details,
            classifications: releaseClassifications(value),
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
            },
            'musicbrainz',
        );
        releases.push({
            ...release,
            metadataSources: metadataProvenance(
                metadataValues,
                releaseMetadataFields,
            ),
        });
    }
    const next = offset + data.releases.length;
    return {
        releases,
        nextOffset: data.releases.length > 0 && next < data.count ? next : null,
    };
}

export async function getAlbumForRefresh(
    id: string,
    bounded = false,
): Promise<{
    album: AlbumDetail;
    creditsComplete: boolean;
}> {
    const parsed = albumIdSchema.safeParse(id);
    if (!parsed.success) throw new CatalogError('Invalid album ID.', 400);
    id = parsed.data;
    const data = await request(
        `release-group/${id}`,
        new URLSearchParams({ fmt: 'json', inc: 'artist-credits' }),
        bounded ? REFRESH_REQUEST_BUDGET : undefined,
    );
    const album = parseAlbum(data);
    if (
        !record(data) ||
        data['primary-type'] !== 'Album' ||
        album.id.toLowerCase() !== id.toLowerCase()
    ) {
        throw new CatalogError('Album not found in MusicBrainz.', 404);
    }
    const rawCredits = data['artist-credit'];
    const credits = artistCredits(rawCredits);
    return {
        album: { ...album, credits },
        creditsComplete:
            Array.isArray(rawCredits) &&
            rawCredits.length > 0 &&
            rawCredits.length === credits.length &&
            credits.every(
                (credit) => credit.id !== null && credit.name.trim().length > 0,
            ),
    };
}

export async function getAlbum(id: string): Promise<AlbumDetail> {
    return (await getAlbumForRefresh(id)).album;
}

export async function getDiscogsReleaseLinksFromMusicBrainz(
    id: string,
): Promise<{ releaseIds: string[]; ambiguous: boolean }> {
    const parsed = albumIdSchema.safeParse(id);
    if (!parsed.success)
        throw new CatalogError('Invalid MusicBrainz Release ID.', 400);
    const value = await request(
        `release/${parsed.data}`,
        new URLSearchParams({ fmt: 'json', inc: 'url-rels' }),
    );
    if (
        !record(value) ||
        typeof value.id !== 'string' ||
        value.id.toLowerCase() !== parsed.data ||
        !Array.isArray(value.relations)
    )
        throw new CatalogError(
            'MusicBrainz returned invalid Release relationships.',
            502,
        );

    const releaseIds = new Set<string>();
    for (const relation of value.relations) {
        if (
            !record(relation) ||
            relation['target-type'] !== 'url' ||
            !record(relation.url) ||
            typeof relation.url.resource !== 'string'
        )
            continue;
        try {
            const url = new URL(relation.url.resource);
            const match = /^\/release\/(\d+)(?:-[^/]+)?\/?$/u.exec(
                url.pathname,
            );
            if (
                url.protocol === 'https:' &&
                (url.hostname === 'discogs.com' ||
                    url.hostname === 'www.discogs.com') &&
                match?.[1]
            )
                releaseIds.add(match[1]);
        } catch {
            continue;
        }
    }

    const ids = [...releaseIds];
    return { releaseIds: ids, ambiguous: ids.length > 1 };
}

export async function searchArtists(input: unknown): Promise<ArtistSearchPage> {
    const parsed = artistSearchSchema.safeParse(input);
    if (!parsed.success)
        throw new CatalogError(
            parsed.error.issues[0]?.message ?? 'Invalid search input.',
            400,
        );
    const { query, offset } = parsed.data;
    const data = await request(
        'artist',
        new URLSearchParams({
            query: terms(query, ['artist', 'alias']).join(' AND '),
            fmt: 'json',
            limit: String(PAGE_SIZE),
            offset: String(offset),
        }),
    );
    if (
        !record(data) ||
        typeof data.count !== 'number' ||
        !Number.isSafeInteger(data.count) ||
        data.count < 0 ||
        !Array.isArray(data.artists) ||
        (data.artists.length === 0 && offset < data.count)
    )
        throw new CatalogError(
            'MusicBrainz returned an invalid artist search response. Please retry.',
            502,
        );
    const artists = data.artists.map((value: unknown): Artist => {
        if (
            !record(value) ||
            typeof value.name !== 'string' ||
            typeof value.id !== 'string' ||
            !albumIdSchema.safeParse(value.id).success
        )
            throw new CatalogError(
                'MusicBrainz returned an invalid artist. Please retry.',
                502,
            );
        return {
            id: value.id.toLowerCase(),
            name: value.name,
            disambiguation:
                typeof value.disambiguation === 'string'
                    ? value.disambiguation
                    : null,
            type: typeof value.type === 'string' ? value.type : null,
            country: typeof value.country === 'string' ? value.country : null,
        };
    });
    const next = offset + data.artists.length;
    return {
        artists,
        nextOffset: next < data.count && data.artists.length > 0 ? next : null,
    };
}

export async function getArtist(id: string): Promise<Artist> {
    const parsed = albumIdSchema.safeParse(id);
    if (!parsed.success) throw new CatalogError('Invalid artist ID.', 400);
    const value = await request(
        `artist/${parsed.data}`,
        new URLSearchParams({ fmt: 'json' }),
    );
    if (
        !record(value) ||
        typeof value.name !== 'string' ||
        value.id !== parsed.data
    )
        throw new CatalogError(
            'MusicBrainz returned an invalid artist. Please retry.',
            502,
        );
    return {
        id: parsed.data,
        name: value.name,
        disambiguation:
            typeof value.disambiguation === 'string'
                ? value.disambiguation
                : null,
        type: typeof value.type === 'string' ? value.type : null,
        country: typeof value.country === 'string' ? value.country : null,
    };
}

export async function artistImageRelationships(
    id: string,
): Promise<{ type: 'image' | 'wikidata'; resource: string }[]> {
    const parsed = albumIdSchema.safeParse(id);
    if (!parsed.success) throw new CatalogError('Invalid artist ID.', 400);
    const value = await request(
        `artist/${parsed.data}`,
        new URLSearchParams({ fmt: 'json', inc: 'url-rels' }),
    );
    if (
        !record(value) ||
        value.id !== parsed.data ||
        !Array.isArray(value.relations)
    )
        throw new CatalogError('Invalid artist relationships.', 502);
    return value.relations.flatMap((relation: unknown) => {
        if (
            !record(relation) ||
            (relation.type !== 'image' && relation.type !== 'wikidata') ||
            relation['target-type'] !== 'url' ||
            !record(relation.url) ||
            typeof relation.url.resource !== 'string'
        )
            return [];
        return [{ type: relation.type, resource: relation.url.resource }];
    });
}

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
    const data = await request(
        'release',
        new URLSearchParams({
            'release-group': id,
            fmt: 'json',
            limit: '100',
            offset: String(offset),
        }),
        bounded ? REFRESH_REQUEST_BUDGET : undefined,
    );
    if (
        !record(data) ||
        typeof data['release-count'] !== 'number' ||
        !Number.isSafeInteger(data['release-count']) ||
        data['release-count'] < 0 ||
        !Array.isArray(data.releases) ||
        (data.releases.length === 0 && offset < data['release-count'])
    )
        throw new CatalogError(
            'MusicBrainz returned an incomplete release page. Please retry.',
            502,
        );
    let eligible = false;
    let sawPseudo = false;
    let unknown = data.releases.length === 0;
    for (const release of data.releases) {
        if (
            !record(release) ||
            typeof release.status !== 'string' ||
            !release.status.trim()
        ) {
            unknown = true;
            continue;
        }
        if (release.status !== 'Pseudo-Release') eligible = true;
        else sawPseudo = true;
    }
    const next = offset + data.releases.length;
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
        const data = await request(
            'release',
            new URLSearchParams({
                artist: id,
                fmt: 'json',
                inc: 'release-groups',
                limit: String(ARTIST_RELEASE_PAGE_SIZE),
                offset: String(requestOffset),
            }),
        );
        if (
            !record(data) ||
            typeof data['release-count'] !== 'number' ||
            !Number.isSafeInteger(data['release-count']) ||
            data['release-count'] < 0 ||
            !Array.isArray(data.releases) ||
            (data.releases.length === 0 &&
                requestOffset < data['release-count'])
        )
            throw new CatalogError(
                'MusicBrainz returned an incomplete artist release page. Please retry.',
                502,
            );

        for (const release of data.releases) {
            if (
                !record(release) ||
                typeof release.status !== 'string' ||
                !release.status.trim() ||
                release.status === 'Pseudo-Release' ||
                !record(release['release-group']) ||
                typeof release['release-group'].id !== 'string'
            )
                continue;
            const groupId = albumIdSchema.safeParse(
                release['release-group'].id,
            );
            if (groupId.success)
                evidence.eligibleIds.add(groupId.data.toLowerCase());
        }

        evidence.nextOffset = requestOffset + data.releases.length;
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

export async function browseDiscography(
    id: string,
    value: unknown,
): Promise<DiscographyPage> {
    const parsedId = albumIdSchema.safeParse(id);
    const parsedOffset = offsetSchema.safeParse(value);
    if (!parsedId.success || !parsedOffset.success)
        throw new CatalogError('Invalid artist ID or offset.', 400);
    const offset = parsedOffset.data;
    const data = await request(
        'release-group',
        new URLSearchParams({
            artist: parsedId.data,
            fmt: 'json',
            limit: String(PAGE_SIZE),
            offset: String(offset),
            type: 'album',
            inc: 'artist-credits',
            'release-group-status': 'all',
        }),
    );
    if (
        !record(data) ||
        typeof data['release-group-count'] !== 'number' ||
        !Number.isSafeInteger(data['release-group-count']) ||
        data['release-group-count'] < 0 ||
        !Array.isArray(data['release-groups']) ||
        (data['release-groups'].length === 0 &&
            offset < data['release-group-count'])
    )
        throw new CatalogError(
            'MusicBrainz returned an incomplete discography page. Please retry.',
            502,
        );
    const groups: unknown[] = data['release-groups'];
    const hasAlbumGroups = groups.some(
        (group) => record(group) && group['primary-type'] === 'Album',
    );
    const batchEligibleIds = hasAlbumGroups
        ? await browseArtistReleaseEvidence(parsedId.data, offset)
        : new Set<string>();
    const albums: AlbumDetail[] = [];
    const ineligibleIds: string[] = [];
    const pseudoOnlyIds: string[] = [];
    const eligibleIds: string[] = [];
    for (const group of groups) {
        if (!record(group))
            throw new CatalogError(
                'MusicBrainz returned an invalid album. Please retry.',
                502,
            );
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
            (!Array.isArray(group['artist-credit']) ||
                group['artist-credit'].length === 0 ||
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
              : !Array.isArray(group.releases)
                ? await releaseEligibility(album.id)
                : group.releases.some(
                        (release: unknown) =>
                            record(release) &&
                            typeof release.status === 'string' &&
                            release.status.trim() !== '' &&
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
    const next = offset + groups.length;
    return {
        albums,
        ineligibleIds,
        pseudoOnlyIds,
        eligibleIds,
        nextOffset:
            next < data['release-group-count'] && groups.length > 0
                ? next
                : null,
        total: data['release-group-count'],
    };
}

export async function searchAlbums(input: unknown): Promise<AlbumSearchPage> {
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
    const parameters = new URLSearchParams({
        query: `primarytype:album AND ${clauses.join(' AND ')}`,
        fmt: 'json',
        limit: String(PAGE_SIZE),
        offset: String(search.offset),
    });
    const data = await request('release-group', parameters);
    if (
        !record(data) ||
        !Number.isSafeInteger(data.count) ||
        typeof data.count !== 'number' ||
        data.count < 0 ||
        !Array.isArray(data['release-groups'])
    ) {
        throw new CatalogError(
            'MusicBrainz returned an invalid search response. Please retry.',
            502,
        );
    }

    const groups: unknown[] = data['release-groups'];
    if (groups.length === 0 && search.offset < data.count) {
        throw new CatalogError(
            'MusicBrainz returned an incomplete search page. Please retry.',
            502,
        );
    }
    const albums: Album[] = [];
    for (const group of groups) {
        if (!record(group)) {
            throw new CatalogError(
                'MusicBrainz returned an invalid album. Please retry.',
                502,
            );
        }
        const album = parseAlbum(group);
        if (group['primary-type'] !== 'Album' || isPseudoOnly(group)) continue;
        albums.push(album);
    }

    const next = search.offset + groups.length;
    return {
        albums,
        nextOffset: groups.length > 0 && next < data.count ? next : null,
    };
}
