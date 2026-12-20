import { randomUUID } from 'node:crypto';
import { MikroORM } from '@mikro-orm/sqlite';
import { z } from 'zod';
import { DiscogsCatalogError, getDiscogsRelease } from '@/catalog/discogs';
import {
    getAlbum,
    getDiscogsReleaseLinksFromMusicBrainz,
} from '@/catalog/musicbrainz';
import { albumIdSchema } from '@/catalog/schemas';
import { createDatabaseConfig } from '@/db/config';
import {
    AlbumEntity,
    CatalogReleaseEntity,
    CopyEntity,
    WishlistSelectionEntity,
} from '@/db/entities';
import { newSavedAlbumData } from '@/library/metadata';
import {
    reconcileSavedCrossSourceReleases,
    type ExplicitReleaseLink,
} from '@/library/reconciliation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };
const changeSchema = z.object({
    list: z.enum(['library', 'wishlist']),
    releaseId: z.string().regex(/^[1-9]\d{0,14}$/u),
    musicBrainzReleaseIds: z.array(z.uuid()).max(5).optional(),
});

export async function GET(_request: Request, { params }: Context) {
    const id = albumIdSchema.safeParse((await params).id);
    if (!id.success)
        return Response.json({ error: 'Invalid album ID.' }, { status: 400 });
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const em = orm.em.fork();
        const releases = await em.find(CatalogReleaseEntity, {
            album: id.data,
        });
        const copies = await em.find(CopyEntity, { album: id.data });
        const wishes = await em.find(WishlistSelectionEntity, {
            album: id.data,
        });
        const selected = releases.flatMap((release) => {
            const discogsReleaseId = release.sourceIds.discogs;
            return discogsReleaseId &&
                (copies.some((copy) => copy.release?.id === release.id) ||
                    wishes.some((wish) => wish.release?.id === release.id))
                ? [{ release, discogsReleaseId }]
                : [];
        });
        const results = [];
        for (const item of selected) {
            try {
                const release = await getDiscogsRelease(item.discogsReleaseId);
                results.push({
                    localId: item.release.id,
                    releaseId: item.discogsReleaseId,
                    release: {
                        ...release,
                        id: String(release.id),
                        resourceUrl: `https://www.discogs.com/release/${release.id}`,
                    },
                    status: 'available',
                });
            } catch (error) {
                results.push({
                    localId: item.release.id,
                    releaseId: item.discogsReleaseId,
                    release: null,
                    status:
                        error instanceof DiscogsCatalogError
                            ? error.reason
                            : 'provider-failure',
                });
            }
        }
        return Response.json(results, {
            headers: { 'Cache-Control': 'no-store' },
        });
    } finally {
        await orm.close();
    }
}

export async function POST(request: Request, { params }: Context) {
    const id = albumIdSchema.safeParse((await params).id);
    if (!id.success)
        return Response.json({ error: 'Invalid album ID.' }, { status: 400 });
    const body: unknown = await request.json().catch(() => null);
    const change = changeSchema.safeParse(body);
    if (!change.success)
        return Response.json({ error: 'Invalid selection.' }, { status: 400 });
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const existing = await orm.em
            .fork()
            .findOne(AlbumEntity, { id: id.data });
        const catalogAlbum = existing ? null : await getAlbum(id.data);
        const releaseId = await orm.em.fork().transactional(async (em) => {
            let album = await em.findOne(AlbumEntity, { id: id.data });
            if (!album && catalogAlbum) {
                album = em.create(AlbumEntity, newSavedAlbumData(catalogAlbum));
                em.persist(album);
            }
            if (!album) throw new Error('Album unavailable.');
            const releases = await em.find(CatalogReleaseEntity, {
                album: id.data,
            });
            let release = releases.find(
                (item) => item.sourceIds.discogs === change.data.releaseId,
            );
            if (!release) {
                release = em.create(CatalogReleaseEntity, {
                    id: randomUUID(),
                    album,
                    title: 'Discogs Release',
                    formats: [],
                    sourceIds: { discogs: change.data.releaseId },
                });
                em.persist(release);
            }
            if (change.data.list === 'library') {
                const copy = await em.findOne(CopyEntity, { album, release });
                if (!copy)
                    em.persist(
                        em.create(CopyEntity, {
                            id: randomUUID(),
                            album,
                            release,
                            dateAdded: new Date().toISOString(),
                        }),
                    );
            } else {
                const wish = await em.findOne(WishlistSelectionEntity, {
                    album,
                    release,
                });
                if (!wish)
                    em.persist(
                        em.create(WishlistSelectionEntity, {
                            id: randomUUID(),
                            album,
                            release,
                            formats: [],
                            dateAdded: new Date().toISOString(),
                        }),
                    );
            }
            return release.id;
        });
        const explicitLinks: ExplicitReleaseLink[] = [];
        if (change.data.musicBrainzReleaseIds?.length) {
            const releases = await orm.em.fork().find(CatalogReleaseEntity, {
                album: id.data,
            });
            const savedMusicBrainzReleaseIds = new Set(
                releases.flatMap((release) => {
                    const sourceId = release.sourceIds.musicbrainz;
                    return sourceId &&
                        change.data.musicBrainzReleaseIds?.includes(sourceId)
                        ? [sourceId]
                        : [];
                }),
            );
            for (const musicBrainzReleaseId of savedMusicBrainzReleaseIds) {
                try {
                    const links =
                        await getDiscogsReleaseLinksFromMusicBrainz(
                            musicBrainzReleaseId,
                        );
                    explicitLinks.push(
                        ...links.releaseIds.map((discogsReleaseId) => ({
                            musicBrainzReleaseId,
                            discogsReleaseId,
                        })),
                    );
                } catch {
                    continue;
                }
            }
        }
        try {
            await reconcileSavedCrossSourceReleases(id.data, explicitLinks);
        } catch {
            console.error(
                'Cross-source Release reconciliation failed after save.',
            );
        }
        return Response.json(
            { releaseId },
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch {
        return Response.json(
            { error: 'Release could not be saved. Please retry.' },
            { status: 500 },
        );
    } finally {
        await orm.close();
    }
}
