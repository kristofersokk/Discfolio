import assert from 'node:assert/strict';
import { test } from 'node:test';
import { register } from 'tsx/esm/api';

register();
const {
    getDiscogsRelease,
    DiscogsCatalogError,
    DiscogsRequestLimiter,
    searchDiscogsArtists,
    searchDiscogsReleases,
} = await import('@/catalog/discogs');

test('Discogs artist search authenticates and returns the Raye result', async () => {
    const previousKey = process.env.DISCOGS_CONSUMER_KEY;
    const previousSecret = process.env.DISCOGS_CONSUMER_SECRET;
    process.env.DISCOGS_CONSUMER_KEY = 'test-consumer-key';
    process.env.DISCOGS_CONSUMER_SECRET = 'test-consumer-secret';
    let requestUrl: URL | undefined;
    let requestHeaders: Headers | undefined;

    try {
        const page = await searchDiscogsArtists('Raye', {
            fetchImpl: async (input, init) => {
                const request = new Request(input, init);
                requestUrl = new URL(request.url);
                requestHeaders = request.headers;
                return Response.json({
                    pagination: {
                        page: 1,
                        pages: 1,
                        items: 1,
                        per_page: 50,
                    },
                    results: [
                        {
                            id: 1410750,
                            type: 'artist',
                            title: 'Raye (3)',
                            resource_url:
                                'https://api.discogs.com/artists/1410750',
                            uri: '/artist/1410750-Raye-3',
                        },
                    ],
                });
            },
        });

        assert.deepEqual(page.artists, [
            {
                id: 1410750,
                name: 'Raye (3)',
                resourceUrl: 'https://api.discogs.com/artists/1410750',
                uri: '/artist/1410750-Raye-3',
            },
        ]);
        assert.equal(
            requestUrl?.toString(),
            'https://api.discogs.com/database/search?q=Raye&type=artist&page=1&per_page=50',
        );
        assert.equal(
            requestHeaders?.get('authorization'),
            'Discogs key=test-consumer-key, secret=test-consumer-secret',
        );
        assert.equal(
            requestHeaders?.get('user-agent'),
            'Discfolio/0.1.0 (+https://github.com/kristofersokk/Discfolio)',
        );
    } finally {
        if (previousKey === undefined) delete process.env.DISCOGS_CONSUMER_KEY;
        else process.env.DISCOGS_CONSUMER_KEY = previousKey;
        if (previousSecret === undefined)
            delete process.env.DISCOGS_CONSUMER_SECRET;
        else process.env.DISCOGS_CONSUMER_SECRET = previousSecret;
    }
});

test('Discogs artist search stops clearly when credentials are missing', async () => {
    const previousKey = process.env.DISCOGS_CONSUMER_KEY;
    const previousSecret = process.env.DISCOGS_CONSUMER_SECRET;
    delete process.env.DISCOGS_CONSUMER_KEY;
    delete process.env.DISCOGS_CONSUMER_SECRET;
    let requestStarted = false;

    try {
        await assert.rejects(
            searchDiscogsArtists('Raye', {
                fetchImpl: async () => {
                    requestStarted = true;
                    return Response.json({});
                },
            }),
            (error: unknown) =>
                error instanceof Error &&
                error.message === 'Discogs credentials are not configured.',
        );
        assert.equal(requestStarted, false);
    } finally {
        if (previousKey === undefined) delete process.env.DISCOGS_CONSUMER_KEY;
        else process.env.DISCOGS_CONSUMER_KEY = previousKey;
        if (previousSecret === undefined)
            delete process.env.DISCOGS_CONSUMER_SECRET;
        else process.env.DISCOGS_CONSUMER_SECRET = previousSecret;
    }
});

