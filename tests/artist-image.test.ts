import './support/no-request-spacing.ts';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mock, test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { loadVerifiedArtistImage } from '@/catalog/artist-image';
import { createDatabaseConfig } from '@/db/config';
import { CachedArtistImageEntity } from '@/db/entities';
import { getArtistImage } from '@/library/artist-image';
import { openArtist } from '@/library/discography-store';

const artistId = '00000000-0000-4000-8000-000000000001';
const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l3sAAAAASUVORK5CYII=',
    'base64',
);

function providerResponses(
    author: string | null,
    licenseUrl: string | null = 'https://creativecommons.org/licenses/by/4.0/',
    extraMetadata: Record<string, { value: unknown }> = {},
    license = 'CC BY 4.0',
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
                                        ...(author !== null && {
                                            Artist: { value: author },
                                        }),
                                        LicenseShortName: { value: license },
                                        ...(licenseUrl !== null && {
                                            LicenseUrl: { value: licenseUrl },
                                        }),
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

/** Loads the image that Commons describes with these values. */
async function loadLicensed(
    license: string,
    licenseUrl: string | null,
    author: string | null = 'Photographer',
) {
    mock.method(
        globalThis,
        'fetch',
        providerResponses(author, licenseUrl, {}, license),
    );
    try {
        return await loadVerifiedArtistImage(artistId);
    } finally {
        mock.restoreAll();
    }
}

const cc0 = 'https://creativecommons.org/publicdomain/zero/1.0/';
const publicDomainMark = 'https://creativecommons.org/publicdomain/mark/1.0/';

test('a CC0 image is accepted with its author and licence link', async () => {
    // Commons itself gives the first form.
    for (const link of [
        'http://creativecommons.org/publicdomain/zero/1.0/deed.en',
        cc0,
        cc0.slice(0, -1),
    ])
        assert.deepEqual(await loadLicensed('CC0', link), {
            contentType: 'image/png',
            data: pixel.toString('base64'),
            credit: 'Photographer',
            license: 'CC0',
            licenseUrl: cc0,
            sourceUrl: 'https://commons.wikimedia.org/wiki/File:Portrait.png',
        });
    assert.equal((await loadLicensed('CC0', cc0, null))?.credit, null);
});

test('a public-domain image is accepted with or without a licence link', async () => {
    const linked = await loadLicensed('Public domain', publicDomainMark);
    assert.equal(linked?.license, 'Public domain');
    assert.equal(linked?.licenseUrl, publicDomainMark);
    const unlinked = await loadLicensed('Public domain', null);
    assert.equal(unlinked?.license, 'Public domain');
    assert.equal(unlinked?.licenseUrl, null);
    assert.equal(unlinked?.credit, 'Photographer');
});

/** Loads a `PDM-owner` image with this licence link. */
function loadMarked(licenseUrl: string | null, license = 'PDM-owner') {
    return loadLicensed(license, licenseUrl, 'PMO Barbados<br>Note');
}

test('a PDM-owner image is a public-domain image that links the Public Domain Mark', async () => {
    // Commons sends no licence link for it, so the app supplies the Mark's.
    const image = await loadMarked(null);
    assert.equal(image?.license, 'Public domain');
    assert.equal(image.licenseUrl, publicDomainMark);
    assert.equal(image.credit, 'PMO Barbados');
    assert.equal(
        (await loadMarked(publicDomainMark))?.licenseUrl,
        publicDomainMark,
    );
});

test('a PDM-owner image with another licence link is refused', async () => {
    for (const licenseUrl of [
        cc0,
        'https://creativecommons.org/licenses/by-nc/4.0/',
        'https://example.org/publicdomain/mark/1.0/',
        `https://example.org/?${publicDomainMark}`,
    ])
        assert.equal(await loadMarked(licenseUrl), null, licenseUrl);
});

test('other licence names that start with PDM are refused', async () => {
    for (const license of ['PDM', 'PDM-author', 'PDMark-owner', 'PDM-owner 2'])
        for (const licenseUrl of [null, publicDomainMark])
            assert.equal(
                await loadMarked(licenseUrl, license),
                null,
                `${license} with ${licenseUrl}`,
            );
});

test('an unknown author of a public-domain image is not credited', async () => {
    for (const author of [
        null,
        'Unknown author<span style="display: none;">Unknown author</span>',
        'Unknown',
        'Unknown photographer',
        'unknown artist',
        '<span>Anonymous</span>',
    ]) {
        const image = await loadLicensed('Public domain', null, author);
        assert.equal(image?.license, 'Public domain');
        assert.equal(image?.credit, null);
    }
});

test('text that Commons hides is left out of the credit', async () => {
    const image = await loadLicensed(
        'CC BY 4.0',
        'https://creativecommons.org/licenses/by/4.0/',
        'Unknown author<span style="display: none;">Unknown author</span>',
    );
    assert.equal(image?.credit, 'Unknown author');
});

test('images under other licences or with mismatched links are refused', async () => {
    for (const [license, link] of [
        ['CC BY-NC 4.0', 'https://creativecommons.org/licenses/by-nc/4.0/'],
        ['CC BY-NC 4.0', cc0],
        ['CC BY-NC 4.0', null],
        ['CC BY 4.0', cc0],
        ['CC BY 4.0', null],
        ['CC0', null],
        ['CC0', publicDomainMark],
        ['CC0', 'https://creativecommons.org/licenses/by/4.0/'],
        ['Public domain', 'https://creativecommons.org/licenses/by-nc/4.0/'],
        ['Public domain', 'https://example.org/publicdomain/mark/1.0/'],
    ] as const)
        assert.equal(
            await loadLicensed(license, link),
            null,
            `${license} with ${link}`,
        );
});

// The credits of two files as Commons sends them.
const elvisCredit =
    '<a href="https://en.wikipedia.org/wiki/Metro-Goldwyn-Mayer" class="extiw" title="w:Metro-Goldwyn-Mayer">Metro-Goldwyn-Mayer, Inc.</a><br> Reproduction Number: LC-USZ6-2067<br> Location: NYWTS -- BIOG';
const fabsCredit =
    '<p>United Press International (UPI Telephoto)<br>\n</p>\nCropping and retouching: User:Indopug and User:Misterweiss';

test('a CC0 or public-domain credit is only its first line', async () => {
    for (const [license, link] of [
        ['CC0', cc0],
        ['Public domain', null],
    ] as const)
        for (const [author, credit] of [
            [elvisCredit, 'Metro-Goldwyn-Mayer, Inc.'],
            [fabsCredit, 'United Press International (UPI Telephoto)'],
            ['<div>Jane\nDoe</div><div>Archive note</div>', 'Jane Doe'],
            ['<br>\n<p> </p><p>Jane Doe</p>Archive note', 'Jane Doe'],
            [`Jane Doe<br>${'note '.repeat(300)}`, 'Jane Doe'],
            ['Unknown author<br>Scanned by an archive', null],
        ] as const)
            assert.equal(
                (await loadLicensed(license, link, author))?.credit,
                credit,
                `${license}: ${author.slice(0, 80)}`,
            );
});

test('a CC BY or CC BY-SA credit of several lines stays whole', async () => {
    for (const [license, path] of [
        ['CC BY 4.0', 'by/4.0'],
        ['CC BY-SA 3.0', 'by-sa/3.0'],
    ] as const) {
        const link = `https://creativecommons.org/licenses/${path}/`;
        assert.equal(
            (await loadLicensed(license, link, elvisCredit))?.credit,
            'Metro-Goldwyn-Mayer, Inc. Reproduction Number: LC-USZ6-2067 Location: NYWTS -- BIOG',
        );
        assert.equal(
            (await loadLicensed(license, link, fabsCredit))?.credit,
            'United Press International (UPI Telephoto) Cropping and retouching: User:Indopug and User:Misterweiss',
        );
    }
});

test('a CC BY image without an author is refused', async () => {
    assert.equal(
        await loadLicensed(
            'CC BY 4.0',
            'https://creativecommons.org/licenses/by/4.0/',
            null,
        ),
        null,
    );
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

test('a failing Commons is an error, while a file it does not have is a missing image', async () => {
    const provider = providerResponses('Photographer');
    for (const host of ['commons.wikimedia.org', 'upload.wikimedia.org']) {
        for (const status of [429, 503, 404]) {
            mock.method(
                globalThis,
                'fetch',
                async (input: string | URL | Request) =>
                    new URL(String(input)).hostname === host
                        ? new Response(null, { status })
                        : provider(input),
            );
            try {
                if (status === 404)
                    assert.equal(await loadVerifiedArtistImage(artistId), null);
                else
                    await assert.rejects(
                        loadVerifiedArtistImage(artistId),
                        /Artist image could not be loaded/u,
                    );
            } finally {
                mock.restoreAll();
            }
        }
    }
});

test('a failing Wikidata is an error unless another source has the image', async () => {
    const provider = providerResponses('Photographer');
    for (const withImage of [false, true]) {
        mock.method(
            globalThis,
            'fetch',
            async (input: string | URL | Request) => {
                const { hostname } = new URL(String(input));
                if (hostname === 'www.wikidata.org')
                    return new Response(null, { status: 503 });
                if (hostname !== 'musicbrainz.org') return provider(input);
                const relation = (type: string, resource: string) => ({
                    type,
                    'target-type': 'url',
                    url: { resource },
                });
                return Response.json({
                    id: artistId,
                    relations: [
                        relation(
                            'wikidata',
                            'https://www.wikidata.org/wiki/Q42',
                        ),
                        ...(withImage
                            ? [
                                  relation(
                                      'image',
                                      'https://commons.wikimedia.org/wiki/File:Portrait.png',
                                  ),
                              ]
                            : []),
                    ],
                });
            },
        );
        try {
            if (withImage)
                assert.equal(
                    (await loadVerifiedArtistImage(artistId))?.credit,
                    'Photographer',
                );
            else
                await assert.rejects(
                    loadVerifiedArtistImage(artistId),
                    /Artist image could not be loaded/u,
                );
        } finally {
            mock.restoreAll();
        }
    }
});

/**
 * Loads the image of an Artist whose first source, Wikidata or a file at
 * Commons, is answered by `answer`, with a working second source or without.
 */
async function loadWithFirstSource(
    first: 'wikidata' | 'commons' | 'file',
    answer: () => Response,
    withSecond: boolean,
) {
    const provider = providerResponses('Photographer');
    const relation = (type: string, resource: string) => ({
        type,
        'target-type': 'url',
        url: { resource },
    });
    mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
        const url = new URL(String(input));
        if (url.hostname === 'musicbrainz.org')
            return Response.json({
                id: artistId,
                relations: [
                    first === 'wikidata'
                        ? relation(
                              'wikidata',
                              'https://www.wikidata.org/wiki/Q42',
                          )
                        : relation(
                              'image',
                              'https://commons.wikimedia.org/wiki/File:First.png',
                          ),
                    ...(withSecond
                        ? [
                              relation(
                                  'image',
                                  'https://commons.wikimedia.org/wiki/File:Portrait.png',
                              ),
                          ]
                        : []),
                ],
            });
        if (url.hostname === 'www.wikidata.org') return answer();
        if (url.pathname === '/first.png') return answer();
        if (url.searchParams.get('titles') !== 'File:First.png')
            return provider(input);
        if (first === 'commons') return answer();
        const body = await (await provider(input)).text();
        return new Response(
            body
                .replace('File:Portrait.png', 'File:First.png')
                .replace('/portrait.png', '/first.png'),
        );
    });
    try {
        return await loadVerifiedArtistImage(artistId);
    } finally {
        mock.restoreAll();
    }
}

const networkError = () => {
    throw new TypeError('fetch failed');
};
/** An answer whose connection breaks while its body is read. */
const brokenBody = () =>
    new Response(
        new ReadableStream({
            start: (controller) => controller.error(new Error('terminated')),
        }),
        { headers: { 'Content-Type': 'image/png' } },
    );
/** A file sent as a PNG, whatever its bytes are. */
const sentAsPng = (body: string | Uint8Array<ArrayBuffer>) => () =>
    new Response(body, { headers: { 'Content-Type': 'image/png' } });
/** A MediaWiki error, which is sent with status 200. */
const mediaWikiError = (code: string) => () =>
    Response.json({ error: { code, info: 'An error.' } });

for (const [first, failure, answer] of [
    ['wikidata', 'a network error', networkError],
    ['wikidata', 'a broken body', brokenBody],
    ['wikidata', 'a body that is not JSON', () => new Response('<html>')],
    ['wikidata', 'a MediaWiki error', mediaWikiError('ratelimited')],
    ['wikidata', 'an answer of another shape', () => Response.json({})],
    ['commons', 'a network error', networkError],
    ['commons', 'a broken body', brokenBody],
    ['commons', 'a body that is not JSON', () => new Response('<html>')],
    ['commons', 'a MediaWiki error', mediaWikiError('ratelimited')],
    ['commons', 'an answer of another shape', () => Response.json({})],
    ['file', 'a network error', networkError],
    ['file', 'a broken body', brokenBody],
    ['file', 'a body that is not an image', sentAsPng('<html>')],
    ['file', 'an empty body', sentAsPng('')],
    ['file', 'a web page', () => new Response('<html>')],
] as const)
    test(`${failure} at the first source (${first}) is an error unless another source has the image`, async () => {
        const image = await loadWithFirstSource(first, answer, true);
        assert.equal(
            image?.sourceUrl,
            'https://commons.wikimedia.org/wiki/File:Portrait.png',
        );
        await assert.rejects(
            loadWithFirstSource(first, answer, false),
            /Artist image could not be loaded/u,
        );
    });

test('an Artist image of another type than its content type says has the type of its bytes', async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    const image = await loadWithFirstSource('file', sentAsPng(jpeg), false);
    assert.equal(image?.contentType, 'image/jpeg');
    assert.equal(image.data, Buffer.from(jpeg).toString('base64'));
});

