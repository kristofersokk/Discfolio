import { randomUUID } from 'node:crypto';
import {
    UniqueConstraintViolationException,
    type InferEntity,
} from '@mikro-orm/core';
import { MikroORM } from '@mikro-orm/sqlite';
import {
    browseReleases,
    getAlbum,
    type CatalogRelease,
} from '@/catalog/musicbrainz';
import { createDatabaseConfig } from '@/db/config';
import {
    AlbumEntity,
    AlbumRefreshProgressEntity,
    CatalogReleaseEntity,
    NamedEditionEntity,
    StandardEditionEntity,
    WishlistEntryEntity,
} from '@/db/entities';
import {
    editionNameConflictMessage,
    normalizeEditionName,
    type NamedEdition,
    type OwnedFormat,
} from './schemas.ts';
import type { AlbumDetail } from '@/catalog/musicbrainz';
import {
    albumDisplayedProvenance,
    getDisplayedMetadataEntry,
    mergeMetadataValues,
    newSavedAlbumData,
    releaseDisplayedProvenance,
    releaseIdentificationValues,
    updateReleaseMetadataRecord,
    type MetadataValues,
} from './metadata.ts';
import { hasEditionFirstMembership, LibraryError } from './store.ts';

function releaseFormatDescriptions(metadataValues: MetadataValues): string[] {
    const value = getDisplayedMetadataEntry(
        metadataValues,
        'formatDescriptions',
    )?.value;
    if (typeof value === 'string') return [value];
    return Array.isArray(value)
        ? value.filter((item): item is string => typeof item === 'string')
        : [];
}

function catalogReleaseResult(
    release: InferEntity<typeof CatalogReleaseEntity>,
): CatalogReleaseWithAssociation {
    return {
        id: release.id,
        title: release.title,
        status: release.status ?? null,
        date: release.date ?? null,
        country: release.country ?? null,
        formats: release.formats,
        vinylSizes: release.vinylSizes ?? [],
        vinylCount: release.vinylCount ?? null,
        lpCount: release.lpCount ?? null,
        mediaKnown: release.mediaKnown ?? false,
        classifications: release.classifications ?? [],
        formatDescriptions: releaseFormatDescriptions(release.metadataValues),
        discs: release.discs ?? null,
        trackCount: release.trackCount ?? null,
        packaging: release.packaging ?? null,
        disambiguation: release.disambiguation ?? null,
        barcode: release.barcode ?? null,
        labels: release.labels ?? null,
        releaseEvents: release.releaseEvents ?? null,
        quality: release.quality ?? null,
        uncertain: release.uncertain ?? true,
        editionId: release.editionId ?? null,
        standard: release.standard ?? false,
        metadataValues: release.metadataValues,
        sourceIds: release.sourceIds,
        metadataSources: releaseDisplayedProvenance(release),
    };
}

async function withDatabase<T>(
    work: (orm: MikroORM) => Promise<T>,
): Promise<T> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        return await work(orm);
    } finally {
        await orm.close();
    }
}

export async function listNamedEditions(id: string): Promise<{
    album: AlbumDetail | null;
    editions: NamedEdition[];
}> {
    return withDatabase(async (orm) => {
        const em = orm.em.fork();
        const album = await em.getRepository(AlbumEntity).findOne({ id });
        const editions = await em
            .getRepository(NamedEditionEntity)
            .find({ album: id }, { orderBy: { name: 'asc' } });
        return {
            album: album
                ? {
                      id: album.id,
                      title: album.title,
                      artist: album.artist,
                      year: album.year ?? null,
                      credits: album.credits,
                      catalogFormats: album.catalogFormats,
                      metadataValues: album.metadataValues,
                      sourceIds: album.sourceIds,
                      metadataSources: albumDisplayedProvenance(album),
                  }
                : null,
            editions: editions.map(
                ({
                    id,
                    name,
                    libraryFormats,
                    wishlistFormats,
                    catalogFormats,
                }) => ({
                    id,
                    name,
                    libraryFormats: libraryFormats ?? null,
                    wishlistFormats: wishlistFormats ?? null,
                    catalogFormats,
                }),
            ),
        };
    });
}