test('Discogs release search requests pressing candidates with encoded query fields', async () => {
    const previousKey = process.env.DISCOGS_CONSUMER_KEY;
    const previousSecret = process.env.DISCOGS_CONSUMER_SECRET;
    process.env.DISCOGS_CONSUMER_KEY = 'test-consumer-key';
    process.env.DISCOGS_CONSUMER_SECRET = 'test-consumer-secret';
    let requestUrl: URL | undefined;
    let requestHeaders: Headers | undefined;
    const requestUrls: string[] = [];

    try {
        const page = await searchDiscogsReleases(
            { artist: 'Raye & friends', title: 'This Music May Contain Hope' },
            {
                fetchImpl: async (input, init) => {
                    const request = new Request(input, init);
                    requestUrl = new URL(request.url);
                    requestHeaders = request.headers;
                    requestUrls.push(requestUrl.toString());
                    const requestedPage = Number(
                        requestUrl.searchParams.get('page'),
                    );
                    return Response.json({
                        pagination: {
                            page: requestedPage,
                            pages: 2,
                            items: 6,
                            per_page: 50,
                            ...(requestedPage === 1
                                ? {
                                      urls: {
                                          next: 'https://api.discogs.com/database/search?artist=Raye+%26+friends&release_title=This+Music+May+Contain+Hope&type=release&page=2&per_page=50',
                                      },
                                  }
                                : {}),
                        },
                        results: [
                            {
                                id: 987654 + requestedPage - 1,
                                type: 'release',
                                title: 'This Music May Contain Hope',
                                uri: '/release/987654',
                            },
                        ],
                    });
                },
            },
        );

        assert.deepEqual(page.results, [
            {
                id: 987654,
                title: 'This Music May Contain Hope',
                uri: '/release/987654',
            },
        ]);
        assert.equal(page.pagination.nextPage, 2);
        assert.equal(
            page.pagination.nextUrl,
            'https://api.discogs.com/database/search?artist=Raye+%26+friends&release_title=This+Music+May+Contain+Hope&type=release&page=2&per_page=50',
        );
        await searchDiscogsReleases(
            { artist: 'Raye & friends', title: 'This Music May Contain Hope' },
            {
                fetchImpl: async (input, init) => {
                    const request = new Request(input, init);
                    requestUrl = new URL(request.url);
                    requestUrls.push(requestUrl.toString());
                    return Response.json({
                        pagination: {
                            page: 2,
                            pages: 2,
                            items: 6,
                            per_page: 50,
                            urls: { next: null },
                        },
                        results: [],
                    });
                },
                page: 2,
                nextUrl: page.pagination.nextUrl ?? undefined,
            },
        );
        assert.equal(requestUrls.length, 2);
        assert.equal(
            requestUrls[0],
            'https://api.discogs.com/database/search?artist=Raye+%26+friends&release_title=This+Music+May+Contain+Hope&type=release&page=1&per_page=50',
        );
        assert.equal(requestUrls[1], page.pagination.nextUrl);
        assert.equal(
            requestHeaders?.get('authorization'),
            'Discogs key=test-consumer-key, secret=test-consumer-secret',
        );
        assert.equal(
            requestHeaders?.get('user-agent'),
            'Discfolio/0.1.0 (+https://github.com/kristofersokk/Discfolio)',
        );
    } finally {
        if (previousKey === undefined) delete process.env.DISCOGS_CONSUMER_KEY;
        else process.env.DISCOGS_CONSUMER_KEY = previousKey;
        if (previousSecret === undefined)
            delete process.env.DISCOGS_CONSUMER_SECRET;
        else process.env.DISCOGS_CONSUMER_SECRET = previousSecret;
    }
});

test('Discogs Release search accepts 100 results per page and rejects a larger page', async () => {
    const previousKey = process.env.DISCOGS_CONSUMER_KEY;
    const previousSecret = process.env.DISCOGS_CONSUMER_SECRET;
    process.env.DISCOGS_CONSUMER_KEY = 'test-consumer-key';
    process.env.DISCOGS_CONSUMER_SECRET = 'test-consumer-secret';
    let requestUrl: URL | undefined;
    let requestStarted = false;

    try {
        const page = await searchDiscogsReleases(
            { artist: 'Raye', title: 'This Music May Contain Hope' },
            {
                perPage: 100,
                cache: new Map(),
                fetchImpl: async (input, init) => {
                    requestStarted = true;
                    requestUrl = new URL(new Request(input, init).url);
                    return Response.json({
                        pagination: {
                            page: 1,
                            pages: 1,
                            items: 1,
                            per_page: 100,
                        },
                        results: [],
                    });
                },
            },
        );

        assert.equal(requestUrl?.searchParams.get('per_page'), '100');
        assert.equal(page.pagination.perPage, 100);
        requestStarted = false;
        await assert.rejects(
            searchDiscogsReleases(
                { artist: 'Raye', title: 'This Music May Contain Hope' },
                {
                    perPage: 101,
                    cache: new Map(),
                    fetchImpl: async () => {
                        requestStarted = true;
                        return Response.json({});
                    },
                },
            ),
            (error: unknown) =>
                error instanceof DiscogsCatalogError && error.status === 400,
        );
        assert.equal(requestStarted, false);
    } finally {
        if (previousKey === undefined) delete process.env.DISCOGS_CONSUMER_KEY;
        else process.env.DISCOGS_CONSUMER_KEY = previousKey;
        if (previousSecret === undefined)
            delete process.env.DISCOGS_CONSUMER_SECRET;
        else process.env.DISCOGS_CONSUMER_SECRET = previousSecret;
    }
});

