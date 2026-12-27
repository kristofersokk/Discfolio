import type { InferEntity } from '@mikro-orm/core';
import { randomUUID } from 'node:crypto';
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
    CopyEntity,
    EditionEntity,
    ReleaseMoveEntity,
    WishlistSelectionEntity,
} from '@/db/entities';
import type { EntityManager } from '@mikro-orm/sqlite';
import { deriveEditions, hiddenEditionIds } from './edition-derivation.ts';
import { editionFormats } from './selections.ts';
import {
    compareEditions,
    editionDisplayName,
    editionNameKey,
    type Edition,
    type OwnedFormat,
} from './schemas.ts';
import type { AlbumDetail } from '@/catalog/musicbrainz';
import {
    albumDisplayedProvenance,
    getDisplayedMetadataEntry,
    mergeMetadataValues,
    newSavedAlbumData,
    releaseDetailValues,
    releaseDisplayedProvenance,
    releaseIdentificationValues,
    updateReleaseMetadataRecord,
    type MetadataValues,
} from './metadata.ts';
import { releaseQuality } from './release-details.ts';
import { LibraryError } from './store.ts';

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

/** The IDs of the Album's Releases that a collector moved. */
async function movedReleaseIds(
    em: EntityManager,
    albumId: string,
): Promise<Set<string>> {
    const moves = await em
        .getRepository(ReleaseMoveEntity)
        .find({ edition: { album: albumId } });
    return new Set(moves.map((move) => move.release.id));
}

function catalogReleaseResult(
    release: InferEntity<typeof CatalogReleaseEntity>,
    moved: ReadonlySet<string>,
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
        quality: releaseQuality(release.quality),
        uncertain: release.uncertain ?? true,
        editionId: release.edition?.id ?? null,
        editionMoved: moved.has(release.id),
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

/**
 * The Album's stored Editions in order, with their Releases, without the
 * hidden ones (see `hiddenEditionIds`).
 */
export async function listEditions(id: string): Promise<{
    album: AlbumDetail | null;
    editions: Edition[];
}> {
    return withDatabase(async (orm) => {
        const em = orm.em.fork();
        const album = await em.getRepository(AlbumEntity).findOne({ id });
        const editions = await em
            .getRepository(EditionEntity)
            .find({ album: id }, { orderBy: { id: 'asc' } });
        const releases = await em
            .getRepository(CatalogReleaseEntity)
            .find({ album: id }, { orderBy: { id: 'asc' } });
        const moved = await movedReleaseIds(em, id);
        const hidden = await hiddenEditionIds(em, id);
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
            editions: editions
                .filter((edition) => !hidden.has(edition.id))
                .toSorted(compareEditions)
                .map((edition) => ({
                    id: edition.id,
                    kind: edition.kind,
                    name: editionDisplayName(edition),
                    derivedName: edition.name,
                    formats: editionFormats(releases, edition.id),
                    releaseIds: releases
                        .filter((release) => release.edition?.id === edition.id)
                        .map((release) => release.id),
                    movedReleaseIds: releases
                        .filter(
                            (release) =>
                                release.edition?.id === edition.id &&
                                moved.has(release.id),
                        )
                        .map((release) => release.id),
                })),
        };
    });
}

export type CatalogReleaseWithAssociation = CatalogRelease & {
    editionId: string | null;
    editionMoved: boolean;
};

