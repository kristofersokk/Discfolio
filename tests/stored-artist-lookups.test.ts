import './support/no-request-spacing.ts';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { artistLinks } from '@/catalog/artist-links';
import { createDatabaseConfig } from '@/db/config';
import { GET as getDescriptionRoute } from '@/app/api/artists/[id]/description/route';
import { getArtistDescription } from '@/library/artist-description';
import { getArtistImage } from '@/library/artist-image';
import { openArtist } from '@/library/discography-store';

const artistId = '00000000-0000-4000-8000-000000000042';
const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l3sAAAAASUVORK5CYII=',
    'base64',
);
const text =
    'An Artist is a band. \nIt has two paragraphs, "quotes" & <signs>.';
const articleUrl = 'https://en.wikipedia.org/wiki/An_Artist_(band)';
const found = { text, title: 'An Artist (band)', url: articleUrl };
const statement = (value: string) => ({
    rank: 'normal',
    mainsnak: { snaktype: 'value', datavalue: { type: 'string', value } },
});

/** A statement whose value is of another type than it says. */
const unreadable = {
    rank: 'normal',
    mainsnak: { snaktype: 'value', datavalue: { type: 'string', value: 5 } },
};
const relation = (type: unknown, resource: unknown) => ({
    type,
    'target-type': 'url',
    url: { resource },
});
const itemLink = relation('wikidata', 'https://www.wikidata.org/wiki/Q42');
/** What MusicBrainz answers with these links. */
const withLinks =
    (...relations: unknown[]) =>
    () =>
        Response.json({ id: artistId, name: 'An Artist', relations });
/** What Wikidata answers with these claims, and an English article. */
const withClaims = (claims: Record<string, unknown[]>) => () =>
    Response.json({
        entities: {
            Q42: {
                id: 'Q42',
                claims,
                sitelinks: { enwiki: { title: 'An Artist (band)' } },
            },
        },
    });
/** A good answer that is far larger than a real one. */
const tooLarge = (answer: Record<string, unknown>) => () =>
    Response.json({ ...answer, padding: ' '.repeat(5 * 1024 * 1024) });
const artistItem = (claims: Record<string, unknown[]>) => ({
    entities: {
        Q42: {
            id: 'Q42',
            claims: { P434: [statement(artistId)], ...claims },
            sitelinks: { enwiki: { title: 'An Artist (band)' } },
        },
    },
});

/**
 * Answers MusicBrainz, Wikidata, Commons and Wikipedia for one Artist, with a fresh
 * database. Change the returned `services` to change the answers.
 */
