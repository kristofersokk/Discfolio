import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '../db/config.ts';
import {
    AlbumEntity,
    AlbumRefreshProgressEntity,
    CachedArtworkEntity,
    CatalogReleaseEntity,
} from '../db/entities.ts';
import { LibraryError } from './store.ts';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ARTWORK_URL = 'https://coverartarchive.org/';
const GROUP_ARTWORK_TIMEOUT = 8000;

type Artwork = { contentType: string; data: string };
type ArtworkResult = { artwork: Artwork | null; failed: boolean };

export class ArtworkUnavailableError extends Error {
    constructor() {
        super('Artwork could not be loaded. Please retry.');
    }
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
        const contentType = response.headers.get('content-type')?.split(';')[0];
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
                ? { contentType, data: bytes.toString('base64') }
                : null,
            failed: !bytes,
        };
    } catch {
        return { artwork: null, failed: true };
    }
}

export async function albumArtwork(
    id: string,
    edition?: string,
): Promise<Artwork | null> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const em = orm.em.fork();
        const album = await em.getRepository(AlbumEntity).findOne({ id });
        if (!album) return null;
        const releases = edition
            ? await em
                  .getRepository(CatalogReleaseEntity)
                  .find(
                      edition === 'standard'
                          ? { album: id, standard: true }
                          : { album: id, editionId: edition },
                      { orderBy: { id: 'asc' } },
                  )
            : [];
        const sources = [
            ...releases.map((release) => ({
                key: `release:${release.id}`,
                path: `release/${release.id}`,
            })),
            { key: `group:${id}`, path: `release-group/${id}` },
        ];
        const repository = em.getRepository(CachedArtworkEntity);
        const cached = await repository.find({ album: id });
        for (const source of sources.slice(0, -1)) {
            const stored = cached.find((item) => item.source === source.key);
            if (stored)
                return { contentType: stored.contentType, data: stored.data };
        }
        const releaseSignal = AbortSignal.timeout(1500);
        let failed = false;
        for (const source of sources) {
            const stored = cached.find((item) => item.source === source.key);
            if (stored)
                return { contentType: stored.contentType, data: stored.data };
            const signal =
                source.key === `group:${id}`
                    ? AbortSignal.timeout(GROUP_ARTWORK_TIMEOUT)
                    : releaseSignal;
            if (signal.aborted) {
                failed = true;
                continue;
            }
            const { artwork: result, failed: sourceFailed } =
                await fetchArtwork(source.path, signal);
            failed ||= sourceFailed;
            if (!result) continue;
            const current = await orm.em
                .fork()
                .getRepository(AlbumEntity)
                .findOne({ id });
            if (!current) return null;
            await orm.em.fork().upsert(CachedArtworkEntity, {
                album: current,
                source: source.key,
                ...result,
            });
            return result;
        }
        if (failed) throw new ArtworkUnavailableError();
        return null;
    } finally {
        await orm.close();
    }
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
                $or: [{ standard: true }, { editionId: { $ne: null } }],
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
            .findOne({ album: id, source: source.key });
        const result = await fetchArtwork(
            source.path,
            AbortSignal.timeout(1500),
        );
        const failed = result.failed || (!result.artwork && cached !== null);
        await orm.em.fork().transactional(async (transaction) => {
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
                await transaction.upsert(CachedArtworkEntity, {
                    album: current,
                    source: source.key,
                    ...result.artwork,
                });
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
