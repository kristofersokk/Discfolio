import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { mock, test } from 'node:test';
import { loadVerifiedArtistImage } from '../src/catalog/artist-image.ts';
import { getArtistImage } from '../src/library/artist-image.ts';

const artistId = '00000000-0000-4000-8000-000000000001';
const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l3sAAAAASUVORK5CYII=',
    'base64',
);

function providerResponses(author: string) {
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
                                        Artist: { value: author },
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