/**
 * Browses a page of the Album's Releases, stores it and derives the Editions
 * again. A Release stored under another Album moves here with its cover when
 * MusicBrainz says that it belongs to this Album. Only that moves it, never a
 * list that lacks it, and one that belongs elsewhere stays there, so that two
 * Albums that both list a Release do not take it from each other. Copies and
 * wishes naming it stay in the old Album, and so does the collector's move of
 * it, which applies again if the Release comes back.
 */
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
            const pageReleases: InferEntity<typeof CatalogReleaseEntity>[] = [];
            const previousAlbumIds = new Set<string>();
            let unknownAlbum = false;
            for (const release of page.releases) {
                let stored = await releases.findOne({ id: release.id });
                if (stored && stored.album.id !== albumId) {
                    unknownAlbum ||= release.albumId === null;
                    if (release.albumId !== albumId) continue;
                    previousAlbumIds.add(stored.album.id);
                    stored.album = album;
                    stored.edition = null;
                }
                if (!stored) {
                    if (!release.title.trim()) continue;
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
                            ...releaseDetailValues(release),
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
                            ...releaseIdentificationValues(release),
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
                pageReleases.push(stored);
            }
            await em.flush();
            await deriveEditions(em, album);
            for (const id of previousAlbumIds)
                await deriveEditions(em, await albums.findOneOrFail({ id }));
            const moved = await movedReleaseIds(em, albumId);
            return {
                releases: pageReleases.map((release) =>
                    catalogReleaseResult(release, moved),
                ),
                nextOffset: page.nextOffset,
                incomplete:
                    page.incomplete ||
                    unknownAlbum ||
                    page.releases.some(
                        (release) =>
                            !release.formatsKnown || !release.title.trim(),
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
        const moved = await movedReleaseIds(em, albumId);
        return {
            releases: stored.map((release) =>
                catalogReleaseResult(release, moved),
            ),
            nextOffset: stored.length === 25 ? offset + 25 : null,
            incomplete: true,
        };
    });
}

/** The Album and Edition a correction names, or a 404 or 409 LibraryError. */
async function correctionTarget(
    em: EntityManager,
    albumId: string,
    editionId: string,
) {
    const album = await em.getRepository(AlbumEntity).findOne({ id: albumId });
    if (!album) throw new LibraryError('Album not found.', 404);
    const edition = await em
        .getRepository(EditionEntity)
        .findOne({ id: editionId, album: albumId });
    if (!edition)
        throw new LibraryError(
            'This Edition changed. Please reload and try again.',
            409,
        );
    return { album, edition };
}

/**
 * Moves a Release to another Edition of its Album, or with `editionId`
 * null undoes the move, and derives the Editions again (ADR 0002).
 */
export async function moveRelease(
    albumId: string,
    releaseId: string,
    editionId: string | null,
): Promise<Awaited<ReturnType<typeof listEditions>>> {
    await withDatabase((orm) =>
        orm.em.fork().transactional(async (em) => {
            const release = await em
                .getRepository(CatalogReleaseEntity)
                .findOne({ id: releaseId, album: albumId });
            if (!release) throw new LibraryError('Release not found.', 404);
            const moves = em.getRepository(ReleaseMoveEntity);
            const existing = await moves.findOne(
                { release: releaseId },
                { populate: ['edition'] },
            );
            let album = release.album;
            // A move made in another Album waits for the Release to return.
            const undone =
                editionId === null && existing?.edition.album.id === albumId;
            if (editionId === null) {
                if (existing && undone) em.remove(existing);
            } else {
                const target = await correctionTarget(em, albumId, editionId);
                album = target.album;
                if (existing) existing.edition = target.edition;
                else
                    em.persist(
                        moves.create({ release, edition: target.edition }),
                    );
            }
            await em.flush();
            await deriveEditions(em, album, undone ? releaseId : undefined);
        }),
    );
    return listEditions(albumId);
}

/**
 * Refuses a name another Edition of the Album already shows, compared
 * case-insensitively, with a 400 LibraryError. A hidden Edition with that
 * rename gives up the name: it is removed, so that the name is not there twice
 * when its Releases come back. A move into it that waits for its Release goes
 * with it, which is accepted. A hidden Edition with that derived name stays,
 * as derivation tells derived names apart.
 */
async function claimName(
    em: EntityManager,
    albumId: string,
    name: string,
    editionId?: string,
): Promise<void> {
    const others = await em
        .getRepository(EditionEntity)
        .find(
            editionId
                ? { album: albumId, id: { $ne: editionId } }
                : { album: albumId },
        );
    const hidden = await hiddenEditionIds(em, albumId);
    const sameName = others.filter(
        (other) =>
            editionNameKey(editionDisplayName(other)) === editionNameKey(name),
    );
    for (const other of sameName)
        if (hidden.has(other.id) && other.correctedName != null)
            em.remove(other);
    const taken = sameName.find((other) => !hidden.has(other.id));
    if (taken)
        throw new LibraryError(
            `Another Edition is already called ${editionDisplayName(taken)}. Choose a different name.`,
            400,
        );
}

