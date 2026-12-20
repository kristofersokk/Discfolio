import { z } from 'zod';
import { discogsDataMaxAgeMs } from '@/library/discogs-policy';

const DISCOGS_API_URL = 'https://api.discogs.com/';
const USER_AGENT =
    'Discfolio/0.1.0 (+https://github.com/kristofersokk/Discfolio)';
const PAGE_SIZE = 50;
const RELEASE_PAGE_SIZE = 50;
const MAX_RELEASE_PAGE_SIZE = 100;
const MAX_RELEASE_SEARCH_RESULTS = 10_000;
const MAX_CACHE_ENTRIES = 200;
export const MAX_RELEASE_SEARCH_PAGE = Math.ceil(
    MAX_RELEASE_SEARCH_RESULTS / RELEASE_PAGE_SIZE,
);

const artistQuerySchema = z
    .string()
    .trim()
    .min(1, 'Enter an artist to search.')
    .max(200, 'Search terms must be 200 characters or fewer.');

const releaseSearchSchema = z.object({
    artist: z.string().trim().min(1).max(200),
    title: z.string().trim().min(1).max(200),
});

const releaseSearchResultSchema = z
    .object({
        id: z.number().int().positive(),
        type: z.literal('release'),
        title: z.string().trim().min(1),
        uri: z.string().optional(),
    })
    .passthrough();

const releaseSearchResponseSchema = z
    .object({
        pagination: z.object({
            page: z.number().int().positive(),
            pages: z.number().int().nonnegative(),
            items: z.number().int().nonnegative(),
            per_page: z.number().int().positive().max(MAX_RELEASE_PAGE_SIZE),
            urls: z
                .object({ next: z.string().url().nullable().optional() })
                .nullable()
                .optional(),
        }),
        results: z.array(releaseSearchResultSchema),
    })
    .passthrough();

const discogsReleaseSchema = z.object({
    id: z.number().int().positive(),
    title: z.string().trim().min(1),
    artists: z.array(z.string()),
    labels: z.array(
        z.object({ name: z.string(), catalogNumber: z.string().nullable() }),
    ),
    country: z.string().nullable(),
    date: z.string().nullable(),
    formats: z.array(
        z.object({
            name: z.string(),
            quantity: z.string().nullable(),
            descriptions: z.array(z.string()),
        }),
    ),
    identifiers: z.array(
        z.object({
            type: z.string(),
            value: z.string(),
            description: z.string().nullable(),
        }),
    ),
    notes: z.string().nullable(),
});

const releaseCacheValueSchema = z.object({
    results: z.array(
        z.object({
            id: z.number().int().positive(),
            title: z.string(),
            uri: z.string().optional(),
        }),
    ),
    pagination: z.object({
        page: z.number().int().positive(),
        pages: z.number().int().nonnegative(),
        items: z.number().int().nonnegative(),
        perPage: z.number().int().positive(),
        nextPage: z.number().int().positive().nullable(),
        nextUrl: z.string().url().nullable(),
        capped: z.boolean(),
    }),
});

const searchResultSchema = z
    .object({
        id: z.number().int().positive(),
        type: z.literal('artist'),
        title: z.string().trim().min(1),
        resource_url: z.string().url().optional(),
        uri: z.string().optional(),
    })
    .passthrough();

const searchResponseSchema = z
    .object({
        pagination: z.object({
            page: z.number().int().positive(),
            pages: z.number().int().nonnegative(),
            items: z.number().int().nonnegative(),
            per_page: z.number().int().positive(),
        }),
        results: z.array(searchResultSchema),
    })
    .passthrough();

export type DiscogsArtist = {
    id: number;
    name: string;
    resourceUrl?: string;
    uri?: string;
};

export type DiscogsArtistSearchPage = {
    artists: DiscogsArtist[];
    pagination: {
        page: number;
        pages: number;
        items: number;
        perPage: number;
    };
};

export type DiscogsReleaseSearchPage = {
    results: {
        id: number;
        title: string;
        uri?: string | undefined;
    }[];
    pagination: {
        page: number;
        pages: number;
        items: number;
        perPage: number;
        nextPage: number | null;
        nextUrl: string | null;
        capped: boolean;
    };
};

