import { MikroORM } from '@mikro-orm/sqlite';
import {
    loadArtistDescription,
    type ArtistDescription,
} from '@/catalog/artist-description';
import { createDatabaseConfig } from '@/db/config';
import { ArtistDescriptionEntity } from '@/db/entities';
import { queueWrite } from '@/db/write-queue';

/** What is stored about an Artist's description. */
export type KnownDescription = {
    /** Null when the Artist has none, and left out when that is not known. */
    description?: ArtistDescription | null;
    /** Whether `getArtistDescription` has to look for it. */
    descriptionDue: boolean;
};

declare global {
    // Shared by route modules within the server process.
    var discfolioDescriptionLookups:
        | Map<string, Promise<ArtistDescription | null>>
        | undefined;
}

/** The lookups that still run, by the ID of their Artist. */
const running = (globalThis.discfolioDescriptionLookups ??= new Map());

export async function readDescription(
    em: MikroORM['em'],
    artistId: string,
): Promise<KnownDescription> {
    const stored = await em.findOne(ArtistDescriptionEntity, { artistId });
    if (!stored) return { descriptionDue: true };
    const { text, title, url, due } = stored;
    return {
        description: text && title && url ? { text, title, url } : null,
        descriptionDue: due,
    };
}

/**
 * The Artist's description, or null when it has none. Both are stored, and
 * looked for again only when an update or a refresh of the discography marked
 * them as due. Visits that ask at the same time share one lookup. Throws when a
 * service failed, and what is stored then stays due.
 */
export async function getArtistDescription(
    artistId: string,
): Promise<ArtistDescription | null> {
    let lookup = running.get(artistId);
    if (!lookup) {
        lookup = lookUpDescription(artistId).finally(() =>
            running.delete(artistId),
        );
        running.set(artistId, lookup);
    }
    return lookup;
}

async function lookUpDescription(
    artistId: string,
): Promise<ArtistDescription | null> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const { description, descriptionDue } = await readDescription(
            orm.em.fork(),
            artistId,
        );
        if (description !== undefined && !descriptionDue) return description;
        const found = await loadArtistDescription(artistId);
        await queueWrite(orm, (em) =>
            em.upsert(ArtistDescriptionEntity, {
                artistId,
                text: found?.text ?? null,
                title: found?.title ?? null,
                url: found?.url ?? null,
                due: false,
            }),
        );
        return found;
    } finally {
        await orm.close();
    }
}
