import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { mock, test } from 'node:test';
import { loadVerifiedArtistImage } from '@/catalog/artist-image';
import { getArtistImage } from '@/library/artist-image';

const artistId = '00000000-0000-4000-8000-000000000001';
const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l3sAAAAASUVORK5CYII=',
    'base64',
);

function providerResponses(
    author: string,
    licenseUrl = 'https://creativecommons.org/licenses/by/4.0/',
    extraMetadata: Record<string, { value: unknown }> = {},
) {
    return async (input: string | URL | Request) => {
        const url = new URL(String(input));
        if (url.hostname === 'musicbrainz.org')
            return Response.json({
                id: artistId,
                relations: [
                    {
                        type: 'image',
                        'target-type': 'url',
                        url: {
                            resource:
                                'https://commons.wikimedia.org/wiki/File:Portrait.png',
                        },
                    },
                ],
            });
        if (url.hostname === 'commons.wikimedia.org')
            return Response.json({
                query: {
                    pages: [
                        {
                            title: 'File:Portrait.png',
                            imageinfo: [
                                {
                                    url: 'https://upload.wikimedia.org/portrait.png',
                                    mime: 'image/png',
                                    extmetadata: {
                                        ...extraMetadata,
                                        Artist: { value: author },
                                        LicenseShortName: {
                                            value: 'CC BY 4.0',
                                        },
                                        LicenseUrl: { value: licenseUrl },
                                    },
                                },
                            ],
                        },
                    ],
                },
            });
        assert.equal(url.href, 'https://upload.wikimedia.org/portrait.png');
        return new Response(pixel, {
            headers: { 'Content-Type': 'image/png' },
        });
    };
}

test('a verified artist image includes its required attribution', async () => {
    mock.method(globalThis, 'fetch', providerResponses('Photographer'));
    try {
        const image = await loadVerifiedArtistImage(artistId);
        assert.deepEqual(image, {
            contentType: 'image/png',
            data: pixel.toString('base64'),
            credit: 'Photographer',
            license: 'CC BY 4.0',
            licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
            sourceUrl: 'https://commons.wikimedia.org/wiki/File:Portrait.png',
        });
    } finally {
        mock.restoreAll();
    }
});

test('a licence link without its trailing slash still verifies the image', async () => {
    mock.method(
        globalThis,
        'fetch',
        providerResponses(
            'Photographer',
            'https://creativecommons.org/licenses/by/4.0',
        ),
    );
    try {
        const image = await loadVerifiedArtistImage(artistId);
        assert.equal(
            image?.licenseUrl,
            'https://creativecommons.org/licenses/by/4.0/',
        );
    } finally {
        mock.restoreAll();
    }
});

test('Commons metadata with non-text values still verifies the image', async () => {
    mock.method(
        globalThis,
        'fetch',
        providerResponses(
            'Photographer',
            'https://creativecommons.org/licenses/by/4.0/',
            { CommonsMetadataExtension: { value: 1.2 } },
        ),
    );
    try {
        const image = await loadVerifiedArtistImage(artistId);
        assert.equal(image?.credit, 'Photographer');
    } finally {
        mock.restoreAll();
    }
});

test('image credits retain readable author names from Commons markup', async () => {
    mock.method(
        globalThis,
        'fetch',
        providerResponses('<a href="/wiki/User:Example">A &amp; B</a>'),
    );
    try {
        const image = await loadVerifiedArtistImage(artistId);
        assert.equal(image?.credit, 'A & B');
    } finally {
        mock.restoreAll();
    }
});

test('a Wikidata identity linked to the artist can identify its Commons image', async () => {
    const commons = providerResponses('Photographer');
    mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
        const url = new URL(String(input));
        if (url.hostname === 'musicbrainz.org')
            return Response.json({
                id: artistId,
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
                            P434: [
                                {
                                    rank: 'normal',
                                    mainsnak: {
                                        snaktype: 'value',
                                        datavalue: {
                                            type: 'string',
                                            value: artistId,
                                        },
                                    },
                                },
                            ],
                            P18: [
                                {
                                    rank: 'normal',
                                    mainsnak: { snaktype: 'novalue' },
                                },
                                {
                                    rank: 'normal',
                                    mainsnak: {
                                        snaktype: 'value',
                                        datavalue: {
                                            type: 'string',
                                            value: 'Portrait.png',
                                        },
                                    },
                                },
                            ],
                        },
                    },
                },
            });
        return commons(input);
    });
    try {
        const image = await loadVerifiedArtistImage(artistId);
        assert.equal(image?.credit, 'Photographer');
    } finally {
        mock.restoreAll();
    }
});

