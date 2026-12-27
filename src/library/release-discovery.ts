import { randomUUID } from 'node:crypto';
import { UniqueConstraintViolationException } from '@mikro-orm/core';
import { MikroORM } from '@mikro-orm/sqlite';
import { getAlbum } from '@/catalog/musicbrainz';
import { createDatabaseConfig } from '@/db/config';
import { AlbumEntity, ReleaseDiscoveryEntity } from '@/db/entities';
import { queueWrite } from '@/db/write-queue';
import { listCatalogReleases } from '@/library/editions';
import { LibraryError } from '@/library/store';
import { newSavedAlbumData } from '@/library/metadata';

const FRESH_FOR = 30 * 24 * 60 * 60 * 1000;

export async function releasesAreFresh(albumId: string): Promise<boolean> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const state = await orm.em.fork().findOne(ReleaseDiscoveryEntity, {
            album: albumId,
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
                    await queueWrite(orm, (write) =>
                        write.insert(AlbumEntity, newSavedAlbumData(album)),
                    );
                } catch (error) {
                    if (!(error instanceof UniqueConstraintViolationException))
                        throw error;
                }
            }
            const next = randomUUID();
            await queueWrite(orm, (write) =>
                write.upsert(ReleaseDiscoveryEntity, {
                    album: albumId,
                    completedAt: null,
                    token: next,
                    nextOffset: 0,
                    incomplete: false,
                }),
            );
            token = next;
        } else {
            const state = await em.findOne(ReleaseDiscoveryEntity, {
                album: albumId,
            });
            if (!token || state?.token !== token || state.nextOffset !== offset)
                throw new LibraryError(
                    'Release discovery progress expired. Please start again.',
                    409,
                );
        }

        const page = await listCatalogReleases(albumId, offset, true);
        const state = await orm.em.fork().findOne(ReleaseDiscoveryEntity, {
            album: albumId,
        });
        if (!state || state.token !== token || state.nextOffset !== offset)
            throw new LibraryError(
                'Release discovery progress expired. Please start again.',
                409,
            );
        const incomplete = state.incomplete || page.incomplete;
        const updated = await queueWrite(orm, (write) =>
            write.nativeUpdate(
                ReleaseDiscoveryEntity,
                { album: albumId, token, nextOffset: offset },
                {
                    completedAt:
                        page.nextOffset === null && !incomplete
                            ? new Date().toISOString()
                            : null,
                    token: page.nextOffset === null ? null : token,
                    nextOffset: page.nextOffset,
                    incomplete,
                },
            ),
        );
        if (updated !== 1)
            throw new LibraryError(
                'Release discovery progress expired. Please start again.',
                409,
            );
        return {
            ...page,
            incomplete,
            discoveryToken: page.nextOffset === null ? null : token,
        };
    } finally {
        await orm.close();
    }
}