test('an answer that Wikidata has no such item is a missing image', async () => {
    for (const answer of [
        mediaWikiError('no-such-entity'),
        () => Response.json({ entities: { Q42: { id: 'Q42', missing: '' } } }),
    ])
        assert.equal(
            await loadWithFirstSource('wikidata', answer, false),
            null,
        );
});

/** Creates the app's database in a configuration directory. */
async function createDatabase(directory: string) {
    const orm = await MikroORM.init(createDatabaseConfig(directory));
    try {
        await orm.migrator.up();
    } finally {
        await orm.close();
    }
}

/** Loads an image once and reads it again while the providers fail. */
async function loadThenReadOffline(provider: typeof fetch) {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-artist-image-'));
    const restore = setEnvironment({ DISCFOLIO_CONFIG_DIR: directory });
    try {
        await createDatabase(directory);
        mock.method(globalThis, 'fetch', provider);
        const loaded = await getArtistImage(artistId);
        mock.restoreAll();
        mock.method(globalThis, 'fetch', async () => {
            throw new Error('offline');
        });
        return { loaded, stored: await getArtistImage(artistId) };
    } finally {
        mock.restoreAll();
        restore();
        rmSync(directory, { recursive: true, force: true });
    }
}

test('a permitted image survives provider failure and database reopening', async () => {
    const { loaded, stored } = await loadThenReadOffline(
        providerResponses('Photographer'),
    );
    assert.equal(loaded?.credit, 'Photographer');
    assert.deepEqual(stored, loaded);
});

