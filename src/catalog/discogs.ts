import { z } from 'zod';

const DISCOGS_API_URL = 'https://api.discogs.com/';
const USER_AGENT =
    'Discfolio/0.1.0 (+https://github.com/kristofersokk/Discfolio)';
const PAGE_SIZE = 50;

const artistQuerySchema = z
    .string()
    .trim()
    .min(1, 'Enter an artist to search.')
    .max(200, 'Search terms must be 200 characters or fewer.');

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

export class DiscogsCatalogError extends Error {
    readonly status: number;

    constructor(message: string, status: number, options?: ErrorOptions) {
        super(message, options);
        this.status = status;
    }
}

function readCredentials(): { key: string; secret: string } {
    const key = process.env.DISCOGS_CONSUMER_KEY?.trim();
    const secret = process.env.DISCOGS_CONSUMER_SECRET?.trim();
    if (!key || !secret) {
        throw new DiscogsCatalogError(
            'Discogs credentials are not configured.',
            503,
        );
    }
    return { key, secret };
}

export async function searchDiscogsArtists(
    query: string,
    options: { fetchImpl?: typeof fetch } = {},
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

    let response: Response;
    try {
        response = await (options.fetchImpl ?? fetch)(url, {
            headers: {
                Accept: 'application/json',
                Authorization: `Discogs key=${key}, secret=${secret}`,
                'User-Agent': USER_AGENT,
            },
            cache: 'no-store',
            signal: AbortSignal.timeout(10_000),
        });
    } catch (error) {
        throw new DiscogsCatalogError(
            'Discogs could not be reached. Please retry.',
            502,
            { cause: error },
        );
    }

    if (!response.ok) {
        const message =
            response.status === 401
                ? 'Discogs authentication failed.'
                : response.status === 429
                  ? 'Discogs rate limit reached. Please retry later.'
                  : `Discogs returned HTTP ${response.status}.`;
        throw new DiscogsCatalogError(message, response.status);
    }

    let payload: unknown;
    try {
        payload = await response.json();
    } catch (error) {
        throw new DiscogsCatalogError('Discogs returned invalid JSON.', 502, {
            cause: error,
        });
    }

    const result = searchResponseSchema.safeParse(payload);
    if (!result.success) {
        throw new DiscogsCatalogError(
            'Discogs returned an invalid artist search response.',
            502,
            { cause: result.error },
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