export async function createNamedEdition(
    id: string,
    change: {
        name: string;
        list: 'library' | 'wishlist';
        formats: OwnedFormat[];
    },
): Promise<NamedEdition> {
    const exists = await withDatabase(async (orm) =>
        Boolean(await orm.em.fork().getRepository(AlbumEntity).findOne({ id })),
    );
    const catalogAlbum = exists ? null : await getAlbum(id);
    try {
        return await withDatabase((orm) =>
            orm.em.fork().transactional(async (em) => {
                const albums = em.getRepository(AlbumEntity);
                let album = await albums.findOne({ id });
                if (!album && catalogAlbum) {
                    album = albums.create(newSavedAlbumData(catalogAlbum));
                    em.persist(album);
                }

                if (!album)
                    throw new LibraryError(
                        'This album changed. Please reload and try again.',
                        409,
                    );
                const editions = em.getRepository(NamedEditionEntity);
                const normalizedName = normalizeEditionName(change.name);
                if (await editions.findOne({ album: id, normalizedName })) {
                    throw new LibraryError(editionNameConflictMessage, 409);
                }

                const edition = editions.create({
                    id: randomUUID(),
                    album,
                    name: change.name,
                    normalizedName,
                    libraryFormats:
                        change.list === 'library' ? change.formats : null,
                    wishlistFormats:
                        change.list === 'wishlist' ? change.formats : null,
                    libraryDateAdded:
                        change.list === 'library'
                            ? new Date().toISOString()
                            : null,
                    wishlistDateAdded:
                        change.list === 'wishlist'
                            ? new Date().toISOString()
                            : null,
                    catalogFormats: [],
                });
                em.persist(edition);
                await em.flush();
                return {
                    id: edition.id,
                    name: edition.name,
                    libraryFormats: edition.libraryFormats ?? null,
                    wishlistFormats: edition.wishlistFormats ?? null,
                    catalogFormats: edition.catalogFormats,
                };
            }),
        );
    } catch (error) {
        if (error instanceof UniqueConstraintViolationException) {
            throw new LibraryError(editionNameConflictMessage, 409);
        }
        throw error;
    }
}

export type CatalogReleaseWithAssociation = CatalogRelease & {
    editionId: string | null;
    standard: boolean;
};