test('a public-domain image without author or licence link is stored and read', async () => {
    const { loaded, stored } = await loadThenReadOffline(
        providerResponses(null, null, {}, 'Public domain'),
    );
    assert.equal(loaded?.credit, null);
    assert.equal(loaded?.licenseUrl, null);
    assert.deepEqual(stored, loaded);
});

/** Reads an Artist image stored before credits were shortened. */
async function readStoredBefore(
    license: string,
    credit: string,
    run: () => Promise<void>,
) {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-artist-image-'));
    const restore = setEnvironment({ DISCFOLIO_CONFIG_DIR: directory });
    try {
        await createDatabase(directory);
        const orm = await MikroORM.init(createDatabaseConfig(directory));
        try {
            await orm.em.fork().insert(CachedArtistImageEntity, {
                artistId,
                contentType: 'image/png',
                data: pixel.toString('base64'),
                credit,
                license,
                licenseUrl: null,
                sourceUrl:
                    'https://commons.wikimedia.org/wiki/File:Portrait.png',
            });
        } finally {
            await orm.close();
        }
        await run();
    } finally {
        mock.restoreAll();
        restore();
        rmSync(directory, { recursive: true, force: true });
    }
}

const offline = async () => {
    throw new Error('offline');
};

test('a CC0 or public-domain image stored before shows the short credit', async () => {
    for (const license of ['CC0', 'Public domain'])
        // As it was stored: the line break of `<br>` is already lost.
        await readStoredBefore(
            license,
            'Metro-Goldwyn-Mayer, Inc. Reproduction Number: LC-USZ6-2067',
            async () => {
                mock.method(
                    globalThis,
                    'fetch',
                    providerResponses(
                        elvisCredit,
                        license === 'CC0' ? cc0 : null,
                        {},
                        license,
                    ),
                );
                const read = await getArtistImage(artistId);
                assert.equal(read?.credit, 'Metro-Goldwyn-Mayer, Inc.');
                mock.restoreAll();
                mock.method(globalThis, 'fetch', offline);
                assert.deepEqual(await getArtistImage(artistId), read);
            },
        );
});