test('Discogs pagination rejects unrelated and credentialed URLs before fetching', async () => {
    const previousKey = process.env.DISCOGS_CONSUMER_KEY;
    const previousSecret = process.env.DISCOGS_CONSUMER_SECRET;
    process.env.DISCOGS_CONSUMER_KEY = 'test-consumer-key';
    process.env.DISCOGS_CONSUMER_SECRET = 'test-consumer-secret';
    let requestStarted = false;
    const query =
        'artist=Artist&release_title=Album&type=release&page=2&per_page=50';

    try {
        for (const nextUrl of [
            `https://api.discogs.com.evil/database/search?${query}`,
            `https://user:pass@api.discogs.com/database/search?${query}`,
        ]) {
            await assert.rejects(
                searchDiscogsReleases(
                    { artist: 'Artist', title: 'Album' },
                    {
                        page: 2,
                        nextUrl,
                        fetchImpl: async () => {
                            requestStarted = true;
                            return Response.json({});
                        },
                    },
                ),
                (error: unknown) =>
                    error instanceof DiscogsCatalogError &&
                    error.reason === 'malformed-response',
            );
        }
        assert.equal(requestStarted, false);
    } finally {
        if (previousKey === undefined) delete process.env.DISCOGS_CONSUMER_KEY;
        else process.env.DISCOGS_CONSUMER_KEY = previousKey;
        if (previousSecret === undefined)
            delete process.env.DISCOGS_CONSUMER_SECRET;
        else process.env.DISCOGS_CONSUMER_SECRET = previousSecret;
    }
});

test('Discogs Release details validate the exact pressing and return catalog fields', async () => {
    const previousKey = process.env.DISCOGS_CONSUMER_KEY;
    const previousSecret = process.env.DISCOGS_CONSUMER_SECRET;
    process.env.DISCOGS_CONSUMER_KEY = 'test-consumer-key';
    process.env.DISCOGS_CONSUMER_SECRET = 'test-consumer-secret';
    let requestUrl: URL | undefined;
    let requestHeaders: Headers | undefined;

    try {
        const release = await getDiscogsRelease('987654', {
            fetchImpl: async (input, init) => {
                const request = new Request(input, init);
                requestUrl = new URL(request.url);
                requestHeaders = request.headers;
                return Response.json({
                    id: 987654,
                    title: 'This Music May Contain Hope',
                    artists: [{ name: 'Raye' }],
                    labels: [{ name: 'Human Re Sources', catno: 'HRS-001' }],
                    country: 'UK',
                    released: '2021-01-15',
                    formats: [
                        {
                            name: 'Vinyl',
                            qty: '2',
                            descriptions: ['LP', 'Album', 'Gatefold'],
                        },
                    ],
                    notes: 'Includes a printed inner sleeve.',
                    identifiers: [
                        {
                            type: 'Barcode',
                            value: '0123456789',
                            description: null,
                        },
                    ],
                    images: [{ uri: 'https://example.invalid/artwork.jpg' }],
                });
            },
        });

        assert.deepEqual(release, {
            id: 987654,
            title: 'This Music May Contain Hope',
            artists: ['Raye'],
            labels: [{ name: 'Human Re Sources', catalogNumber: 'HRS-001' }],
            country: 'UK',
            date: '2021-01-15',
            formats: [
                {
                    name: 'Vinyl',
                    quantity: '2',
                    descriptions: ['LP', 'Album', 'Gatefold'],
                },
            ],
            identifiers: [
                {
                    type: 'Barcode',
                    value: '0123456789',
                    description: null,
                },
            ],
            notes: 'Includes a printed inner sleeve.',
        });
        assert.equal(
            requestUrl?.toString(),
            'https://api.discogs.com/releases/987654',
        );
        assert.equal(
            requestHeaders?.get('authorization'),
            'Discogs key=test-consumer-key, secret=test-consumer-secret',
        );
    } finally {
        if (previousKey === undefined) delete process.env.DISCOGS_CONSUMER_KEY;
        else process.env.DISCOGS_CONSUMER_KEY = previousKey;
        if (previousSecret === undefined)
            delete process.env.DISCOGS_CONSUMER_SECRET;
        else process.env.DISCOGS_CONSUMER_SECRET = previousSecret;
    }
});