async function withServices(t: TestContext) {
    t.mock.method(console, 'warn', () => undefined);
    t.mock.method(console, 'error', () => undefined);
    forgetLinks();
    const directory = mkdtempSync(
        join(process.cwd(), '.scratch', 'stored-artist-lookups-'),
    );
    const previous = process.env.DISCFOLIO_CONFIG_DIR;
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    t.after(() => {
        if (previous === undefined) delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previous;
        rmSync(directory, { recursive: true, force: true });
    });
    const config = createDatabaseConfig(directory);
    const orm = await MikroORM.init({
        ...config,
        migrations: { ...config.migrations, snapshot: false },
    });
    try {
        await orm.migrator.up();
    } finally {
        await orm.close();
    }
    const services = {
        /** The file that Wikidata names as the Artist's image. */
        image: null as string | null,
        /** The MusicBrainz ID that the Wikidata item names. */
        itemArtist: artistId,
        /** The title that Wikidata gives the article, and the article. */
        article: null as string | null,
        page: {
            title: 'An Artist (band)',
            extract: text,
            canonicalurl: articleUrl,
        } as Record<string, unknown>,
        /** Answers that replace those of a host. */
        instead: {} as Record<string, () => Response>,
        requests: [] as string[],
    };
    t.mock.method(globalThis, 'fetch', async (input: string | URL) => {
        const url = new URL(String(input));
        const has = (name: string, value: string) =>
            url.searchParams.get(name)?.split('|').includes(value) ?? false;
        services.requests.push(url.hostname);
        const instead = services.instead[url.hostname];
        if (instead) return instead();
        if (url.hostname === 'musicbrainz.org')
            return Response.json({
                id: artistId,
                name: 'An Artist',
                // Only sent when asked for.
                relations: has('inc', 'url-rels') ? [itemLink] : undefined,
            });
        if (url.hostname === 'www.wikidata.org')
            return Response.json({
                entities: {
                    Q42: {
                        id: 'Q42',
                        claims: {
                            P434: [statement(services.itemArtist)],
                            ...(services.image && {
                                P18: [statement(services.image)],
                            }),
                        },
                        ...(has('props', 'sitelinks') && {
                            sitelinks: services.article
                                ? { enwiki: { title: services.article } }
                                : {},
                        }),
                    },
                },
            });
        if (url.hostname === 'en.wikipedia.org')
            return Response.json({
                query: {
                    pages:
                        has('exintro', '1') &&
                        has('explaintext', '1') &&
                        has('prop', 'extracts') &&
                        has('titles', services.article ?? '')
                            ? [services.page]
                            : [],
                },
            });
        if (url.hostname === 'commons.wikimedia.org')
            return Response.json({
                query: {
                    pages: [
                        {
                            title: url.searchParams.get('titles'),
                            imageinfo: [
                                {
                                    url: 'https://upload.wikimedia.org/a.png',
                                    mime: 'image/png',
                                    extmetadata: {
                                        Artist: { value: 'Photographer' },
                                        LicenseShortName: {
                                            value: 'CC BY 4.0',
                                        },
                                        LicenseUrl: {
                                            value: 'https://creativecommons.org/licenses/by/4.0/',
                                        },
                                    },
                                },
                            ],
                        },
                    ],
                },
            });
        return new Response(pixel, {
            headers: { 'Content-Type': 'image/png' },
        });
    });
    return services;
}

/** As after a restart. */
function forgetLinks() {
    globalThis.discfolioArtistLinks?.received.clear();
}

const unavailable = () => new Response(null, { status: 404 });
const broken = () => new Response('<html>');

test('that an Artist has no image is stored, and no service is asked again', async (t) => {
    const services = await withServices(t);
    assert.equal(await getArtistImage(artistId), null);
    assert.deepEqual(services.requests, [
        'musicbrainz.org',
        'www.wikidata.org',
    ]);
    services.requests.length = 0;
    assert.equal(await getArtistImage(artistId), null);
    assert.deepEqual(services.requests, []);
});

test('an Artist that MusicBrainz does not have has no image', async (t) => {
    const services = await withServices(t);
    services.instead['musicbrainz.org'] = unavailable;
    assert.equal(await getArtistImage(artistId), null);
    services.requests.length = 0;
    assert.equal(await getArtistImage(artistId), null);
    assert.deepEqual(services.requests, []);
});

test('an update or a refresh of the discography looks for a missing image again', async (t) => {
    const services = await withServices(t);
    assert.equal(await getArtistImage(artistId), null);
    services.image = 'Found.png';
    // Opening the page again is neither.
    await openArtist(artistId);
    assert.equal(await getArtistImage(artistId), null);
    await openArtist(artistId, true);
    assert.equal((await getArtistImage(artistId))?.credit, 'Photographer');
    services.requests.length = 0;
    assert.equal((await getArtistImage(artistId))?.credit, 'Photographer');
    await openArtist(artistId, true);
    assert.equal((await getArtistImage(artistId))?.credit, 'Photographer');
    assert.deepEqual(services.requests, ['musicbrainz.org']);
});

test('a missing image that is looked for again and not found is stored again', async (t) => {
    const services = await withServices(t);
    await getArtistImage(artistId);
    await openArtist(artistId, true);
    services.requests.length = 0;
    assert.equal(await getArtistImage(artistId), null);
    assert.ok(services.requests.includes('www.wikidata.org'));
    services.requests.length = 0;
    assert.equal(await getArtistImage(artistId), null);
    assert.deepEqual(services.requests, []);
});