test('an image stored before is still shown, with its first stored line, while its source fails', async () => {
    await readStoredBefore(
        'Public domain',
        'United Press International (UPI Telephoto)\n\n\nCropping and retouching',
        async () => {
            mock.method(globalThis, 'fetch', offline);
            const read = await getArtistImage(artistId);
            assert.equal(
                read?.credit,
                'United Press International (UPI Telephoto)',
            );
            assert.equal(read.data, pixel.toString('base64'));
        },
    );
});

test('an image stored before whose source has no accepted image any more is asked for once', async () => {
    const provider = providerResponses('Jane Doe', null, {}, 'Public domain');
    const refused = providerResponses('Jane Doe', null, {}, 'Fair use');
    const deleted: typeof provider = async (input) =>
        new URL(String(input)).hostname === 'commons.wikimedia.org'
            ? new Response(null, { status: 404 })
            : provider(input);
    for (const source of [refused, deleted])
        await readStoredBefore(
            'Public domain',
            'Jane Doe\nArchive note',
            async () => {
                mock.method(globalThis, 'fetch', source);
                const read = await getArtistImage(artistId);
                assert.equal(read?.credit, 'Jane Doe');
                assert.equal(read.data, pixel.toString('base64'));
                mock.restoreAll();
                const fetch = mock.method(globalThis, 'fetch', source);
                assert.deepEqual(await getArtistImage(artistId), read);
                assert.equal(fetch.mock.callCount(), 0);
            },
        );
});

