import { albumIdSchema, albumSearchSchema } from './schemas.ts';
import type { z } from 'zod';
import type { artistCreditSchema } from '../library/schemas.ts';

const MUSICBRAINZ_URL = 'https://musicbrainz.org/ws/2/';
const USER_AGENT =
    'Discfolio/0.1.0 ( https://github.com/kristofersokk/Discfolio )';
const PAGE_SIZE = 25;
const REQUEST_INTERVAL = 1000;
const MAX_RETRIES = 2;
const MAX_RETRY_DELAY = 30_000;

export type Album = {
    id: string;
    title: string;
    artist: string;
    year: string | null;
};

export type AlbumDetail = Album & {
    credits: z.infer<typeof artistCreditSchema>[];
};

export type AlbumSearchPage = {
    albums: Album[];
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

declare global {
    // Shared by route modules within the server process.
    var discfolioMusicBrainzQueue: RequestQueue | undefined;
}

const queue = (globalThis.discfolioMusicBrainzQueue ??= {
    tail: Promise.resolve(),
    nextRequestAt: 0,
});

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
): Promise<unknown> {
    const run = async (): Promise<unknown> => {
        const base = process.env.DISCFOLIO_MUSICBRAINZ_URL ?? MUSICBRAINZ_URL;
        const url = new URL(path, base.endsWith('/') ? base : `${base}/`);
        url.search = parameters.toString();

        for (let attempt = 0; ; attempt += 1) {
            const wait = Math.max(0, queue.nextRequestAt - Date.now());
            if (wait > MAX_RETRY_DELAY) {
                throw new CatalogError(
                    'MusicBrainz is busy or rate-limiting requests. Please retry later.',
                    503,
                );
            }
            await sleep(wait);
            queue.nextRequestAt = Date.now() + REQUEST_INTERVAL;
            let response: Response;
            try {
                response = await fetch(url, {
                    headers: {
                        'User-Agent': USER_AGENT,
                        Accept: 'application/json',
                    },
                    cache: 'no-store',
                    signal: AbortSignal.timeout(15_000),
                });
            } catch (error) {
                console.error('MusicBrainz request failed:', error);
                throw new CatalogError(
                    'MusicBrainz could not be reached. Please retry.',
                    502,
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
    return result;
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
    return {
        id: group.id.toLowerCase(),
        title: group.title,
        artist: artistCredit(group['artist-credit']),
        year:
            typeof date === 'string' && /^\d{4}/u.test(date)
                ? date.slice(0, 4)
                : null,
    };
}

export async function getAlbum(id: string): Promise<AlbumDetail> {
    const parsed = albumIdSchema.safeParse(id);
    if (!parsed.success) throw new CatalogError('Invalid album ID.', 400);
    id = parsed.data;
    const data = await request(
        `release-group/${id}`,
        new URLSearchParams({ fmt: 'json', inc: 'artist-credits' }),
    );
    const album = parseAlbum(data);
    if (
        !record(data) ||
        data['primary-type'] !== 'Album' ||
        album.id.toLowerCase() !== id.toLowerCase()
    ) {
        throw new CatalogError('Album not found in MusicBrainz.', 404);
    }
    return { ...album, credits: artistCredits(data['artist-credit']) };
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