for (const [host, failure, answer] of [
    ['musicbrainz.org', 'an error', () => new Response('{}', { status: 400 })],
    ['www.wikidata.org', 'an error', () => new Response(null, { status: 503 })],
    ['www.wikidata.org', 'another shape', () => Response.json({})],
    [
        'www.wikidata.org',
        'an item without claims',
        () => Response.json({ entities: { Q42: { id: 'Q42' } } }),
    ],
    [
        'musicbrainz.org',
        'a link whose address cannot be read',
        withLinks(relation('wikidata', 'no address')),
    ],
    [
        'musicbrainz.org',
        'a link without an address',
        withLinks({ type: 'wikidata', 'target-type': 'url' }),
    ],
    [
        'musicbrainz.org',
        'a link whose kind cannot be read',
        withLinks(relation(5, 'https://www.wikidata.org/wiki/Q42')),
    ],
    ['musicbrainz.org', 'a link that is no object', withLinks('wikidata')],
    [
        'www.wikidata.org',
        'a MusicBrainz ID that cannot be read',
        withClaims({ P434: [unreadable] }),
    ],
    [
        'www.wikidata.org',
        'an image that cannot be read',
        withClaims({ P434: [statement(artistId)], P18: [unreadable] }),
    ],
    [
        'www.wikidata.org',
        'an answer that is too large',
        tooLarge(artistItem({})),
    ],
    ['commons.wikimedia.org', 'a page that is not JSON', broken],
    ['commons.wikimedia.org', 'another shape', () => Response.json({})],
    [
        'commons.wikimedia.org',
        'no page',
        () => Response.json({ query: { pages: [] } }),
    ],
    [
        'commons.wikimedia.org',
        'an answer that is too large',
        tooLarge({
            query: { pages: [{ title: 'File:Portrait.png', missing: true }] },
        }),
    ],
    ['upload.wikimedia.org', 'no image', broken],
] as const)
    test(`a failure of ${host} (${failure}) is not stored as a missing image`, async (t) => {
        const services = await withServices(t);
        services.image = 'Portrait.png';
        services.instead[host] = answer;
        await assert.rejects(getArtistImage(artistId));
        services.instead = {};
        assert.equal((await getArtistImage(artistId))?.credit, 'Photographer');
    });

test('a link that came unreadable with the Artist is asked for again, not stored as a missing image', async (t) => {
    const services = await withServices(t);
    services.image = 'Portrait.png';
    services.instead['musicbrainz.org'] = withLinks(
        relation('wikidata', 'no address'),
    );
    assert.equal((await openArtist(artistId)).name, 'An Artist');
    services.instead = {};
    assert.equal((await getArtistImage(artistId))?.credit, 'Photographer');
});

test('an unreadable link of a kind that is not used changes nothing', async (t) => {
    const services = await withServices(t);
    services.instead['musicbrainz.org'] = withLinks(
        relation('official homepage', 'no address'),
        { type: 'discogs', 'target-type': 5 },
        itemLink,
    );
    await openArtist(artistId);
    assert.equal(await getArtistImage(artistId), null);
    services.requests.length = 0;
    assert.equal(await getArtistImage(artistId), null);
    assert.deepEqual(services.requests, []);
});

test('what can be read still leads to the image and the description', async (t) => {
    const services = await withServices(t);
    services.article = 'An Artist (band)';
    services.instead['musicbrainz.org'] = withLinks(
        'wikidata',
        relation('image', 'no address'),
        itemLink,
    );
    services.instead['www.wikidata.org'] = withClaims({
        P434: [unreadable, statement(artistId)],
        P18: [unreadable, statement('Portrait.png')],
    });
    assert.equal((await getArtistImage(artistId))?.credit, 'Photographer');
    assert.deepEqual(await getArtistDescription(artistId), found);
});

test('a Wikidata item whose image is unknown, none or deprecated has no image', async (t) => {
    const services = await withServices(t);
    services.instead['www.wikidata.org'] = withClaims({
        P434: [statement(artistId)],
        P18: [
            { rank: 'normal', mainsnak: { snaktype: 'somevalue' } },
            { rank: 'preferred', mainsnak: { snaktype: 'novalue' } },
            { ...statement('Old.png'), rank: 'deprecated' },
            { ...unreadable, rank: 'deprecated' },
        ],
    });
    assert.equal(await getArtistImage(artistId), null);
    services.requests.length = 0;
    assert.equal(await getArtistImage(artistId), null);
    assert.deepEqual(services.requests, []);
});

