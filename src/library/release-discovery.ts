import { randomUUID } from 'node:crypto';
import { UniqueConstraintViolationException } from '@mikro-orm/core';
import { MikroORM } from '@mikro-orm/sqlite';
import { getAlbum } from '@/catalog/musicbrainz';
import { createDatabaseConfig } from '@/db/config';
import { AlbumEntity, ReleaseDiscoveryEntity } from '@/db/entities';
import { listCatalogReleases } from '@/library/editions';
import { LibraryError } from '@/library/store';
import { newSavedAlbumData } from '@/library/metadata';
import { reconcileSavedCrossSourceReleases } from '@/library/reconciliation';

const FRESH_FOR = 30 * 24 * 60 * 60 * 1000;

export async function releasesAreFresh(albumId: string): Promise<boolean> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const state = await orm.em.fork().findOne(ReleaseDiscoveryEntity, {
            albumId,
        });
        const completed = state?.completedAt
            ? Date.parse(state.completedAt)
            : NaN;
        const age = Date.now() - completed;
        return (
            age >= 0 &&
            age < FRESH_FOR &&
            Boolean(await orm.em.fork().findOne(AlbumEntity, { id: albumId }))
        );
    } finally {
        await orm.close();
    }
}

export async function discoverReleasePage(
    albumId: string,
    offset: number,
    suppliedToken: string | null,
) {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const em = orm.em.fork();
        let token = suppliedToken;
        if (offset === 0) {
            if (!(await em.findOne(AlbumEntity, { id: albumId }))) {
                const album = await getAlbum(albumId);
                try {
                    await orm.em
                        .fork()
                        .insert(AlbumEntity, newSavedAlbumData(album));
                } catch (error) {
                    if (!(error instanceof UniqueConstraintViolationException))
                        throw error;
                }
            }
            token = randomUUID();
            await em.upsert(ReleaseDiscoveryEntity, {
                albumId,
                completedAt: null,
                token,
                nextOffset: 0,
                incomplete: false,
            });
        } else {
            const state = await em.findOne(ReleaseDiscoveryEntity, { albumId });
            if (!token || state?.token !== token || state.nextOffset !== offset)
                throw new LibraryError(
                    'Release discovery progress expired. Please start again.',
                    409,
                );
        }

        const page = await listCatalogReleases(albumId, offset, true);
        const state = await orm.em.fork().findOne(ReleaseDiscoveryEntity, {
            albumId,
        });
        if (!state || state.token !== token || state.nextOffset !== offset)
            throw new LibraryError(
                'Release discovery progress expired. Please start again.',
                409,
            );
        const incomplete = state.incomplete || page.incomplete;
        const updated = await orm.em.fork().nativeUpdate(
            ReleaseDiscoveryEntity,
            { albumId, token, nextOffset: offset },
            {
                completedAt:
                    page.nextOffset === null && !incomplete
                        ? new Date().toISOString()
                        : null,
                token: page.nextOffset === null ? null : token,
                nextOffset: page.nextOffset,
                incomplete,
            },
        );
        if (updated !== 1)
            throw new LibraryError(
                'Release discovery progress expired. Please start again.',
                409,
            );
        if (page.nextOffset === null && !incomplete) {
            try {
                await reconcileSavedCrossSourceReleases(albumId);
            } catch {
                console.error(
                    'Cross-source Release reconciliation failed after catalog discovery.',
                );
            }
        }
        return {
            ...page,
            incomplete,
            discoveryToken: page.nextOffset === null ? null : token,
        };
    } finally {
        await orm.close();
    }
}