/**
 * Makes a collector-made Edition with the name and moves the Release into
 * it, then derives the Editions again. Derivation never matches, renames
 * or removes such an Edition (ADR 0002).
 */
export async function makeEdition(
    albumId: string,
    releaseId: string,
    name: string,
): Promise<Awaited<ReturnType<typeof listEditions>>> {
    await withDatabase((orm) =>
        orm.em.fork().transactional(async (em) => {
            const release = await em
                .getRepository(CatalogReleaseEntity)
                .findOne({ id: releaseId, album: albumId });
            if (!release) throw new LibraryError('Release not found.', 404);
            await claimName(em, albumId, name);
            const edition = em.create(EditionEntity, {
                id: randomUUID(),
                album: release.album,
                kind: 'collector',
                name,
                trackCount: null,
            });
            const moves = em.getRepository(ReleaseMoveEntity);
            const existing = await moves.findOne({ release: releaseId });
            if (existing) existing.edition = edition;
            else em.persist(moves.create({ release, edition }));
            await em.flush();
            await deriveEditions(em, release.album);
        }),
    );
    return listEditions(albumId);
}

/**
 * Deletes a collector-made Edition. Refused while a Release, Copy or wish
 * uses it, and for a derived Edition, which derivation keeps or removes. A
 * move into it of a Release that is in another Album now does not count.
 * Derives the Editions again, as a derived name may use the free name.
 */
export async function deleteEdition(
    albumId: string,
    editionId: string,
): Promise<Awaited<ReturnType<typeof listEditions>>> {
    await withDatabase((orm) =>
        orm.em.fork().transactional(async (em) => {
            const { album, edition } = await correctionTarget(
                em,
                albumId,
                editionId,
            );
            if (edition.kind !== 'collector')
                throw new LibraryError(
                    'Only an Edition you made can be deleted.',
                    400,
                );
            const name = editionDisplayName(edition);
            if (
                (await em
                    .getRepository(CatalogReleaseEntity)
                    .count({ edition })) ||
                (await em
                    .getRepository(ReleaseMoveEntity)
                    .count({ edition, release: { album: albumId } }))
            )
                throw new LibraryError(
                    `${name} has Releases. Move its Releases out first.`,
                    409,
                );
            if (
                (await em.getRepository(CopyEntity).count({ edition })) ||
                (await em
                    .getRepository(WishlistSelectionEntity)
                    .count({ edition }))
            )
                throw new LibraryError(
                    `${name} is in your Library or Wishlist. Remove it there first.`,
                    409,
                );
            em.remove(edition);
            await em.flush();
            await deriveEditions(em, album);
        }),
    );
    return listEditions(albumId);
}

/**
 * Renames an Edition, or with `name` null undoes the rename. The derived
 * name stays stored apart, so derivation and identity keep using it. A
 * name equal to the derived one removes the rename; one another Edition
 * of the Album already shows is refused. A collector-made Edition takes
 * the new name itself, and undoing leaves it unchanged. Derives the
 * Editions again, so that derived names stay apart from the collector's.
 */
export async function renameEdition(
    albumId: string,
    editionId: string,
    name: string | null,
): Promise<Awaited<ReturnType<typeof listEditions>>> {
    await withDatabase((orm) =>
        orm.em.fork().transactional(async (em) => {
            const { album, edition } = await correctionTarget(
                em,
                albumId,
                editionId,
            );
            if (name !== null) await claimName(em, albumId, name, editionId);
            // A collector-made Edition's name is the collector's already, so
            // a rename replaces it and there is no derived name to restore.
            if (edition.kind === 'collector') {
                if (name !== null) edition.name = name;
            } else
                edition.correctedName =
                    name === null || name === edition.name ? null : name;
            await em.flush();
            await deriveEditions(em, album);
        }),
    );
    return listEditions(albumId);
}