test('expired Discogs details refresh on demand and are never served after refresh failure', async () => {
    const previousKey = process.env.DISCOGS_CONSUMER_KEY;
    const previousSecret = process.env.DISCOGS_CONSUMER_SECRET;
    process.env.DISCOGS_CONSUMER_KEY = 'test-consumer-key';
    process.env.DISCOGS_CONSUMER_SECRET = 'test-consumer-secret';
    const cache = new Map([
        [
            'release:987654',
            {
                fetchedAt: 0,
                value: {
                    id: 987654,
                    title: 'Stale pressing',
                    artists: [],
                    labels: [],
                    country: null,
                    date: null,
                    formats: [],
                    notes: null,
                },
            },
        ],
    ]);
    let now = 6 * 60 * 60 * 1000;
    let requests = 0;
    const fetchImpl: typeof fetch = async () => {
        requests += 1;
        if (requests > 1) throw new TypeError('network unavailable');
        return Response.json({
            id: 987654,
            title: 'Fresh pressing',
            artists: [],
            labels: [],
            formats: [],
        });
    };
    const limiter = new DiscogsRequestLimiter({
        sleep: async () => undefined,
    });
    try {
        const fresh = await getDiscogsRelease('987654', {
            cache,
            fetchImpl,
            limiter,
            now: () => now,
            sleepImpl: async () => undefined,
        });
        assert.equal(fresh.title, 'Fresh pressing');

        now += 6 * 60 * 60 * 1000;
        await assert.rejects(
            getDiscogsRelease('987654', {
                cache,
                fetchImpl,
                limiter,
                now: () => now,
                sleepImpl: async () => undefined,
            }),
            (error: unknown) =>
                error instanceof DiscogsCatalogError &&
                error.reason === 'provider-failure',
        );
        assert.equal(requests, 4);
    } finally {
        if (previousKey === undefined) delete process.env.DISCOGS_CONSUMER_KEY;
        else process.env.DISCOGS_CONSUMER_KEY = previousKey;
        if (previousSecret === undefined)
            delete process.env.DISCOGS_CONSUMER_SECRET;
        else process.env.DISCOGS_CONSUMER_SECRET = previousSecret;
    }
});

test('Discogs request limiter honors shared response headers and the moving window', async () => {
    let now = 0;
    const waits: number[] = [];
    let sends = 0;
    const limiter = new DiscogsRequestLimiter({
        limit: 60,
        windowMs: 1_000,
        now: () => now,
        sleep: async (milliseconds) => {
            waits.push(milliseconds);
            now += milliseconds;
        },
    });

    await limiter.run(async () => {
        sends += 1;
        return new Response(null, {
            headers: {
                'X-Discogs-Ratelimit': '1',
                'X-Discogs-Ratelimit-Used': '1',
                'X-Discogs-Ratelimit-Remaining': '0',
            },
        });
    });
    await limiter.run(async () => {
        sends += 1;
        return new Response(null, {
            headers: {
                'X-Discogs-Ratelimit': '1',
                'X-Discogs-Ratelimit-Used': '1',
                'X-Discogs-Ratelimit-Remaining': '0',
            },
        });
    });

    assert.equal(sends, 2);
    assert.deepEqual(waits, [1_000]);
});

test('Discogs Retry-After does not override an exhausted provider window', async () => {
    let now = 0;
    const waits: number[] = [];
    const limiter = new DiscogsRequestLimiter({
        limit: 2,
        windowMs: 1_000,
        now: () => now,
        sleep: async (milliseconds) => {
            waits.push(milliseconds);
            now += milliseconds;
        },
    });

    await limiter.run(
        async () =>
            new Response(null, {
                status: 429,
                headers: {
                    'Retry-After': '0.25',
                    'X-Discogs-Ratelimit': '2',
                    'X-Discogs-Ratelimit-Used': '2',
                    'X-Discogs-Ratelimit-Remaining': '0',
                },
            }),
    );
    await limiter.run(async () => new Response(null));

    assert.deepEqual(waits, [1_000]);
});

