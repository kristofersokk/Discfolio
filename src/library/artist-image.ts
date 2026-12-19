import { MikroORM } from '@mikro-orm/sqlite';
import {
    loadVerifiedArtistImage,
    type VerifiedArtistImage,
} from '../catalog/artist-image.ts';
import { albumIdSchema } from '../catalog/schemas.ts';
import { createDatabaseConfig } from '../db/config.ts';
import { CachedArtistImageEntity } from '../db/entities.ts';

export async function getArtistImage(
    artistId: string,
): Promise<VerifiedArtistImage | null> {
    const parsed = albumIdSchema.safeParse(artistId);
    if (!parsed.success) return null;
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const repository = orm.em.fork().getRepository(CachedArtistImageEntity);
        const cached = await repository.findOne({ artistId: parsed.data });
        if (cached)
            return {
                contentType: cached.contentType,
                data: cached.data,
                credit: cached.credit,
                license: cached.license,
                licenseUrl: cached.licenseUrl,
                sourceUrl: cached.sourceUrl,
            };
        let image: VerifiedArtistImage | null;
        try {
            image = await loadVerifiedArtistImage(parsed.data);
        } catch {
            return null;
        }
        if (!image) return null;
        await repository.upsert({ artistId: parsed.data, ...image });
        return image;
    } finally {
        await orm.close();
    }
}