test('an image stored before is not replaced by one of another source while its own fails', async () => {
    const other = 'https://commons.wikimedia.org/wiki/File:Other.png';
    const provider = providerResponses(elvisCredit, null, {}, 'Public domain');
    /** The Artist has a second image, and the stored one answers or fails. */
    const sources =
        (storedFails: boolean): typeof provider =>
        async (input) => {
            const url = new URL(String(input));
            if (url.hostname === 'musicbrainz.org') {
                const body = await (await provider(input)).json();
                body.relations.push({
                    type: 'image',
                    'target-type': 'url',
                    url: { resource: other },
                });
                return Response.json(body);
            }
            if (url.searchParams.get('titles') === 'File:Other.png')
                return new Response(
                    (await (await provider(input)).text()).replace(
                        'File:Portrait.png',
                        'File:Other.png',
                    ),
                );
            return storedFails && url.hostname === 'commons.wikimedia.org'
                ? new Response(null, { status: 503 })
                : provider(input);
        };
    await readStoredBefore(
        'Public domain',
        'Metro-Goldwyn-Mayer, Inc. Reproduction Number: LC-USZ6-2067',
        async () => {
            mock.method(globalThis, 'fetch', sources(true));
            const whileFailing = await getArtistImage(artistId);
            assert.equal(
                whileFailing?.sourceUrl,
                'https://commons.wikimedia.org/wiki/File:Portrait.png',
            );
            mock.restoreAll();
            // The source is asked again, as it only failed for a moment.
            mock.method(globalThis, 'fetch', sources(false));
            const after = await getArtistImage(artistId);
            assert.equal(after?.sourceUrl, whileFailing.sourceUrl);
            assert.equal(after.credit, 'Metro-Goldwyn-Mayer, Inc.');
        },
    );
});

