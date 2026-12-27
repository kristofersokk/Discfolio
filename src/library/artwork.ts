import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '@/db/config';
import {
    AlbumEntity,
    AlbumRefreshProgressEntity,
    CachedArtworkEntity,
    CatalogReleaseEntity,
} from '@/db/entities';
import { queueWrite } from '@/db/write-queue';
import { LibraryError } from './store.ts';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ARTWORK_URL = 'https://coverartarchive.org/';
const GROUP_ARTWORK_TIMEOUT = 8000;

export type Artwork = {
    contentType: string;
    data: string;
    source: string;
};
type ArtworkResult = { artwork: Artwork | null; failed: boolean };
type ArtworkSources = {
    albumId: string;
    edition?: string;
    release?: string;
};

export class ArtworkUnavailableError extends Error {
    constructor() {
        super('Artwork could not be loaded. Please retry.');
    }
}

/**
 * The Release's own front cover: the stored one, or else the one at Cover Art
 * Archive, which is stored before it is returned.
 */
export async function exactReleaseArtwork(
    releaseId: string,
): Promise<
    { status: 'found'; artwork: Artwork } | { status: 'missing' | 'failed' }
> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const source = {
            key: `release:${releaseId}`,
            path: `release/${releaseId}`,
        };
        const stored = await readCachedArtwork(orm.em.fork(), [source]);
        if (stored) return { status: 'found', artwork: stored };
        const { artwork, failed } = await fetchArtwork(
            source.path,
            AbortSignal.timeout(8000),
        );
        if (!artwork) return { status: failed ? 'failed' : 'missing' };
        return { status: 'found', artwork: await storeFirst(orm, artwork) };
    } finally {
        await orm.close();
    }
}

/**
 * Stores a cover that was not stored when its download started. One that a
 * refresh stored meanwhile is newer, so it is kept and returned instead.
 */
async function storeFirst(orm: MikroORM, artwork: Artwork): Promise<Artwork> {
    await queueWrite(orm, (em) =>
        em.upsert(CachedArtworkEntity, artwork, { onConflictAction: 'ignore' }),
    );
    const stored = await orm.em
        .fork()
        .findOneOrFail(CachedArtworkEntity, { source: artwork.source });
    return {
        contentType: stored.contentType,
        data: stored.data,
        source: stored.source,
    };
}

async function readImage(response: Response): Promise<Buffer | null> {
    if (!response.body) return null;
    const reader = response.body.getReader();
    const chunks: Buffer[] = [];
    let size = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_IMAGE_BYTES) {
            await reader.cancel();
            return null;
        }
        chunks.push(Buffer.from(value));
    }
    return size ? Buffer.concat(chunks, size) : null;
}

async function fetchArtwork(
    path: string,
    signal: AbortSignal,
): Promise<ArtworkResult> {
    try {
        const base = process.env.DISCFOLIO_ARTWORK_URL ?? ARTWORK_URL;
        const response = await fetch(
            new URL(
                `${path}/front-250`,
                base.endsWith('/') ? base : `${base}/`,
            ),
            { cache: 'no-store', signal },
        );
        const contentType = response.headers
            .get('content-type')
            ?.split(';')[0]
            ?.trim()
            .toLowerCase();
        const size = Number(response.headers.get('content-length'));
        if (
            !response.ok ||
            !contentType ||
            !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(
                contentType,
            ) ||
            size > MAX_IMAGE_BYTES
        ) {
            await response.body?.cancel();
            return { artwork: null, failed: response.status !== 404 };
        }
        const bytes = await readImage(response);
        return {
            artwork: bytes
                ? {
                      contentType,
                      data: bytes.toString('base64'),
                      source: path.startsWith('release-group/')
                          ? `group:${path.slice('release-group/'.length)}`
                          : `release:${path.slice('release/'.length)}`,
                  }
                : null,
            failed: !bytes,
        };
    } catch {
        return { artwork: null, failed: true };
    }
}

async function getArtworkSources(
    em: ReturnType<MikroORM['em']['fork']>,
    { albumId, edition, release }: ArtworkSources,
): Promise<{ key: string; path: string }[]> {
    const sources: { key: string; path: string }[] = [];
    if (release) {
        sources.push({
            key: `release:${release}`,
            path: `release/${release}`,
        });
    } else if (edition) {
        const releases = await em
            .getRepository(CatalogReleaseEntity)
            .find(
                edition === 'standard'
                    ? { album: albumId, edition: { kind: 'standard' } }
                    : { album: albumId, edition: edition },
                { orderBy: { id: 'asc' } },
            );
        sources.push(
            ...releases.map((item) => ({
                key: `release:${item.id}`,
                path: `release/${item.id}`,
            })),
        );
    }
    sources.push({
        key: `group:${albumId}`,
        path: `release-group/${albumId}`,
    });
    return sources;
}

