import './support/no-request-spacing.ts';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '@/db/config';
import { getArtistImage } from '@/library/artist-image';
import { openArtist } from '@/library/discography-store';

const artistId = '00000000-0000-4000-8000-000000000042';
const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l3sAAAAASUVORK5CYII=',
    'base64',
);
const statement = (value: string) => ({
    rank: 'normal',
    mainsnak: { snaktype: 'value', datavalue: { type: 'string', value } },
});

/**
 * Answers MusicBrainz, Wikidata and Commons for one Artist, with a fresh
 * database. Change the returned `services` to change the answers.
 */
async function withServices(t: TestContext) {
    t.mock.method(console, 'warn', () => undefined);
    t.mock.method(console, 'error', () => undefined);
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
        /** Answers that replace those of a host. */
        instead: {} as Record<string, () => Response>,
        requests: [] as string[],
    };
    t.mock.method(globalThis, 'fetch', async (input: string | URL) => {
        const url = new URL(String(input));
        services.requests.push(url.hostname);
        const instead = services.instead[url.hostname];
        if (instead) return instead();
        if (url.hostname === 'musicbrainz.org')
            return Response.json({
                id: artistId,
                name: 'An Artist',
                relations: [
                    {
                        type: 'wikidata',
                        'target-type': 'url',
                        url: { resource: 'https://www.wikidata.org/wiki/Q42' },
                    },
                ],
            });
        if (url.hostname === 'www.wikidata.org')
            return Response.json({
                entities: {
                    Q42: {
                        id: 'Q42',
                        claims: {
                            P434: [statement(artistId)],
                            ...(services.image && {
                                P18: [statement(services.image)],
                            }),
                        },
                    },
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
    ['commons.wikimedia.org', 'a page that is not JSON', broken],
    ['commons.wikimedia.org', 'another shape', () => Response.json({})],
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