test('an answer without an end is not read to it', async (t) => {
    const services = await withServices(t);
    let chunks = 0;
    let stopped = false;
    services.instead['www.wikidata.org'] = () =>
        new Response(
            new ReadableStream({
                pull(controller) {
                    chunks += 1;
                    controller.enqueue(new Uint8Array(1024 * 1024).fill(32));
                    // Ends here all the same, should nobody stop it.
                    if (chunks === 32) controller.close();
                },
                cancel() {
                    stopped = true;
                },
            }),
        );
    await assert.rejects(getArtistDescription(artistId));
    assert.ok(stopped);
    assert.ok(chunks < 10, `${chunks} MB were read`);
});

test('a failure keeps the stored missing image, and the next visit looks again', async (t) => {
    const services = await withServices(t);
    await getArtistImage(artistId);
    await openArtist(artistId, true);
    services.image = 'Found.png';
    services.instead['www.wikidata.org'] = broken;
    assert.equal(await getArtistImage(artistId), null);
    services.instead = {};
    assert.equal((await getArtistImage(artistId))?.credit, 'Photographer');
});

test('a Wikidata item without any claims has no image', async (t) => {
    const services = await withServices(t);
    // MediaWiki writes an empty object as a list.
    services.instead['www.wikidata.org'] = () =>
        Response.json({ entities: { Q42: { id: 'Q42', claims: [] } } });
    assert.equal(await getArtistImage(artistId), null);
});

test('a Wikidata item that was merged into another is still found', async (t) => {
    const services = await withServices(t);
    services.instead['www.wikidata.org'] = () =>
        Response.json({
            entities: {
                Q42: {
                    id: 'Q43',
                    redirects: { from: 'Q42', to: 'Q43' },
                    claims: {
                        P434: [statement(artistId)],
                        P18: [statement('Portrait.png')],
                    },
                },
            },
        });
    assert.equal((await getArtistImage(artistId))?.credit, 'Photographer');
});

/** What the Artist route answers about the description. */
async function known(refresh = false) {
    const { description, descriptionDue } = await openArtist(artistId, refresh);
    return { description, descriptionDue };
}

test('a description is stored unchanged with its article, and no service is asked again', async (t) => {
    const services = await withServices(t);
    services.article = 'An Artist (band)';
    assert.deepEqual(await known(), {
        description: undefined,
        descriptionDue: true,
    });
    assert.deepEqual(await getArtistDescription(artistId), found);
    forgetLinks();
    services.requests.length = 0;
    assert.deepEqual(await getArtistDescription(artistId), found);
    assert.deepEqual(services.requests, []);
    assert.deepEqual(await known(), {
        description: found,
        descriptionDue: false,
    });
});

for (const [reason, change] of [
    [
        'a Wikidata item that names another Artist',
        (services) => {
            services.itemArtist = '00000000-0000-4000-8000-000000000043';
        },
    ],
    [
        'no Wikidata item',
        (services) => {
            services.instead['www.wikidata.org'] = () =>
                Response.json({ error: { code: 'no-such-entity' } });
        },
    ],
    [
        'no link to Wikidata',
        (services) => {
            services.instead['musicbrainz.org'] = () =>
                Response.json({
                    id: artistId,
                    name: 'An Artist',
                    relations: [],
                });
        },
    ],
    [
        'no English article',
        (services) => {
            services.article = null;
        },
    ],
    [
        'an article that is gone',
        (services) => {
            services.page = { title: 'An Artist (band)', missing: true };
        },
    ],
    [
        'an article that redirects to another subject',
        (services) => {
            services.page = { ...services.page, extract: '', redirect: true };
        },
    ],
    [
        'an introduction as long as a whole article',
        (services) => {
            services.page = {
                ...services.page,
                extract: 'A sentence. '.repeat(2000),
            };
        },
    ],
] as [string, (services: Awaited<ReturnType<typeof withServices>>) => void][])
    test(`${reason}: that there is no description is stored`, async (t) => {
        const services = await withServices(t);
        services.article = 'An Artist (band)';
        change(services);
        assert.equal(await getArtistDescription(artistId), null);
        services.requests.length = 0;
        assert.equal(await getArtistDescription(artistId), null);
        assert.deepEqual(services.requests, []);
        assert.deepEqual(await known(), {
            description: null,
            descriptionDue: false,
        });
    });

