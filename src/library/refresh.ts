import { randomUUID } from 'node:crypto';
import { MikroORM } from '@mikro-orm/sqlite';
import {
    browseReleaseEligibilityPage,
    getAlbumForRefresh,
} from '@/catalog/musicbrainz-albums';
import { createDatabaseConfig } from '@/db/config';
import { AlbumEntity, AlbumRefreshProgressEntity } from '@/db/entities';
import { queueWrite } from '@/db/write-queue';
import { refreshArtwork } from '@/library/artwork';
import { listCatalogReleases } from '@/library/editions';
import { recordAlbumEligibility } from '@/library/eligibility';
import { updateAlbumMetadataRecord } from '@/library/metadata';
import { LibraryError } from '@/library/store';
import type { RefreshCursor, RefreshResult } from '@/library/schemas';

async function refreshToken(id: string, token?: string): Promise<string> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        return await queueWrite(orm, async (em) => {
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

/**
 * Runs one step of an Album's refresh. Only a cover that failed to load is
 * retryable: MusicBrainz sends the same answer again, and a request that
 * failed throws instead.
 */
export async function refreshSavedAlbum(
    id: string,
    cursor?: RefreshCursor,
): Promise<RefreshResult> {
    const token = await refreshToken(id, cursor?.token);
    if (cursor?.phase === 'album-artwork') {
        const artwork = await refreshArtwork(id, null, token);
        const incomplete = cursor.incomplete || artwork.failed;
        const retryable = cursor.retryable || artwork.failed;
        return {
            incomplete,
            retryable,
            next: {
                phase: 'releases',
                token,
                offset: 0,
                incomplete,
                retryable,
            },
        };
    }
    if (cursor?.phase === 'releases') {
        const page = await listCatalogReleases(id, cursor.offset, true, token);
        const incomplete = cursor.incomplete || page.incomplete;
        const { retryable } = cursor;
        return {
            incomplete,
            retryable,
            next:
                page.nextOffset === null
                    ? {
                          phase: 'eligibility',
                          token,
                          offset: 0,
                          sawPseudo: false,
                          unknown: false,
                          incomplete,
                          retryable,
                      }
                    : {
                          phase: 'releases',
                          token,
                          offset: page.nextOffset,
                          incomplete,
                          retryable,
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
        const { retryable } = cursor;
        return {
            incomplete,
            retryable,
            next:
                !page.eligible && page.nextOffset !== null
                    ? {
                          phase: 'eligibility',
                          token,
                          offset: page.nextOffset,
                          sawPseudo,
                          unknown,
                          incomplete,
                          retryable,
                      }
                    : {
                          phase: 'artwork',
                          token,
                          after: 'group',
                          processed: 0,
                          incomplete,
                          retryable,
                      },
        };
    }
    if (cursor?.phase === 'artwork') {
        const artwork = await refreshArtwork(id, cursor.after, token);
        const incomplete = cursor.incomplete || artwork.failed;
        const retryable = cursor.retryable || artwork.failed;
        if (artwork.nextAfter === null) {
            const orm = await MikroORM.init(createDatabaseConfig());
            try {
                await queueWrite(orm, (em) =>
                    em.nativeDelete(AlbumRefreshProgressEntity, {
                        album: id,
                        token,
                    }),
                );
            } finally {
                await orm.close();
            }
        }
        return {
            incomplete,
            retryable,
            next:
                artwork.nextAfter === null
                    ? null
                    : {
                          phase: 'artwork',
                          token,
                          after: artwork.nextAfter,
                          processed: cursor.processed + 1,
                          incomplete,
                          retryable,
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
        await queueWrite(orm, async (em) => {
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
        const retryable = false;
        return {
            incomplete,
            retryable,
            next: { phase: 'album-artwork', token, incomplete, retryable },
        };
    } finally {
        await orm.close();
    }
}