export async function listCatalogReleases(
    albumId: string,
    offset: number,
    refresh = false,
    token?: string,
): Promise<{
    releases: CatalogReleaseWithAssociation[];
    nextOffset: number | null;
    incomplete: boolean;
}> {
    const page = await browseReleases(albumId, offset, refresh);
    const exists = await withDatabase(async (orm) =>
        Boolean(
            await orm.em
                .fork()
                .getRepository(AlbumEntity)
                .findOne({ id: albumId }),
        ),
    );
    const catalogAlbum = exists ? null : await getAlbum(albumId);
    return withDatabase((orm) =>
        orm.em.fork().transactional(async (em) => {
            const albums = em.getRepository(AlbumEntity);
            let album = await albums.findOne({ id: albumId });
            if (!album && catalogAlbum) {
                album = albums.create(newSavedAlbumData(catalogAlbum));
                em.persist(album);
            }
            if (!album)
                throw new LibraryError(
                    'This album changed. Please reload and try again.',
                    409,
                );
            if (
                token &&
                !(await em.getRepository(AlbumRefreshProgressEntity).findOne({
                    album: albumId,
                    token,
                }))
            )
                throw new LibraryError(
                    'Refresh progress expired. Please start again.',
                    409,
                );
            const releases = em.getRepository(CatalogReleaseEntity);
            const editions = await em
                .getRepository(NamedEditionEntity)
                .find({ album: albumId });
            const result: CatalogReleaseWithAssociation[] = [];
            for (const release of page.releases) {
                let stored = await releases.findOne({
                    id: release.id,
                    album: albumId,
                });
                if (!stored) {
                    if (!release.title.trim()) continue;
                    let editionId: string | null = null;
                    let standard = false;
                    if (!release.uncertain) {
                        const releaseTitle = release.title.trim().toLowerCase();
                        const albumTitle = album.title.trim().toLowerCase();
                        if (releaseTitle === albumTitle) {
                            standard = true;
                        } else {
                            const suggested = editions.find((edition) =>
                                releaseTitle.includes(
                                    edition.normalizedName.trim().toLowerCase(),
                                ),
                            );
                            editionId = suggested?.id ?? null;
                        }
                    }
                    const metadataValues = mergeMetadataValues(
                        {},
                        {
                            title: release.title,
                            status: release.status ?? undefined,
                            date: release.date ?? undefined,
                            country: release.country ?? undefined,
                            formats:
                                release.formats.length > 0 ||
                                release.formatsKnown
                                    ? release.formats
                                    : undefined,
                            formatDescriptions:
                                release.formatDescriptions.length > 0
                                    ? release.formatDescriptions
                                    : undefined,
                            discs: release.discs ?? undefined,
                            trackCount: release.trackCount ?? undefined,
                            ...releaseIdentificationValues(release),
                        },
                        'musicbrainz',
                    );
                    stored = releases.create({
                        id: release.id,
                        title: release.title,
                        status: release.status,
                        date: release.date,
                        country: release.country,
                        formats: release.formats,
                        vinylSizes: release.vinylSizes,
                        vinylCount: release.vinylCount,
                        lpCount: release.lpCount,
                        mediaKnown: release.mediaKnown,
                        classifications: release.classifications,
                        discs: release.discs,
                        trackCount: release.trackCount,
                        tracklistFingerprint: release.tracklistFingerprint,
                        packaging: release.packaging,
                        disambiguation: release.disambiguation,
                        barcode: release.barcode,
                        labels: release.labels,
                        releaseEvents: release.releaseEvents,
                        quality: release.quality,
                        uncertain: release.uncertain,
                        album,
                        editionId,
                        standard,
                        metadataValues,
                        sourceIds: { musicbrainz: release.id },
                    });
                    em.persist(stored);
                } else if (refresh) {
                    const existingMusicBrainzFormats =
                        stored.metadataValues.formats?.musicbrainz;
                    const previousFormats = Array.isArray(
                        existingMusicBrainzFormats,
                    )
                        ? existingMusicBrainzFormats.filter(
                              (format): format is OwnedFormat =>
                                  format === 'vinyl' ||
                                  format === 'cd' ||
                                  format === 'digital' ||
                                  format === 'cassette',
                          )
                        : [];
                    const updatedFormats = release.formatsKnown
                        ? release.formats
                        : [
                              ...new Set([
                                  ...previousFormats,
                                  ...release.formats,
                              ]),
                          ];
                    updateReleaseMetadataRecord(
                        stored,
                        'musicbrainz',
                        release.id,
                        {
                            title: release.title.trim()
                                ? release.title
                                : undefined,
                            status: release.status ?? undefined,
                            date: release.date ?? undefined,
                            country: release.country ?? undefined,
                            formats:
                                release.formatsKnown ||
                                release.formats.length > 0
                                    ? updatedFormats
                                    : undefined,
                            formatDescriptions:
                                release.formatsKnown &&
                                release.formatDescriptions.length > 0
                                    ? release.formatDescriptions
                                    : undefined,
                            // Discs that list no tracks would not match the
                            // stored total and fingerprint, so a complete
                            // tracklist is kept until another replaces it.
                            discs:
                                release.tracklistFingerprint !== null ||
                                stored.tracklistFingerprint == null
                                    ? (release.discs ?? undefined)
                                    : undefined,
                            trackCount: release.trackCount ?? undefined,
                            packaging: release.packaging ?? undefined,
                            disambiguation: release.disambiguation ?? undefined,
                            barcode: release.barcode ?? undefined,
                            labels: release.labels ?? undefined,
                            releaseEvents: release.releaseEvents ?? undefined,
                            quality: release.quality ?? undefined,
                        },
                    );
                    if (release.tracklistFingerprint)
                        stored.tracklistFingerprint =
                            release.tracklistFingerprint;
                    if (release.mediaKnown) {
                        stored.vinylSizes = release.vinylSizes;
                        stored.vinylCount = release.vinylCount;
                        stored.lpCount = release.lpCount;
                        stored.mediaKnown = true;
                    }
                    if (release.classifications.length > 0)
                        stored.classifications = release.classifications;
                    if (release.status !== null)
                        stored.uncertain = release.uncertain;
                }
                result.push(catalogReleaseResult(stored));
            }
            await em.flush();
            const cached = await releases.find({ album: albumId });
            album.catalogFormats = [
                ...new Set(
                    cached
                        .filter((item) => item.standard)
                        .flatMap((item) => item.formats),
                ),
            ];
            for (const edition of editions) {
                edition.catalogFormats = [
                    ...new Set(
                        cached
                            .filter((item) => item.editionId === edition.id)
                            .flatMap((item) => item.formats),
                    ),
                ];
            }
            await em.flush();
            return {
                releases: result,
                nextOffset: page.nextOffset,
                incomplete: page.releases.some(
                    (release) => !release.formatsKnown || !release.title.trim(),
                ),
            };
        }),
    );
}