test('a stored CC BY credit is read whole without asking its source', async () => {
    for (const license of ['CC BY 4.0', 'CC BY-SA 3.0'])
        await readStoredBefore(license, 'Jane Doe\nArchive', async () => {
            const fetch = mock.method(globalThis, 'fetch', offline);
            const read = await getArtistImage(artistId);
            assert.equal(read?.credit, 'Jane Doe\nArchive');
            assert.equal(fetch.mock.callCount(), 0);
        });
});

test('a stored Artist image with broken bytes is replaced by a good download', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-artist-image-'));
    const restore = setEnvironment({ DISCFOLIO_CONFIG_DIR: directory });
    try {
        await createDatabase(directory);
        const orm = await MikroORM.init(createDatabaseConfig(directory));
        try {
            await orm.em.fork().insert(CachedArtistImageEntity, {
                artistId,
                contentType: 'image/png',
                data: Buffer.from('broken').toString('base64'),
                credit: 'Photographer',
                license: 'CC BY 4.0',
                licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
                sourceUrl:
                    'https://commons.wikimedia.org/wiki/File:Portrait.png',
            });
        } finally {
            await orm.close();
        }
        mock.method(globalThis, 'fetch', offline);
        await assert.rejects(getArtistImage(artistId));
        mock.restoreAll();
        mock.method(globalThis, 'fetch', providerResponses('Photographer'));
        const loaded = await getArtistImage(artistId);
        assert.equal(loaded?.data, pixel.toString('base64'));
        mock.restoreAll();
        mock.method(globalThis, 'fetch', offline);
        assert.deepEqual(await getArtistImage(artistId), loaded);
    } finally {
        mock.restoreAll();
        restore();
        rmSync(directory, { recursive: true, force: true });
    }
});

/** Sets environment variables for one test and returns what restores them. */
function setEnvironment(values: Record<string, string>) {
    const previous = Object.keys(values).map(
        (name) => [name, process.env[name]] as const,
    );
    Object.assign(process.env, values);
    return () => {
        for (const [name, value] of previous) {
            if (value === undefined) delete process.env[name];
            else process.env[name] = value;
        }
    };
}