async function readCachedArtwork(
    em: ReturnType<MikroORM['em']['fork']>,
    sources: { key: string; path: string }[],
): Promise<Artwork | null> {
    const repository = em.getRepository(CachedArtworkEntity);
    for (const source of sources) {
        const stored = await repository.findOne({ source: source.key });
        if (stored)
            return {
                contentType: stored.contentType,
                data: stored.data,
                source: stored.source,
            };
    }
    return null;
}

export async function cachedAlbumArtwork(
    albumId: string,
    edition?: string,
    release?: string,
): Promise<Artwork | null> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const em = orm.em.fork();
        const sources = await getArtworkSources(em, {
            albumId,
            ...(edition === undefined ? {} : { edition }),
            ...(release === undefined ? {} : { release }),
        });
        return await readCachedArtwork(em, sources);
    } finally {
        await orm.close();
    }
}

export async function albumArtwork(
    albumId: string,
    edition?: string,
    release?: string,
): Promise<Artwork | null> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const em = orm.em.fork();
        const sources = await getArtworkSources(em, {
            albumId,
            ...(edition === undefined ? {} : { edition }),
            ...(release === undefined ? {} : { release }),
        });

        const releaseSignal = AbortSignal.timeout(1500);
        let failed = false;
        for (const source of sources) {
            const cached = await readCachedArtwork(em, [source]);
            if (cached) return cached;
            const signal = source.key.startsWith('group:')
                ? AbortSignal.timeout(GROUP_ARTWORK_TIMEOUT)
                : releaseSignal;
            if (signal.aborted) {
                failed = true;
                continue;
            }
            const { artwork, failed: sourceFailed } = await fetchArtwork(
                source.path,
                signal,
            );
            failed ||= sourceFailed;
            if (!artwork) continue;
            return await storeFirst(orm, artwork);
        }
        if (failed) throw new ArtworkUnavailableError();
        return null;
    } finally {
        await orm.close();
    }
}

/** The Album's Releases whose own cover is stored. */
async function storedReleaseCovers(
    em: ReturnType<MikroORM['em']['fork']>,
    albumId: string,
): Promise<string[]> {
    const releases = await em
        .getRepository(CatalogReleaseEntity)
        .find({ album: albumId }, { fields: ['id'] });
    const covers = await em
        .getRepository(CachedArtworkEntity)
        .find(
            { source: { $in: releases.map(({ id }) => `release:${id}`) } },
            { fields: ['source'] },
        );
    return covers.map(({ source }) => source.slice('release:'.length));
}

export async function refreshArtwork(
    id: string,
    after: string | null,
    token: string,
): Promise<{ nextAfter: string | null; failed: boolean }> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const em = orm.em.fork();
        const album = await em.getRepository(AlbumEntity).findOne({ id });
        if (!album) throw new Error('Album no longer exists.');
        const releases = await em.getRepository(CatalogReleaseEntity).find(
            {
                album: id,
                // Releases of the Unknown edition are refreshed only when
                // their cover is stored.
                $or: [
                    { edition: { kind: { $ne: 'unknown' } } },
                    { id: { $in: await storedReleaseCovers(em, id) } },
                ],
                ...(after && after !== 'group' ? { id: { $gt: after } } : {}),
            },
            { orderBy: { id: 'asc' }, limit: 2 },
        );
        const release = releases[0];
        const source =
            after === null
                ? { key: `group:${id}`, path: `release-group/${id}` }
                : release
                  ? {
                        key: `release:${release.id}`,
                        path: `release/${release.id}`,
                    }
                  : null;
        if (!source) return { nextAfter: null, failed: false };
        const cached = await em
            .getRepository(CachedArtworkEntity)
            .findOne({ source: source.key });
        const result = await fetchArtwork(
            source.path,
            AbortSignal.timeout(1500),
        );
        const failed = result.failed || (!result.artwork && cached !== null);
        await queueWrite(orm, async (transaction) => {
            const progress = await transaction
                .getRepository(AlbumRefreshProgressEntity)
                .findOne({ album: id, token });
            if (!progress)
                throw new LibraryError(
                    'Refresh progress expired. Please start again.',
                    409,
                );
            if (result.artwork) {
                const current = await transaction
                    .getRepository(AlbumEntity)
                    .findOne({ id });
                if (!current)
                    throw new LibraryError(
                        'Refresh progress expired. Please start again.',
                        409,
                    );
                await transaction.upsert(CachedArtworkEntity, result.artwork);
            }
        });
        return {
            nextAfter:
                after === null
                    ? releases.length
                        ? 'group'
                        : null
                    : releases.length > 1
                      ? release!.id
                      : null,
            failed,
        };
    } finally {
        await orm.close();
    }
}