export async function listCachedCatalogReleases(
    albumId: string,
    offset: number,
): Promise<{
    releases: CatalogReleaseWithAssociation[];
    nextOffset: number | null;
    incomplete: boolean;
}> {
    return withDatabase(async (orm) => {
        const em = orm.em.fork();
        const stored = await em
            .getRepository(CatalogReleaseEntity)
            .find(
                { album: albumId },
                { orderBy: { title: 'asc' }, limit: 25, offset },
            );
        return {
            releases: stored.map(catalogReleaseResult),
            nextOffset: stored.length === 25 ? offset + 25 : null,
            incomplete: true,
        };
    });
}

export async function assignCatalogRelease(
    albumId: string,
    change: { releaseId: string; editionId: string | null; standard: boolean },
): Promise<CatalogReleaseWithAssociation> {
    return withDatabase((orm) =>
        orm.em.fork().transactional(async (em) => {
            const releases = em.getRepository(CatalogReleaseEntity);
            const release = await releases.findOne(
                { id: change.releaseId, album: albumId },
                { populate: ['album'] },
            );
            if (!release)
                throw new LibraryError(
                    'This release is not available for the album.',
                    404,
                );
            if (change.editionId !== null) {
                const edition = await em
                    .getRepository(NamedEditionEntity)
                    .findOne({ id: change.editionId, album: albumId });
                if (!edition)
                    throw new LibraryError(
                        'This edition no longer exists.',
                        404,
                    );
            }
            release.editionId = change.standard ? null : change.editionId;
            release.standard = change.standard;
            await em.flush();

            const all = await releases.find({ album: albumId });
            const album = await em
                .getRepository(AlbumEntity)
                .findOne({ id: albumId });
            if (!album)
                throw new LibraryError('This album no longer exists.', 404);
            album.catalogFormats = [
                ...new Set(
                    all
                        .filter((item) => item.standard)
                        .flatMap((item) => item.formats),
                ),
            ];
            const editions = em.getRepository(NamedEditionEntity);
            for (const edition of await editions.find({ album: albumId })) {
                edition.catalogFormats = [
                    ...new Set(
                        all
                            .filter((item) => item.editionId === edition.id)
                            .flatMap((item) => item.formats),
                    ),
                ];
            }
            await em.flush();
            return catalogReleaseResult(release);
        }),
    );
}