test('a description is fetched again when the discography is updated or refreshed', async (t) => {
    const services = await withServices(t);
    assert.equal(await getArtistDescription(artistId), null);
    services.article = 'An Artist (band)';
    assert.deepEqual(await known(true), {
        description: null,
        descriptionDue: true,
    });
    assert.deepEqual(await getArtistDescription(artistId), found);
    services.page = { ...services.page, extract: 'Another text.' };
    assert.deepEqual(await known(true), {
        description: found,
        descriptionDue: true,
    });
    assert.equal((await getArtistDescription(artistId))?.text, 'Another text.');
    services.article = null;
    await known(true);
    assert.equal(await getArtistDescription(artistId), null);
    assert.deepEqual(await known(), {
        description: null,
        descriptionDue: false,
    });
});

for (const [host, failure, answer] of [
    ['musicbrainz.org', 'an error', () => new Response('{}', { status: 400 })],
    ['www.wikidata.org', 'an error', () => new Response(null, { status: 503 })],
    ['www.wikidata.org', 'another shape', () => Response.json({})],
    [
        'www.wikidata.org',
        'an item without its articles',
        () =>
            Response.json({
                entities: {
                    Q42: {
                        id: 'Q42',
                        claims: { P434: [statement(artistId)] },
                    },
                },
            }),
    ],
    [
        'musicbrainz.org',
        'a link whose address cannot be read',
        withLinks(relation('wikidata', 'no address')),
    ],
    [
        'musicbrainz.org',
        'a link without an address',
        withLinks({ type: 'wikidata', 'target-type': 'url' }),
    ],
    [
        'musicbrainz.org',
        'a link whose kind cannot be read',
        withLinks(relation(5, 'https://www.wikidata.org/wiki/Q42')),
    ],
    ['musicbrainz.org', 'a link that is no object', withLinks('wikidata')],
    [
        'www.wikidata.org',
        'a MusicBrainz ID that cannot be read',
        withClaims({ P434: [unreadable] }),
    ],
    [
        'www.wikidata.org',
        'an answer that is too large',
        tooLarge(artistItem({})),
    ],
    ['en.wikipedia.org', 'an error', () => new Response(null, { status: 503 })],
    [
        'en.wikipedia.org',
        'an answer that is too large',
        tooLarge({
            query: { pages: [{ title: 'An Artist (band)', missing: true }] },
        }),
    ],
    ['en.wikipedia.org', 'a page that is not JSON', broken],
    ['en.wikipedia.org', 'another shape', () => Response.json({})],
    [
        'en.wikipedia.org',
        'a link to another site',
        () =>
            Response.json({
                query: {
                    pages: [
                        {
                            title: 'An Artist (band)',
                            extract: text,
                            canonicalurl: 'https://example.org/wiki/Artist',
                        },
                    ],
                },
            }),
    ],
] as const)
    test(`a failure of ${host} (${failure}) keeps the description, and the next visit tries again`, async (t) => {
        const services = await withServices(t);
        services.article = 'An Artist (band)';
        // Nothing is stored yet.
        services.instead[host] = answer;
        await assert.rejects(getArtistDescription(artistId));
        services.instead = {};
        assert.deepEqual(await known(), {
            description: undefined,
            descriptionDue: true,
        });
        assert.deepEqual(await getArtistDescription(artistId), found);

        await known(true);
        forgetLinks();
        services.instead[host] = answer;
        await assert.rejects(getArtistDescription(artistId));
        services.instead = {};
        services.page = { ...services.page, extract: 'Another text.' };
        // The details come from MusicBrainz, as no discography is stored here.
        assert.deepEqual(await known(), {
            description: found,
            descriptionDue: true,
        });
        assert.equal(
            (await getArtistDescription(artistId))?.text,
            'Another text.',
        );
    });