test('a permitted image survives provider failure and database reopening', async () => {
    const directory = join(process.cwd(), 'tests');
    const path = join(directory, 'discfolio.sqlite');
    assert.equal(existsSync(path), false, 'test database path must be unused');
    const previous = process.env.DISCFOLIO_CONFIG_DIR;
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    const database = new DatabaseSync(path);
    database.exec(
        'create table cached_artist_images (artist_id text primary key, content_type text not null, data text not null, credit text not null, license text not null, license_url text not null, source_url text not null)',
    );
    database.close();
    try {
        mock.method(globalThis, 'fetch', providerResponses('Photographer'));
        const first = await getArtistImage(artistId);
        assert.equal(first?.credit, 'Photographer');
        mock.restoreAll();
        mock.method(globalThis, 'fetch', async () => {
            throw new Error('offline');
        });
        assert.deepEqual(await getArtistImage(artistId), first);
    } finally {
        mock.restoreAll();
        if (previous === undefined) delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previous;
        for (const suffix of ['', '-wal', '-shm'])
            rmSync(path + suffix, { force: true });
    }
});

test('the demo serves its downloaded Artist image in the form the Artist page accepts', async () => {
    const { downloadDemoArtwork, artworkResponse } = (await import(
        new URL('../scripts/demo-artwork.mjs', import.meta.url).href
    )) as typeof import('../scripts/demo-artwork.mjs');
    const { verifiedArtistImageSchema } =
        await import('@/catalog/artist-image-schema');
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-demo-image-'));
    const artwork = join(directory, 'artwork');
    const database = new DatabaseSync(join(directory, 'discfolio.sqlite'));
    database.exec(
        'create table cached_artist_images (artist_id text primary key, content_type text not null, data text not null, credit text not null, license text not null, license_url text not null, source_url text not null)',
    );
    database.close();
    const portrait = {
        contentType: 'image/png',
        data: pixel.toString('base64'),
        credit: 'Photographer',
        license: 'CC BY 2.0',
        licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Portrait.png',
    };
    const previous = {
        config: process.env.DISCFOLIO_CONFIG_DIR,
        demo: process.env.DISCFOLIO_DEMO_MODE,
        artwork: process.env.DISCFOLIO_ARTWORK_URL,
    };
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    process.env.DISCFOLIO_DEMO_MODE = '1';
    process.env.DISCFOLIO_ARTWORK_URL = 'http://127.0.0.1:9/artwork/';
    try {
        await downloadDemoArtwork({
            dir: artwork,
            items: [{ kind: 'artist', id: artistId }],
            fetcher: async () => {
                throw new Error('offline');
            },
            loadArtistImage: async () => portrait,
        });
        mock.method(globalThis, 'fetch', async (input: string | URL) => {
            const url = new URL(String(input));
            const served = artworkResponse(
                artwork,
                url.pathname.slice('/artwork/'.length),
            );
            return new Response(
                served.body ? new Uint8Array(served.body) : null,
                {
                    status: served.status,
                    headers: served.contentType
                        ? { 'content-type': served.contentType }
                        : {},
                },
            );
        });
        const image = await getArtistImage(artistId);
        assert.deepEqual(image, portrait);
        assert.equal(verifiedArtistImageSchema.safeParse(image).success, true);
    } finally {
        mock.restoreAll();
        for (const [name, value] of [
            ['DISCFOLIO_CONFIG_DIR', previous.config],
            ['DISCFOLIO_DEMO_MODE', previous.demo],
            ['DISCFOLIO_ARTWORK_URL', previous.artwork],
        ] as const) {
            if (value === undefined) delete process.env[name];
            else process.env[name] = value;
        }
        rmSync(directory, { recursive: true, force: true });
    }
});