export async function updateNamedEdition(
    albumId: string,
    change:
        | { action: 'rename'; id: string; name: string }
        | {
              action: 'save';
              id: string;
              list: 'library' | 'wishlist';
              formats: OwnedFormat[];
              confirmRemoval?: boolean | undefined;
          }
        | {
              action: 'remove';
              id: string;
              list: 'library' | 'wishlist';
              confirmRemoval?: boolean | undefined;
          },
): Promise<NamedEdition | null> {
    try {
        return await withDatabase((orm) =>
            orm.em.fork().transactional(async (em) => {
                const editions = em.getRepository(NamedEditionEntity);
                const edition = await editions.findOne(
                    { id: change.id, album: albumId },
                    { populate: ['album'] },
                );
                if (!edition)
                    throw new LibraryError(
                        'This edition no longer exists.',
                        404,
                    );
                if (change.action === 'rename') {
                    const normalizedName = normalizeEditionName(change.name);
                    const existing = await editions.findOne({
                        album: albumId,
                        normalizedName,
                    });
                    if (existing && existing.id !== edition.id) {
                        throw new LibraryError(editionNameConflictMessage, 409);
                    }
                    edition.name = change.name;
                    edition.normalizedName = normalizedName;
                } else if (
                    change.action === 'remove' ||
                    (change.list === 'library' && change.formats.length === 0)
                ) {
                    if (
                        (change.list === 'library'
                            ? edition.libraryFormats
                            : edition.wishlistFormats) == null
                    )
                        throw new LibraryError(
                            change.action === 'save'
                                ? 'Choose at least one owned format.'
                                : 'This edition is not on that list.',
                            change.action === 'save' ? 400 : 404,
                        );
                    const named = await editions.find({ album: albumId });
                    const remainingNamed = named.some((item) =>
                        item.id === edition.id
                            ? (change.list === 'library'
                                  ? item.wishlistFormats
                                  : item.libraryFormats) != null
                            : item.libraryFormats != null ||
                              item.wishlistFormats != null,
                    );
                    const standard = await em
                        .getRepository(StandardEditionEntity)
                        .findOne({ album: albumId });
                    const wish = await em
                        .getRepository(WishlistEntryEntity)
                        .findOne({ album: albumId });
                    const hasNewEntry = await hasEditionFirstMembership(
                        em,
                        albumId,
                    );
                    if (!remainingNamed && !standard && !wish && !hasNewEntry) {
                        if (!change.confirmRemoval)
                            throw new LibraryError(
                                'Confirm removal of this album and its locally stored metadata and corrections. Cached artwork will remain.',
                                409,
                            );
                        em.remove(edition.album);
                        await em.flush();
                        return null;
                    }
                    if (change.list === 'library') {
                        edition.libraryFormats = null;
                        edition.libraryDateAdded = null;
                    } else {
                        edition.wishlistFormats = null;
                        edition.wishlistDateAdded = null;
                    }
                } else if (change.list === 'library') {
                    if (edition.libraryFormats == null)
                        edition.libraryDateAdded = new Date().toISOString();
                    edition.libraryFormats = change.formats;
                } else {
                    if (edition.wishlistFormats == null)
                        edition.wishlistDateAdded = new Date().toISOString();
                    edition.wishlistFormats = change.formats;
                }
                await em.flush();
                return {
                    id: edition.id,
                    name: edition.name,
                    libraryFormats: edition.libraryFormats ?? null,
                    wishlistFormats: edition.wishlistFormats ?? null,
                    catalogFormats: edition.catalogFormats,
                };
            }),
        );
    } catch (error) {
        if (error instanceof UniqueConstraintViolationException) {
            throw new LibraryError(editionNameConflictMessage, 409);
        }
        throw error;
    }
}