test('the image and the description need no request to MusicBrainz of their own', async (t) => {
    const services = await withServices(t);
    services.article = 'An Artist (band)';
    services.image = 'Portrait.png';
    for (const refresh of [false, true]) {
        services.requests.length = 0;
        await openArtist(artistId, refresh);
        assert.ok(await getArtistImage(artistId));
        assert.ok(await getArtistDescription(artistId));
        assert.deepEqual(
            services.requests.filter((host) => host === 'musicbrainz.org'),
            ['musicbrainz.org'],
        );
        assert.ok(services.requests.includes('en.wikipedia.org'));
    }
});

test('lookups at the same time ask for the links of an Artist once', async (t) => {
    const services = await withServices(t);
    const [found, others] = await Promise.all([
        artistLinks(artistId),
        artistLinks(artistId),
    ]);
    assert.deepEqual(found, {
        links: [
            { type: 'wikidata', resource: 'https://www.wikidata.org/wiki/Q42' },
        ],
        incomplete: false,
    });
    assert.deepEqual(others, found);
    assert.deepEqual(services.requests, ['musicbrainz.org']);
});

test('lookups of a description at the same time ask each service once', async (t) => {
    const services = await withServices(t);
    services.article = 'An Artist (band)';
    const stopped = new AbortController();
    const visit = (signal: AbortSignal) =>
        getDescriptionRoute(new Request('http://localhost/', { signal }), {
            params: Promise.resolve({ id: artistId }),
        });
    const visits = [
        visit(stopped.signal),
        visit(new AbortController().signal),
    ] as const;
    // The first visitor leaves, which takes nothing from the other.
    stopped.abort();
    const [, other] = await Promise.all(visits);
    assert.deepEqual(await other.json(), { description: found });
    assert.deepEqual(services.requests, [
        'musicbrainz.org',
        'www.wikidata.org',
        'en.wikipedia.org',
    ]);
    // A later one is a lookup of its own.
    await known(true);
    services.requests.length = 0;
    await getArtistDescription(artistId);
    assert.ok(services.requests.includes('en.wikipedia.org'));
});

test('lookups at the same time that fail leave the next one free to try', async (t) => {
    const services = await withServices(t);
    services.article = 'An Artist (band)';
    services.instead['en.wikipedia.org'] = broken;
    for (const { status } of await Promise.allSettled([
        getArtistDescription(artistId),
        getArtistDescription(artistId),
    ]))
        assert.equal(status, 'rejected');
    services.instead = {};
    assert.deepEqual(await getArtistDescription(artistId), found);
});

test('unreadable links do not stop the Artist from being shown', async (t) => {
    const services = await withServices(t);
    services.instead['musicbrainz.org'] = () =>
        Response.json({ id: artistId, name: 'An Artist', relations: 'none' });
    assert.equal((await openArtist(artistId)).name, 'An Artist');
    await assert.rejects(getArtistDescription(artistId));
});

test('a configured Wikipedia is asked instead of the public one', async (t) => {
    const services = await withServices(t);
    services.article = 'An Artist (band)';
    process.env.DISCFOLIO_WIKIPEDIA_URL = 'http://127.0.0.1:9/wikipedia';
    t.after(() => delete process.env.DISCFOLIO_WIKIPEDIA_URL);
    services.instead['127.0.0.1'] = () =>
        Response.json({ query: { pages: [services.page] } });
    assert.deepEqual(await getArtistDescription(artistId), found);
    assert.equal(services.requests.at(-1), '127.0.0.1');
});

test('the description route answers the description, and says when it is unavailable', async (t) => {
    const services = await withServices(t);
    services.article = 'An Artist (band)';
    const get = (id: string) =>
        getDescriptionRoute(new Request('http://localhost/'), {
            params: Promise.resolve({ id }),
        });
    assert.equal((await get('not-an-id')).status, 400);
    services.instead['en.wikipedia.org'] = broken;
    assert.equal((await get(artistId)).status, 503);
    services.instead = {};
    const response = await get(artistId.toUpperCase());
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.deepEqual(await response.json(), { description: found });
});