test('configured Wikidata and Commons services are asked instead of the public ones', async () => {
    const restore = setEnvironment({
        DISCFOLIO_WIKIDATA_URL: 'http://127.0.0.1:9/wikidata',
        DISCFOLIO_COMMONS_URL: 'http://127.0.0.1:9/commons/',
    });
    let imageUrl = 'http://127.0.0.1:9/files/portrait.png';
    const asked: string[] = [];
    mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
        const url = new URL(String(input));
        asked.push(url.origin + url.pathname);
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
        const statement = (value: string) => ({
            rank: 'normal',
            mainsnak: {
                snaktype: 'value',
                datavalue: { type: 'string', value },
            },
        });
        if (url.pathname === '/wikidata/w/api.php')
            return Response.json({
                entities: {
                    Q42: {
                        id: 'Q42',
                        claims: {
                            P434: [statement(artistId)],
                            P18: [statement('Portrait.png')],
                        },
                    },
                },
            });
        if (url.pathname === '/commons/w/api.php')
            return Response.json({
                query: {
                    pages: [
                        {
                            title: 'File:Portrait.png',
                            imageinfo: [
                                {
                                    url: imageUrl,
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
    try {
        const image = await loadVerifiedArtistImage(artistId);
        assert.equal(image?.data, pixel.toString('base64'));
        assert.equal(
            image?.sourceUrl,
            'https://commons.wikimedia.org/wiki/File:Portrait.png',
        );
        assert.deepEqual(asked.slice(1), [
            'http://127.0.0.1:9/wikidata/w/api.php',
            'http://127.0.0.1:9/commons/w/api.php',
            'http://127.0.0.1:9/files/portrait.png',
        ]);
        // Only the configured service itself may name its image files.
        for (const refused of [
            'http://127.0.0.1:10/files/portrait.png',
            'http://upload.wikimedia.org/portrait.png',
            'http://user@127.0.0.1:9/files/portrait.png',
        ]) {
            imageUrl = refused;
            assert.equal(await loadVerifiedArtistImage(artistId), null);
        }
    } finally {
        mock.restoreAll();
        restore();
    }
});

test('an image file outside Wikimedia is refused when no Commons service is configured', async () => {
    const provider = providerResponses('Photographer');
    mock.method(globalThis, 'fetch', async (input: string | URL | Request) => {
        const response = await provider(input);
        if (new URL(String(input)).hostname !== 'commons.wikimedia.org')
            return response;
        const body = await response.text();
        return new Response(
            body.replace(
                'https://upload.wikimedia.org/',
                'http://127.0.0.1:9/',
            ),
        );
    });
    try {
        assert.equal(await loadVerifiedArtistImage(artistId), null);
    } finally {
        mock.restoreAll();
    }
});

test('demo mode loads its downloaded Artist image through the mock services', async () => {
    const { artistSourceResponse, artistRelations, downloadDemoArtwork } =
        (await import(
            new URL('../scripts/demo-artwork.mjs', import.meta.url).href
        )) as typeof import('../scripts/demo-artwork.mjs');
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-demo-image-'));
    const artwork = join(directory, 'artwork');
    await createDatabase(directory);
    const portrait = {
        contentType: 'image/png',
        data: pixel.toString('base64'),
        credit: 'A & B <studio>',
        license: 'CC BY 2.0',
        licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
        sourceUrl:
            'https://commons.wikimedia.org/wiki/File:Portr%C3%A4t%201.png',
    };
    const otherId = '00000001-0000-4000-8000-000000000002';
    const server = createServer((request, response) => {
        const url = new URL(
            request.url ?? '/',
            `http://${request.headers.host}`,
        );
        const id = /^\/ws\/2\/artist\/(.+)$/u.exec(url.pathname)?.[1];
        const served = id
            ? {
                  status: 200,
                  contentType: 'application/json',
                  body: JSON.stringify({
                      id,
                      name: 'An Artist',
                      relations: artistRelations(artwork, id),
                  }),
              }
            : (artistSourceResponse(artwork, url) ?? { status: 404 });
        response.writeHead(served.status, {
            ...(served.contentType && { 'Content-Type': served.contentType }),
        });
        response.end(served.body);
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const base = `http://127.0.0.1:${address.port}`;
    const restore = setEnvironment({
        DISCFOLIO_CONFIG_DIR: directory,
        DISCFOLIO_DEMO_MODE: '1',
        DISCFOLIO_MUSICBRAINZ_URL: `${base}/ws/2/`,
        DISCFOLIO_WIKIDATA_URL: `${base}/wikidata/`,
        DISCFOLIO_COMMONS_URL: `${base}/commons/`,
        DISCFOLIO_ARTWORK_URL: `${base}/artwork/`,
    });
    try {
        assert.equal(await getArtistImage(artistId), null);
        await downloadDemoArtwork({
            dir: artwork,
            items: [{ kind: 'artist', id: artistId }],
            fetcher: async () => {
                throw new Error('offline');
            },
            loadArtistImage: async () => portrait,
        });
        // A missing image is looked for again with the discography.
        await openArtist(artistId, true);
        assert.deepEqual(await getArtistImage(artistId), portrait);
        assert.equal(await getArtistImage(otherId), null);
    } finally {
        restore();
        server.closeAllConnections();
        server.close();
        rmSync(directory, { recursive: true, force: true });
    }
});
