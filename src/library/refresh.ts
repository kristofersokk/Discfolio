import { randomUUID } from 'node:crypto';
import { MikroORM } from '@mikro-orm/sqlite';
import {
    browseReleaseEligibilityPage,
    getAlbumForRefresh,
} from '@/catalog/musicbrainz';
import { createDatabaseConfig } from '@/db/config';
import { AlbumEntity, AlbumRefreshProgressEntity } from '@/db/entities';
import { refreshArtwork } from '@/library/artwork';
import { listCatalogReleases } from '@/library/editions';
import { recordAlbumEligibility } from '@/library/eligibility';
import { updateAlbumMetadataRecord } from '@/library/metadata';
import { reconcileSavedCrossSourceReleases } from '@/library/reconciliation';
import { LibraryError } from '@/library/store';
import type { RefreshCursor } from '@/library/schemas';

async function refreshToken(id: string, token?: string): Promise<string> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        return await orm.em.fork().transactional(async (em) => {
            const album = await em.getRepository(AlbumEntity).findOne({ id });
            if (!album)
                throw new LibraryError(
                    'Save this album before refreshing it.',
                    404,
                );
            if (token) {
                const progress = await em
                    .getRepository(AlbumRefreshProgressEntity)
                    .findOne({ album: id, token });
                if (!progress)
                    throw new LibraryError(
                        'Refresh progress expired. Please start again.',
                        409,
                    );
                return token;
            }
            const next = randomUUID();
            await em.upsert(AlbumRefreshProgressEntity, { album, token: next });
            return next;
        });
    } finally {
        await orm.close();
    }
}

export async function refreshSavedAlbum(
    id: string,
    cursor?: RefreshCursor,
): Promise<{ incomplete: boolean; next: RefreshCursor | null }> {
    const token = await refreshToken(id, cursor?.token);
    if (cursor?.phase === 'album-artwork') {
        const artwork = await refreshArtwork(id, null, token);
        const incomplete = cursor.incomplete || artwork.failed;
        return {
            incomplete,
            next: { phase: 'releases', token, offset: 0, incomplete },
        };
    }
    if (cursor?.phase === 'releases') {
        const page = await listCatalogReleases(id, cursor.offset, true, token);
        const incomplete = cursor.incomplete || page.incomplete;
        if (page.nextOffset === null && !incomplete) {
            try {
                await reconcileSavedCrossSourceReleases(id);
            } catch {
                console.error(
                    'Cross-source Release reconciliation failed after catalog refresh.',
                );
            }
        }
        return {
            incomplete,
            next:
                page.nextOffset === null
                    ? {
                          phase: 'eligibility',
                          token,
                          offset: 0,
                          sawPseudo: false,
                          unknown: false,
                          incomplete,
                      }
                    : {
                          phase: 'releases',
                          token,
                          offset: page.nextOffset,
                          incomplete,
                      },
        };
    }
    if (cursor?.phase === 'eligibility') {
        const page = await browseReleaseEligibilityPage(
            id,
            cursor.offset,
            true,
        );
        const sawPseudo = cursor.sawPseudo || page.sawPseudo;
        const unknown = cursor.unknown || page.unknown;
        if (page.eligible) await recordAlbumEligibility([], [id], token);
        else if (page.nextOffset === null && sawPseudo && !unknown)
            await recordAlbumEligibility([id], [], token);
        const incomplete =
            cursor.incomplete ||
            (page.nextOffset === null && !page.eligible && unknown);
        return {
            incomplete,
            next:
                !page.eligible && page.nextOffset !== null
                    ? {
                          phase: 'eligibility',
                          token,
                          offset: page.nextOffset,
                          sawPseudo,
                          unknown,
                          incomplete,
                      }
                    : {
                          phase: 'artwork',
                          token,
                          after: 'group',
                          processed: 0,
                          incomplete,
                      },
        };
    }
    if (cursor?.phase === 'artwork') {
        const artwork = await refreshArtwork(id, cursor.after, token);
        const incomplete = cursor.incomplete || artwork.failed;
        if (artwork.nextAfter === null) {
            const orm = await MikroORM.init(createDatabaseConfig());
            try {
                await orm.em.fork().nativeDelete(AlbumRefreshProgressEntity, {
                    album: id,
                    token,
                });
            } finally {
                await orm.close();
            }
        }
        return {
            incomplete,
            next:
                artwork.nextAfter === null
                    ? null
                    : {
                          phase: 'artwork',
                          token,
                          after: artwork.nextAfter,
                          processed: cursor.processed + 1,
                          incomplete,
                      },
        };
    }
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const albums = orm.em.fork().getRepository(AlbumEntity);
        if (!(await albums.findOne({ id })))
            throw new LibraryError(
                'Save this album before refreshing it.',
                404,
            );
        const { album: source, creditsComplete } = await getAlbumForRefresh(
            id,
            true,
        );
        await orm.em.fork().transactional(async (em) => {
            const album = await em.getRepository(AlbumEntity).findOne({ id });
            const progress = await em
                .getRepository(AlbumRefreshProgressEntity)
                .findOne({ album: id, token });
            if (!album || !progress)
                throw new LibraryError(
                    'Refresh progress expired. Please start again.',
                    409,
                );
            updateAlbumMetadataRecord(album, 'musicbrainz', source.id, {
                title: source.title.trim() ? source.title : undefined,
                artist: creditsComplete ? source.artist : undefined,
                year: source.year ?? undefined,
                credits: creditsComplete ? source.credits : undefined,
            });
            await em.flush();
        });
        const incomplete = !creditsComplete || !source.title.trim();
        return {
            incomplete,
            next: { phase: 'album-artwork', token, incomplete },
        };
    } finally {
        await orm.close();
    }
}