test('Discogs GET retries transient server failures but surfaces rate limiting', async () => {
    const previousKey = process.env.DISCOGS_CONSUMER_KEY;
    const previousSecret = process.env.DISCOGS_CONSUMER_SECRET;
    process.env.DISCOGS_CONSUMER_KEY = 'test-consumer-key';
    process.env.DISCOGS_CONSUMER_SECRET = 'test-consumer-secret';
    let now = 0;
    const waits: number[] = [];
    let requests = 0;
    const limiter = new DiscogsRequestLimiter({
        now: () => now,
        sleep: async (milliseconds) => {
            waits.push(milliseconds);
            now += milliseconds;
        },
    });

    try {
        const page = await searchDiscogsReleases(
            { artist: 'Transient artist', title: 'Transient title' },
            {
                cache: new Map(),
                limiter,
                sleepImpl: async () => undefined,
                fetchImpl: async () => {
                    requests += 1;
                    if (requests < 3)
                        return new Response(null, { status: 503 });
                    return Response.json({
                        pagination: {
                            page: 1,
                            pages: 1,
                            items: 0,
                            per_page: 50,
                        },
                        results: [],
                    });
                },
            },
        );
        assert.deepEqual(page.results, []);
        assert.equal(requests, 3);

        await assert.rejects(
            searchDiscogsReleases(
                { artist: 'Limited artist', title: 'Limited title' },
                {
                    limiter,
                    sleepImpl: async () => undefined,
                    fetchImpl: async () => {
                        requests += 1;
                        return new Response(null, {
                            status: 429,
                            headers: {
                                'X-Discogs-Ratelimit': '60',
                                'X-Discogs-Ratelimit-Used': '60',
                                'X-Discogs-Ratelimit-Remaining': '0',
                            },
                        });
                    },
                },
            ),
            (error: unknown) =>
                error instanceof DiscogsCatalogError &&
                error.reason === 'rate-limit',
        );
        assert.equal(requests, 6);
        assert.deepEqual(waits, [60_000, 60_000]);
    } finally {
        if (previousKey === undefined) delete process.env.DISCOGS_CONSUMER_KEY;
        else process.env.DISCOGS_CONSUMER_KEY = previousKey;
        if (previousSecret === undefined)
            delete process.env.DISCOGS_CONSUMER_SECRET;
        else process.env.DISCOGS_CONSUMER_SECRET = previousSecret;
    }
});

test('Discogs GET waits for a short Retry-After before its bounded retry', async () => {
    const previousKey = process.env.DISCOGS_CONSUMER_KEY;
    const previousSecret = process.env.DISCOGS_CONSUMER_SECRET;
    process.env.DISCOGS_CONSUMER_KEY = 'test-consumer-key';
    process.env.DISCOGS_CONSUMER_SECRET = 'test-consumer-secret';
    let now = 0;
    let requests = 0;
    const waits: number[] = [];
    const sleep = async (milliseconds: number) => {
        waits.push(milliseconds);
        now += milliseconds;
    };
    const limiter = new DiscogsRequestLimiter({
        now: () => now,
        sleep,
    });

    try {
        const page = await searchDiscogsReleases(
            { artist: 'Retry artist', title: 'Retry title' },
            {
                limiter,
                cache: new Map(),
                now: () => now,
                sleepImpl: sleep,
                fetchImpl: async () => {
                    requests += 1;
                    if (requests === 1)
                        return new Response(null, {
                            status: 429,
                            headers: { 'Retry-After': '0.25' },
                        });
                    return Response.json({
                        pagination: {
                            page: 1,
                            pages: 1,
                            items: 0,
                            per_page: 50,
                            urls: { next: null },
                        },
                        results: [],
                    });
                },
            },
        );
        assert.deepEqual(page.results, []);
        assert.equal(requests, 2);
        assert.deepEqual(waits, [250]);
    } finally {
        if (previousKey === undefined) delete process.env.DISCOGS_CONSUMER_KEY;
        else process.env.DISCOGS_CONSUMER_KEY = previousKey;
        if (previousSecret === undefined)
            delete process.env.DISCOGS_CONSUMER_SECRET;
        else process.env.DISCOGS_CONSUMER_SECRET = previousSecret;
    }
});

