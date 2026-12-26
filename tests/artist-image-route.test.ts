import './support/no-request-spacing.ts';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '@/db/config';
import { CachedArtistImageEntity } from '@/db/entities';
import { Migration001CreateSchema } from '@migrations/001-create-schema';

const artistId = '00000000-0000-4000-8000-0000000000a1';
const otherId = '00000000-0000-4000-8000-0000000000a2';
const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l3sAAAAASUVORK5CYII=',
    'base64',
);
const image = {
    contentType: 'image/png',
    data: pixel.toString('base64'),
    credit: 'Photographer Ünï',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Portrait.png',
};
// The revision is a hash of the image bytes.
const revision = createHash('sha256').update(pixel).digest('hex');
const context = (id: string) => ({ params: Promise.resolve({ id }) });

async function withDatabase(
    migrate: boolean,
    run: (
        GET: typeof import('@/app/api/artists/[id]/image/route').GET,
    ) => Promise<void>,
    stored: Omit<typeof image, 'credit' | 'licenseUrl'> & {
        credit: string | null;
        licenseUrl: string | null;
    } = image,
    catalogStatus = 404,
) {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-artist-image-'));
    const saved = {
        directory: process.env.DISCFOLIO_CONFIG_DIR,
        catalog: process.env.DISCFOLIO_MUSICBRAINZ_URL,
    };
    const server = createServer((_request, response) =>
        response.writeHead(catalogStatus).end(),
    );
    try {
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        const address = server.address();
        assert.ok(address && typeof address !== 'string');
        process.env.DISCFOLIO_CONFIG_DIR = directory;
        process.env.DISCFOLIO_MUSICBRAINZ_URL = `http://127.0.0.1:${address.port}/`;
        if (migrate) {
            const orm = await MikroORM.init({
                ...createDatabaseConfig(directory),
                migrations: {
                    snapshot: false,
                    migrationsList: [
                        {
                            name: '001-create-schema',
                            class: Migration001CreateSchema,
                        },
                    ],
                },
            });
            try {
                await orm.migrator.up();
                await orm.em
                    .getRepository(CachedArtistImageEntity)
                    .upsert({ artistId, ...stored });
            } finally {
                await orm.close();
            }
        }
        const { GET } = await import('@/app/api/artists/[id]/image/route');
        await run(GET);
    } finally {
        server.close();
        for (const [name, value] of [
            ['DISCFOLIO_CONFIG_DIR', saved.directory],
            ['DISCFOLIO_MUSICBRAINZ_URL', saved.catalog],
        ] as const) {
            if (value === undefined) delete process.env[name];
            else process.env[name] = value;
        }
        rmSync(directory, { recursive: true, force: true });
    }
}

test('the artist image endpoint rejects invalid identities', async () => {
    const response = await (
        await import('@/app/api/artists/[id]/image/route')
    ).GET(new Request('http://localhost/image'), context('not-an-artist-id'));
    assert.equal(response.status, 400);
});

test('an artist portrait redirects to its content-hashed URL without caching the redirect', async () => {
    await withDatabase(true, async (GET) => {
        const response = await GET(
            new Request(`http://localhost/api/artists/${artistId}/image`),
            context(artistId),
        );
        assert.equal(response.status, 307);
        assert.equal(
            response.headers.get('Location'),
            `/api/artists/${artistId}/image?v=${revision}`,
        );
        assert.equal(response.headers.get('Cache-Control'), 'no-store');
    });
});

test('a hashed artist portrait URL is public, immutable and carries its credit', async () => {
    await withDatabase(true, async (GET) => {
        const response = await GET(
            new Request(
                `http://localhost/api/artists/${artistId}/image?v=${revision}`,
            ),
            context(artistId),
        );
        assert.equal(response.status, 200);
        assert.equal(
            response.headers.get('Cache-Control'),
            'public, max-age=604800, immutable',
        );
        assert.equal(response.headers.get('Content-Type'), 'image/png');
        assert.deepEqual(Buffer.from(await response.arrayBuffer()), pixel);
        assert.deepEqual(
            JSON.parse(
                decodeURIComponent(
                    response.headers.get('X-Artist-Image-Credit') ?? '',
                ),
            ),
            {
                credit: image.credit,
                license: image.license,
                licenseUrl: image.licenseUrl,
                sourceUrl: image.sourceUrl,
            },
        );
    });
});

test('a public-domain image is stored and credited without author or licence link', async () => {
    const credit = {
        credit: null,
        license: 'Public domain',
        licenseUrl: null,
        sourceUrl: image.sourceUrl,
    };
    await withDatabase(
        true,
        async (GET) => {
            const response = await GET(
                new Request(
                    `http://localhost/api/artists/${artistId}/image?v=${revision}`,
                ),
                context(artistId),
            );
            assert.equal(response.status, 200);
            assert.deepEqual(
                JSON.parse(
                    decodeURIComponent(
                        response.headers.get('X-Artist-Image-Credit') ?? '',
                    ),
                ),
                credit,
            );
        },
        { ...image, ...credit },
    );
});

test('a stale artist portrait hash redirects to the current one, uncached', async () => {
    await withDatabase(true, async (GET) => {
        const response = await GET(
            new Request(
                `http://localhost/api/artists/${artistId}/image?v=${'0'.repeat(64)}`,
            ),
            context(artistId),
        );
        assert.equal(response.status, 307);
        assert.equal(
            response.headers.get('Location'),
            `/api/artists/${artistId}/image?v=${revision}`,
        );
        assert.equal(response.headers.get('Cache-Control'), 'no-store');
    });
});

test('a missing artist portrait is not cached', async () => {
    await withDatabase(true, async (GET) => {
        for (const query of ['', `?v=${revision}`]) {
            const response = await GET(
                new Request(
                    `http://localhost/api/artists/${otherId}/image${query}`,
                ),
                context(otherId),
            );
            assert.equal(response.status, 404);
            assert.equal(response.headers.get('Cache-Control'), 'no-store');
        }
    });
});

test('a failed artist portrait lookup is not cached', async () => {
    await withDatabase(false, async (GET) => {
        const response = await GET(
            new Request(`http://localhost/api/artists/${artistId}/image`),
            context(artistId),
        );
        assert.equal(response.status, 503);
        assert.equal(response.headers.get('Cache-Control'), 'no-store');
    });
});

test('an Artist image whose service cannot be reached is a failure, not a missing image', async () => {
    await withDatabase(
        true,
        async (GET) => {
            const response = await GET(
                new Request(`http://localhost/api/artists/${otherId}/image`),
                context(otherId),
            );
            assert.equal(response.status, 503);
            assert.equal(response.headers.get('Cache-Control'), 'no-store');
        },
        image,
        500,
    );
});