export type DiscogsRelease = z.infer<typeof discogsReleaseSchema>;
export type DiscogsCatalogCache = Map<
    string,
    { fetchedAt: number; value: unknown }
>;

export type DiscogsFailureReason =
    | 'missing-credentials'
    | 'authentication'
    | 'permission'
    | 'not-found'
    | 'malformed-response'
    | 'rate-limit'
    | 'timeout'
    | 'provider-failure';

export class DiscogsCatalogError extends Error {
    readonly status: number;
    readonly reason: DiscogsFailureReason;

    constructor(
        message: string,
        status: number,
        options?: ErrorOptions,
        reason: DiscogsFailureReason = 'provider-failure',
    ) {
        super(message, options);
        this.status = status;
        this.reason = reason;
    }
}

type LimiterOptions = {
    limit?: number;
    windowMs?: number;
    now?: () => number;
    sleep?: (milliseconds: number) => Promise<void>;
};

export class DiscogsRequestLimiter {
    private readonly windowRequests: number[] = [];
    private limit: number;
    private readonly windowMs: number;
    private readonly now: () => number;
    private readonly sleep: (milliseconds: number) => Promise<void>;
    private tail: Promise<void> = Promise.resolve();
    private providerExternalUsed = 0;
    private providerObservedAt = 0;
    private blockedUntil = 0;

    constructor(options: LimiterOptions = {}) {
        this.limit = options.limit ?? 60;
        this.windowMs = options.windowMs ?? 60_000;
        this.now = options.now ?? Date.now;
        this.sleep = options.sleep ?? sleep;
    }

    run(send: () => Promise<Response>): Promise<Response> {
        const request = this.tail.then(async () => {
            for (;;) {
                const now = this.now();
                while (
                    this.windowRequests[0] !== undefined &&
                    this.windowRequests[0] <= now - this.windowMs
                )
                    this.windowRequests.shift();
                const localRemaining = this.limit - this.windowRequests.length;
                const providerRemaining =
                    this.limit -
                    this.providerExternalUsed -
                    this.windowRequests.length;
                const waitUntil =
                    localRemaining <= 0
                        ? (this.windowRequests[0] ?? now) + this.windowMs
                        : providerRemaining <= 0
                          ? this.providerObservedAt + this.windowMs
                          : 0;
                const wait = Math.max(
                    0,
                    waitUntil - now,
                    this.blockedUntil - now,
                );
                if (wait > 0) {
                    await this.sleep(wait);
                    continue;
                }
                this.windowRequests.push(this.now());
                const response = await send();
                this.observe(response);
                if (response.status === 429) {
                    this.providerObservedAt = this.now();
                    const retryAfter = retryAfterMilliseconds(response);
                    if (retryAfter !== undefined && retryAfter <= 2_000) {
                        this.blockedUntil = Math.max(
                            this.blockedUntil,
                            this.providerObservedAt + retryAfter,
                        );
                    } else
                        this.providerExternalUsed = Math.max(
                            this.providerExternalUsed,
                            this.limit - this.windowRequests.length,
                        );
                }
                return response;
            }
        });
        this.tail = request.then(
            () => undefined,
            () => undefined,
        );
        return request;
    }

    private observe(response: Response): void {
        const rateLimitHeader = response.headers.get('x-discogs-ratelimit');
        const usedHeader = response.headers.get('x-discogs-ratelimit-used');
        const remainingHeader = response.headers.get(
            'x-discogs-ratelimit-remaining',
        );
        const rateLimit = rateLimitHeader ? Number(rateLimitHeader) : NaN;
        const used = usedHeader ? Number(usedHeader) : NaN;
        const remaining = remainingHeader ? Number(remainingHeader) : NaN;
        if (Number.isSafeInteger(rateLimit) && rateLimit > 0)
            this.limit = rateLimit;
        const reportedUsedValues = [
            Number.isSafeInteger(used) && used >= 0 ? used : undefined,
            Number.isSafeInteger(remaining) && remaining >= 0
                ? this.limit - remaining
                : undefined,
        ].filter((value): value is number => value !== undefined);
        const reportedUsed =
            reportedUsedValues.length > 0
                ? Math.max(...reportedUsedValues)
                : undefined;
        if (reportedUsed !== undefined) {
            this.providerObservedAt = this.now();
            this.providerExternalUsed = Math.max(
                0,
                reportedUsed - this.windowRequests.length,
            );
        }
    }
}

