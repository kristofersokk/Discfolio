import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '@/db/config';
import {
    AlbumEntity,
    AlbumRefreshProgressEntity,
    SavedAlbumEligibilityEntity,
} from '@/db/entities';
import { queueWrite } from '@/db/write-queue';
import { LibraryError } from './store.ts';

export async function savedAlbumEligibility(): Promise<{
    ineligibleIds: string[];
    eligibleIds: string[];
}> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const evidence = await orm.em
            .fork()
            .getRepository(SavedAlbumEligibilityEntity)
            .findAll({ populate: ['album'] });
        return {
            ineligibleIds: evidence
                .filter((item) => !item.eligible)
                .map((item) => item.album.id),
            eligibleIds: evidence
                .filter((item) => item.eligible)
                .map((item) => item.album.id),
        };
    } finally {
        await orm.close();
    }
}

export async function recordAlbumEligibility(
    ineligibleIds: string[],
    eligibleIds: string[],
    token?: string,
): Promise<void> {
    if (!ineligibleIds.length && !eligibleIds.length) return;
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        await queueWrite(orm, async (em) => {
            const albumId = ineligibleIds[0] ?? eligibleIds[0];
            if (
                token &&
                (!albumId ||
                    !(await em
                        .getRepository(AlbumRefreshProgressEntity)
                        .findOne({
                            album: albumId,
                            token,
                        })))
            )
                throw new LibraryError(
                    'Refresh progress expired. Please start again.',
                    409,
                );
            const albums = await em.getRepository(AlbumEntity).find({
                id: { $in: [...ineligibleIds, ...eligibleIds] },
            });
            const eligible = new Set(eligibleIds);
            for (const album of albums)
                await em.upsert(SavedAlbumEligibilityEntity, {
                    album,
                    eligible: eligible.has(album.id),
                });
        });
    } finally {
        await orm.close();
    }
}