test('Discogs GET retries after the local limiter recovers from a long Retry-After', async () => {
    const previousKey = process.env.DISCOGS_CONSUMER_KEY;
    const previousSecret = process.env.DISCOGS_CONSUMER_SECRET;
    process.env.DISCOGS_CONSUMER_KEY = 'test-consumer-key';
    process.env.DISCOGS_CONSUMER_SECRET = 'test-consumer-secret';
    let now = 0;
    let requests = 0;
    const waits: number[] = [];
    const limiter = new DiscogsRequestLimiter({
        limit: 1,
        windowMs: 1_000,
        now: () => now,
        sleep: async (milliseconds) => {
            waits.push(milliseconds);
            now += milliseconds;
        },
    });

    try {
        const page = await searchDiscogsReleases(
            { artist: 'Retry artist', title: 'Retry title' },
            {
                limiter,
                cache: new Map(),
                now: () => now,
                sleepImpl: async () => undefined,
                fetchImpl: async () => {
                    requests += 1;
                    if (requests === 1)
                        return new Response(null, {
                            status: 429,
                            headers: { 'Retry-After': '3' },
                        });
                    return Response.json({
                        pagination: {
                            page: 1,
                            pages: 1,
                            items: 0,
                            per_page: 50,
                            urls: { next: null },
                        },
                        results: [],
                    });
                },
            },
        );

        assert.deepEqual(page.results, []);
        assert.equal(requests, 2);
        assert.deepEqual(waits, [1_000]);
    } finally {
        if (previousKey === undefined) delete process.env.DISCOGS_CONSUMER_KEY;
        else process.env.DISCOGS_CONSUMER_KEY = previousKey;
        if (previousSecret === undefined)
            delete process.env.DISCOGS_CONSUMER_SECRET;
        else process.env.DISCOGS_CONSUMER_SECRET = previousSecret;
    }
});

test('Discogs search reports the 10,000-result ceiling as incomplete', async () => {
    const previousKey = process.env.DISCOGS_CONSUMER_KEY;
    const previousSecret = process.env.DISCOGS_CONSUMER_SECRET;
    process.env.DISCOGS_CONSUMER_KEY = 'test-consumer-key';
    process.env.DISCOGS_CONSUMER_SECRET = 'test-consumer-secret';
    try {
        const page = await searchDiscogsReleases(
            { artist: 'Capped artist', title: 'Capped title' },
            {
                page: 200,
                cache: new Map(),
                fetchImpl: async () =>
                    Response.json({
                        pagination: {
                            page: 200,
                            pages: 200,
                            items: 12_345,
                            per_page: 50,
                        },
                        results: [],
                    }),
            },
        );
        assert.equal(page.pagination.capped, true);
        assert.equal(page.pagination.nextPage, null);
        assert.equal(page.pagination.nextUrl, null);
    } finally {
        if (previousKey === undefined) delete process.env.DISCOGS_CONSUMER_KEY;
        else process.env.DISCOGS_CONSUMER_KEY = previousKey;
        if (previousSecret === undefined)
            delete process.env.DISCOGS_CONSUMER_SECRET;
        else process.env.DISCOGS_CONSUMER_SECRET = previousSecret;
    }
});

test('Discogs auth, permission, missing Release, and malformed detail failures stay distinct', async () => {
    const previousKey = process.env.DISCOGS_CONSUMER_KEY;
    const previousSecret = process.env.DISCOGS_CONSUMER_SECRET;
    process.env.DISCOGS_CONSUMER_KEY = 'test-consumer-key';
    process.env.DISCOGS_CONSUMER_SECRET = 'test-consumer-secret';
    try {
        for (const [status, reason] of [
            [401, 'authentication'],
            [403, 'permission'],
        ] as const) {
            await assert.rejects(
                searchDiscogsReleases(
                    {
                        artist: `Status ${status}`,
                        title: `Status ${status}`,
                    },
                    {
                        cache: new Map(),
                        fetchImpl: async () => new Response(null, { status }),
                    },
                ),
                (error: unknown) =>
                    error instanceof DiscogsCatalogError &&
                    error.reason === reason,
            );
        }

        await assert.rejects(
            getDiscogsRelease('246810', {
                cache: new Map(),
                fetchImpl: async () => new Response(null, { status: 404 }),
            }),
            (error: unknown) =>
                error instanceof DiscogsCatalogError &&
                error.reason === 'not-found',
        );
        await assert.rejects(
            getDiscogsRelease('135790', {
                cache: new Map(),
                fetchImpl: async () =>
                    Response.json({ id: 135791, title: 'A different Release' }),
            }),
            (error: unknown) =>
                error instanceof DiscogsCatalogError &&
                error.reason === 'malformed-response',
        );
    } finally {
        if (previousKey === undefined) delete process.env.DISCOGS_CONSUMER_KEY;
        else process.env.DISCOGS_CONSUMER_KEY = previousKey;
        if (previousSecret === undefined)
            delete process.env.DISCOGS_CONSUMER_SECRET;
        else process.env.DISCOGS_CONSUMER_SECRET = previousSecret;
    }
});