declare global {
    var discfolioDiscogsResponseCache: DiscogsCatalogCache | undefined;
    var discfolioDiscogsRequestLimiter: DiscogsRequestLimiter | undefined;
}

const responseCache = (globalThis.discfolioDiscogsResponseCache ??= new Map());
const requestLimiter = (globalThis.discfolioDiscogsRequestLimiter ??=
    new DiscogsRequestLimiter());

type RequestOptions = {
    fetchImpl?: typeof fetch;
    limiter?: DiscogsRequestLimiter;
    sleepImpl?: (milliseconds: number) => Promise<void>;
    page?: number;
    perPage?: number;
    nextUrl?: string;
    cache?: DiscogsCatalogCache;
    now?: () => number;
};

function sleep(milliseconds: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function retryAfterMilliseconds(response: Response): number | undefined {
    const header = response.headers.get('retry-after');
    if (!header) return undefined;
    const seconds = Number(header);
    if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
    const timestamp = Date.parse(header);
    return Number.isFinite(timestamp)
        ? Math.max(0, timestamp - Date.now())
        : undefined;
}

function requestLimiterFor(options: RequestOptions): DiscogsRequestLimiter {
    return (
        options.limiter ??
        (options.fetchImpl ? new DiscogsRequestLimiter() : requestLimiter)
    );
}

async function requestDiscogs(
    url: URL,
    credentials: { key: string; secret: string },
    options: RequestOptions,
): Promise<Response> {
    const fetchImpl = options.fetchImpl ?? fetch;
    const limiter = requestLimiterFor(options);
    const sleepImpl = options.sleepImpl ?? sleep;
    for (let attempt = 0; ; attempt += 1) {
        let response: Response;
        try {
            response = await limiter.run(() =>
                fetchImpl(url, {
                    headers: {
                        Accept: 'application/json',
                        Authorization: `Discogs key=${credentials.key}, secret=${credentials.secret}`,
                        'User-Agent': USER_AGENT,
                    },
                    cache: 'no-store',
                    signal: AbortSignal.timeout(10_000),
                }),
            );
        } catch (error) {
            const timedOut =
                error instanceof Error &&
                (error.name === 'TimeoutError' || error.name === 'AbortError');
            if (attempt < 2) {
                await sleepImpl(250 * 2 ** attempt);
                continue;
            }
            throw new DiscogsCatalogError(
                timedOut
                    ? 'Discogs request timed out. Please retry.'
                    : 'Discogs could not be reached. Please retry.',
                timedOut ? 504 : 502,
                { cause: error },
                timedOut ? 'timeout' : 'provider-failure',
            );
        }

        if (response.status === 429) {
            const delay = retryAfterMilliseconds(response);
            if (attempt < 2) {
                await response.body?.cancel();
                if (delay !== undefined && delay <= 2_000)
                    await sleepImpl(delay);
                continue;
            }
            throw new DiscogsCatalogError(
                'Discogs rate limit reached. Please retry later.',
                429,
                undefined,
                'rate-limit',
            );
        }
        if ([500, 502, 503, 504].includes(response.status) && attempt < 2) {
            await response.body?.cancel();
            await sleepImpl(250 * 2 ** attempt);
            continue;
        }
        return response;
    }
}

function providerError(
    response: Response,
    entity: string,
): DiscogsCatalogError {
    if (response.status === 401)
        return new DiscogsCatalogError(
            'Discogs authentication failed.',
            502,
            undefined,
            'authentication',
        );
    if (response.status === 403)
        return new DiscogsCatalogError(
            `Discogs denied access to ${entity}.`,
            502,
            undefined,
            'permission',
        );
    if (response.status === 404)
        return new DiscogsCatalogError(
            `Discogs ${entity} not found.`,
            404,
            undefined,
            'not-found',
        );
    if (response.status === 429)
        return new DiscogsCatalogError(
            'Discogs rate limit reached. Please retry later.',
            429,
            undefined,
            'rate-limit',
        );
    return new DiscogsCatalogError(
        `Discogs returned HTTP ${response.status}.`,
        502,
        undefined,
        'provider-failure',
    );
}

function cachedValue<T>(
    cache: DiscogsCatalogCache,
    key: string,
    now: number,
    schema: z.ZodType<T>,
): T | undefined {
    const entry = cache.get(key);
    if (!entry) return undefined;
    const age = now - entry.fetchedAt;
    if (age < 0 || age >= discogsDataMaxAgeMs) {
        cache.delete(key);
        return undefined;
    }
    const parsed = schema.safeParse(entry.value);
    if (!parsed.success) {
        cache.delete(key);
        return undefined;
    }
    return parsed.data;
}

function saveCacheValue(
    cache: DiscogsCatalogCache,
    key: string,
    value: unknown,
    fetchedAt: number,
): void {
    cache.delete(key);
    while (cache.size >= MAX_CACHE_ENTRIES) {
        const oldest = cache.keys().next().value;
        if (oldest === undefined) break;
        cache.delete(oldest);
    }
    cache.set(key, { fetchedAt, value });
}

function readCredentials(): { key: string; secret: string } {
    const key = process.env.DISCOGS_CONSUMER_KEY?.trim();
    const secret = process.env.DISCOGS_CONSUMER_SECRET?.trim();
    if (!key || !secret) {
        throw new DiscogsCatalogError(
            'Discogs credentials are not configured.',
            503,
            undefined,
            'missing-credentials',
        );
    }
    return { key, secret };
}

export function assertDiscogsConfigured(): void {
    readCredentials();
}

export async function searchDiscogsArtists(
    query: string,
    options: RequestOptions = {},
): Promise<DiscogsArtistSearchPage> {
    const normalizedQuery = artistQuerySchema.parse(query);
    const { key, secret } = readCredentials();
    const url = new URL('database/search', DISCOGS_API_URL);
    url.search = new URLSearchParams({
        q: normalizedQuery,
        type: 'artist',
        page: '1',
        per_page: String(PAGE_SIZE),
    }).toString();

    const response = await requestDiscogs(url, { key, secret }, options);
    if (!response.ok) throw providerError(response, 'Artist search');

    let payload: unknown;
    try {
        payload = await response.json();
    } catch (error) {
        throw new DiscogsCatalogError(
            'Discogs returned invalid JSON.',
            502,
            { cause: error },
            'malformed-response',
        );
    }

    const result = searchResponseSchema.safeParse(payload);
    if (!result.success) {
        throw new DiscogsCatalogError(
            'Discogs returned an invalid artist search response.',
            502,
            { cause: result.error },
            'malformed-response',
        );
    }

    return {
        artists: result.data.results.map((artist) => ({
            id: artist.id,
            name: artist.title,
            ...(artist.resource_url
                ? { resourceUrl: artist.resource_url }
                : {}),
            ...(artist.uri ? { uri: artist.uri } : {}),
        })),
        pagination: {
            page: result.data.pagination.page,
            pages: result.data.pagination.pages,
            items: result.data.pagination.items,
            perPage: result.data.pagination.per_page,
        },
    };
}

export async function searchDiscogsReleases(
    query: { artist: string; title: string },
    options: RequestOptions = {},
): Promise<DiscogsReleaseSearchPage> {
    const parsedQuery = releaseSearchSchema.safeParse(query);
    if (!parsedQuery.success)
        throw new DiscogsCatalogError(
            parsedQuery.error.issues[0]?.message ??
                'Enter an artist and Release title.',
            400,
        );
    const page = options.page ?? 1;
    const perPage = options.perPage ?? RELEASE_PAGE_SIZE;
    if (
        !Number.isSafeInteger(perPage) ||
        perPage < 1 ||
        perPage > MAX_RELEASE_PAGE_SIZE
    )
        throw new DiscogsCatalogError('Invalid Discogs page size.', 400);
    if (
        !Number.isSafeInteger(page) ||
        page < 1 ||
        page > Math.ceil(MAX_RELEASE_SEARCH_RESULTS / perPage)
    )
        throw new DiscogsCatalogError('Invalid Discogs page.', 400);
    const { key, secret } = readCredentials();
    const now = options.now ?? Date.now;
    const cache = options.cache ?? responseCache;
    const url = options.nextUrl
        ? validatedSearchUrl(
              options.nextUrl,
              'request',
              parsedQuery.data,
              perPage,
          )
        : new URL('database/search', DISCOGS_API_URL);
    if (!options.nextUrl)
        url.search = new URLSearchParams({
            artist: parsedQuery.data.artist,
            release_title: parsedQuery.data.title,
            type: 'release',
            page: String(page),
            per_page: String(perPage),
        }).toString();
    const requestedPage = Number(url.searchParams.get('page'));
    if (
        !Number.isSafeInteger(requestedPage) ||
        requestedPage < 1 ||
        requestedPage !== page
    )
        throw new DiscogsCatalogError('Invalid Discogs page.', 400);
    const cacheKey = `search:${parsedQuery.data.artist}:${parsedQuery.data.title}:${perPage}:${requestedPage}`;
    const cached = cachedValue(cache, cacheKey, now(), releaseCacheValueSchema);
    if (cached) return cached;

    const response = await requestDiscogs(url, { key, secret }, options);
    if (!response.ok) throw providerError(response, 'Release search');

    let payload: unknown;
    try {
        payload = await response.json();
    } catch (error) {
        throw new DiscogsCatalogError(
            'Discogs returned invalid JSON.',
            502,
            { cause: error },
            'malformed-response',
        );
    }

    const result = releaseSearchResponseSchema.safeParse(payload);
    if (!result.success) {
        throw new DiscogsCatalogError(
            'Discogs returned an invalid Release search response.',
            502,
            { cause: result.error },
            'malformed-response',
        );
    }

    if (result.data.pagination.per_page !== perPage)
        throw new DiscogsCatalogError(
            'Discogs returned the wrong Release search page size.',
            502,
            undefined,
            'malformed-response',
        );

    if (result.data.pagination.page !== requestedPage)
        throw new DiscogsCatalogError(
            'Discogs returned the wrong Release search page.',
            502,
            undefined,
            'malformed-response',
        );
    const pagination = result.data.pagination;
    const pageLimit = Math.ceil(MAX_RELEASE_SEARCH_RESULTS / perPage);
    const capped =
        pagination.items > MAX_RELEASE_SEARCH_RESULTS ||
        pagination.pages >= pageLimit;
    const nextPage =
        pagination.page < pagination.pages &&
        (!capped || pagination.page < pageLimit)
            ? pagination.page + 1
            : null;
    const nextUrl =
        nextPage === null
            ? null
            : pagination.urls?.next
              ? validatedSearchUrl(
                    pagination.urls.next,
                    'response',
                    parsedQuery.data,
                    perPage,
                ).toString()
              : (() => {
                    const fallback = new URL(url);
                    fallback.searchParams.set('page', String(nextPage));
                    return fallback.toString();
                })();
    const parsedPage = {
        results: result.data.results.map((release) => ({
            id: release.id,
            title: release.title,
            ...(release.uri ? { uri: release.uri } : {}),
        })),
        pagination: {
            page: pagination.page,
            pages: pagination.pages,
            items: pagination.items,
            perPage: pagination.per_page,
            nextPage,
            nextUrl,
            capped,
        },
    };
    saveCacheValue(cache, cacheKey, parsedPage, now());
    return parsedPage;
}

function validatedSearchUrl(
    value: string,
    origin: 'request' | 'response',
    query: { artist: string; title: string },
    expectedPerPage: number,
): URL {
    let url: URL;
    try {
        url = new URL(value, DISCOGS_API_URL);
    } catch (error) {
        throw new DiscogsCatalogError(
            'Discogs returned an invalid pagination link.',
            origin === 'request' ? 400 : 502,
            { cause: error },
            'malformed-response',
        );
    }
    const page = Number(url.searchParams.get('page'));
    const perPage = Number(url.searchParams.get('per_page'));
    if (
        url.origin !== 'https://api.discogs.com' ||
        url.username ||
        url.password ||
        url.pathname !== '/database/search' ||
        url.searchParams.get('type') !== 'release' ||
        url.searchParams.get('artist') !== query.artist ||
        url.searchParams.get('release_title') !== query.title ||
        !Number.isSafeInteger(page) ||
        page < 1 ||
        page > Math.ceil(MAX_RELEASE_SEARCH_RESULTS / expectedPerPage) ||
        perPage !== expectedPerPage ||
        perPage > MAX_RELEASE_PAGE_SIZE ||
        url.searchParams.has('key') ||
        url.searchParams.has('secret') ||
        url.searchParams.has('token')
    )
        throw new DiscogsCatalogError(
            'Discogs returned an invalid pagination link.',
            origin === 'request' ? 400 : 502,
            undefined,
            'malformed-response',
        );
    return url;
}

export async function getDiscogsRelease(
    releaseId: string,
    options: {
        fetchImpl?: typeof fetch;
        limiter?: DiscogsRequestLimiter;
        sleepImpl?: (milliseconds: number) => Promise<void>;
        cache?: DiscogsCatalogCache;
        now?: () => number;
    } = {},
): Promise<DiscogsRelease> {
    if (!/^\d+$/u.test(releaseId) || !Number.isSafeInteger(Number(releaseId)))
        throw new DiscogsCatalogError('Invalid Discogs Release ID.', 400);
    const { key, secret } = readCredentials();
    const now = options.now ?? Date.now;
    const cache = options.cache ?? responseCache;
    const cacheKey = `release:${releaseId}`;
    const cached = cachedValue(cache, cacheKey, now(), discogsReleaseSchema);
    if (cached) return cached;

    const response = await requestDiscogs(
        new URL(`releases/${releaseId}`, DISCOGS_API_URL),
        { key, secret },
        options,
    );
    if (!response.ok) throw providerError(response, 'Release');

    let payload: unknown;
    try {
        payload = await response.json();
    } catch (error) {
        throw new DiscogsCatalogError(
            'Discogs returned invalid JSON.',
            502,
            { cause: error },
            'malformed-response',
        );
    }
    const raw = z
        .object({
            id: z.number().int().positive(),
            title: z.string().trim().min(1),
            artists: z
                .array(z.object({ name: z.string().trim().min(1) }))
                .optional()
                .default([]),
            labels: z
                .array(
                    z.object({
                        name: z.string().trim().min(1),
                        catno: z.string().nullable().optional(),
                    }),
                )
                .optional()
                .default([]),
            country: z.string().nullable().optional(),
            released: z.string().nullable().optional(),
            formats: z
                .array(
                    z.object({
                        name: z.string().trim().min(1),
                        qty: z
                            .union([z.string(), z.number()])
                            .nullable()
                            .optional(),
                        descriptions: z
                            .array(z.string())
                            .optional()
                            .default([]),
                    }),
                )
                .optional()
                .default([]),
            notes: z.string().nullable().optional(),
            identifiers: z
                .array(
                    z.object({
                        type: z.string().trim().min(1),
                        value: z.string(),
                        description: z.string().nullable().optional(),
                    }),
                )
                .optional()
                .default([]),
        })
        .safeParse(payload);
    if (!raw.success) {
        throw new DiscogsCatalogError(
            'Discogs returned invalid Release details.',
            502,
            { cause: raw.error },
            'malformed-response',
        );
    }
    if (String(raw.data.id) !== releaseId) {
        throw new DiscogsCatalogError(
            'Discogs returned details for a different Release.',
            502,
            undefined,
            'malformed-response',
        );
    }
    const release: DiscogsRelease = {
        id: raw.data.id,
        title: raw.data.title,
        artists: raw.data.artists.map((artist) => artist.name),
        labels: raw.data.labels.map((label) => ({
            name: label.name,
            catalogNumber: label.catno ?? null,
        })),
        country: raw.data.country ?? null,
        date: raw.data.released ?? null,
        formats: raw.data.formats.map((format) => ({
            name: format.name,
            quantity:
                format.qty === undefined || format.qty === null
                    ? null
                    : String(format.qty),
            descriptions: format.descriptions,
        })),
        identifiers: raw.data.identifiers.map((identifier) => ({
            type: identifier.type,
            value: identifier.value,
            description: identifier.description ?? null,
        })),
        notes: raw.data.notes ?? null,
    };
    saveCacheValue(cache, cacheKey, release, now());
    return release;
}
