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
 * Ends a stored credit that is the first line of its source's credit. A CC0 or
 * public-domain credit stored without it may have more, as credits were stored
 * trimmed.
 */
const FIRST_LINE_END = '\n';

/** CC BY and CC BY-SA require the credit, so only these two are shortened. */
function hasShortCredit({ license }: VerifiedArtistImage): boolean {
    return license === 'CC0' || license === 'Public domain';
}

/** A stored image with the credit that its caption shows. */
function asShown(image: VerifiedArtistImage): VerifiedArtistImage {
    if (!hasShortCredit(image)) return image;
    return { ...image, credit: image.credit?.split('\n')[0] ?? null };
}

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
        const stored = contentType
            ? {
                  contentType,
                  data: cached.data,
                  credit: cached.credit ?? null,
                  license: cached.license,
                  licenseUrl: cached.licenseUrl ?? null,
                  sourceUrl: cached.sourceUrl,
              }
            : null;
        if (
            stored &&
            (!hasShortCredit(stored) ||
                stored.credit === null ||
                stored.credit.endsWith(FIRST_LINE_END))
        )
            return asShown(stored);
        let image;
        try {
            image = await loadVerifiedArtistImage(parsed.data);
        } catch (error) {
            // An image whose credit may be too long is better than none.
            if (stored) return asShown(stored);
            throw error;
        }
        if (!image) return stored && asShown(stored);
        const credit =
            hasShortCredit(image) && image.credit !== null
                ? image.credit + FIRST_LINE_END
                : image.credit;
        await queueWrite(orm, (em) =>
            em.upsert(CachedArtistImageEntity, {
                artistId: parsed.data,
                ...image,
                credit,
            }),
        );
        return image;
    } finally {
        await orm.close();
    }
}
