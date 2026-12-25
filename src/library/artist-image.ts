import { MikroORM } from '@mikro-orm/sqlite';
import {
    loadVerifiedArtistImage,
    type VerifiedArtistImage,
} from '@/catalog/artist-image';
import { albumIdSchema } from '@/catalog/schemas';
import { createDatabaseConfig } from '@/db/config';
import { CachedArtistImageEntity } from '@/db/entities';

/** The demo's mock artwork service holds the downloaded portrait, if any. */
async function demoArtistImage(
    artistId: string,
): Promise<VerifiedArtistImage | null> {
    const base = process.env.DISCFOLIO_ARTWORK_URL;
    if (!base) return null;
    const response = await fetch(new URL(`artist/${artistId}/portrait`, base), {
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
    });
    const contentType = response.headers.get('content-type');
    if (!response.ok || !contentType) return null;
    return {
        contentType,
        data: Buffer.from(await response.arrayBuffer()).toString('base64'),
        credit: 'Demo portrait',
        license: 'CC BY-SA 4.0',
        licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
        sourceUrl: 'https://commons.wikimedia.org/',
    };
}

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
            image =
                process.env.DISCFOLIO_DEMO_MODE === '1'
                    ? await demoArtistImage(parsed.data)
                    : await loadVerifiedArtistImage(parsed.data);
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
