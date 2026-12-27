import { MikroORM } from '@mikro-orm/sqlite';
import {
    loadVerifiedArtistImage,
    type VerifiedArtistImage,
} from '@/catalog/artist-image';
import { albumIdSchema } from '@/catalog/schemas';
import { createDatabaseConfig } from '@/db/config';
import { CachedArtistImageEntity } from '@/db/entities';
import { queueWrite } from '@/db/write-queue';
import { imageTypeOf } from '@/lib/image-type';

/**
 * The Artist's image, or null when it has none. Throws when that could not be
 * found out, such as when a service cannot be reached.
 */
export async function getArtistImage(
    artistId: string,
): Promise<VerifiedArtistImage | null> {
    const parsed = albumIdSchema.safeParse(artistId);
    if (!parsed.success) return null;
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const repository = orm.em.fork().getRepository(CachedArtistImageEntity);
        const cached = await repository.findOne({ artistId: parsed.data });
        // An image with broken bytes counts as not stored.
        const contentType = cached && imageTypeOf(cached.data);
        if (contentType)
            return {
                contentType,
                data: cached.data,
                credit: cached.credit ?? null,
                license: cached.license,
                licenseUrl: cached.licenseUrl ?? null,
                sourceUrl: cached.sourceUrl,
            };
        const image = await loadVerifiedArtistImage(parsed.data);
        if (!image) return null;
        await queueWrite(orm, (em) =>
            em.upsert(CachedArtistImageEntity, {
                artistId: parsed.data,
                ...image,
            }),
        );
        return image;
    } finally {
        await orm.close();
    }
}
