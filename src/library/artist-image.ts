import { MikroORM } from '@mikro-orm/sqlite';
import {
    commonsImage,
    loadVerifiedArtistImage,
    type VerifiedArtistImage,
} from '@/catalog/artist-image';
import { albumIdSchema } from '@/catalog/schemas';
import { createDatabaseConfig } from '@/db/config';
import {
    ArtistWithoutImageEntity,
    CachedArtistImageEntity,
} from '@/db/entities';
import { queueWrite, type WriteEntityManager } from '@/db/write-queue';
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

/** The credit to store for an image whose credit is as it is shown. */
function creditToStore(image: VerifiedArtistImage): string | null {
    return hasShortCredit(image) && image.credit !== null
        ? image.credit + FIRST_LINE_END
        : image.credit;
}

async function storeImage(
    em: WriteEntityManager,
    artistId: string,
    image: VerifiedArtistImage,
): Promise<void> {
    await em.upsert(CachedArtistImageEntity, {
        artistId,
        ...image,
        credit: creditToStore(image),
    });
}

/** A stored image with the credit that its caption shows. */
function asShown(image: VerifiedArtistImage): VerifiedArtistImage {
    if (!hasShortCredit(image)) return image;
    return { ...image, credit: image.credit?.split('\n')[0] ?? null };
}

/**
 * A stored image whose credit may be too long, as its own source has it now,
 * so that an image of another source never replaces it. When the source has no
 * accepted image any more, it is the stored one with the credit shown so far.
 * Null when the source failed, so it is asked again at the next read.
 */
async function askForCredit(
    stored: VerifiedArtistImage,
): Promise<VerifiedArtistImage | null> {
    try {
        return (await commonsImage(stored.sourceUrl)) ?? asShown(stored);
    } catch {
        return null;
    }
}

/**
 * The Artist's image, or null when it has none. Both are stored, and a missing
 * one is looked for again only when an update or a refresh of the discography
 * marked it as due. Throws when none of this is stored and it could not be found
 * out, such as when a service cannot be reached.
 */
export async function getArtistImage(
    artistId: string,
): Promise<VerifiedArtistImage | null> {
    const parsed = albumIdSchema.safeParse(artistId);
    if (!parsed.success) return null;
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const em = orm.em.fork();
        const key = { artistId: parsed.data };
        const cached = await em.findOne(CachedArtistImageEntity, key);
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
        if (stored) {
            const image = await askForCredit(stored);
            if (!image) return asShown(stored);
            await queueWrite(orm, (em) => storeImage(em, parsed.data, image));
            return image;
        }
        const missing = await em.findOne(ArtistWithoutImageEntity, key);
        if (missing && !missing.due) return null;
        let image;
        try {
            image = await loadVerifiedArtistImage(parsed.data);
        } catch (error) {
            if (!missing) throw error;
            // It stays due, so the next visit looks again.
            console.error('Artist image could not be looked for again:', error);
            return null;
        }
        await queueWrite(orm, async (em) => {
            if (image) {
                await storeImage(em, parsed.data, image);
                await em.nativeDelete(ArtistWithoutImageEntity, key);
            } else
                await em.upsert(ArtistWithoutImageEntity, {
                    ...key,
                    due: false,
                });
        });
        return image;
    } finally {
        await orm.close();
    }
}
