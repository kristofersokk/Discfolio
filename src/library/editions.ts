import type { InferEntity } from '@mikro-orm/core';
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
    EditionEntity,
} from '@/db/entities';
import { deriveEditions } from './edition-derivation.ts';
import {
    editionNames,
    ownedFormats,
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
        quality: releaseQuality(release.quality),
        uncertain: release.uncertain ?? true,
        editionId: release.edition?.id ?? null,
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

const editionOrder: Record<Edition['kind'], number> = {
    standard: 0,
    unknown: 1,
};

/** The Album's stored Editions, Standard first, with their Releases. */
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
                .map((edition) => {
                    const members = releases.filter(
                        (release) => release.edition?.id === edition.id,
                    );
                    const formats = new Set(
                        members.flatMap((release) => release.formats),
                    );
                    return {
                        id: edition.id,
                        kind: edition.kind,
                        name: editionNames[edition.kind],
                        formats: ownedFormats.filter((format) =>
                            formats.has(format),
                        ),
                        releaseIds: members.map((release) => release.id),
                    };
                })
                .sort((a, b) => editionOrder[a.kind] - editionOrder[b.kind]),
        };
    });
}

export type CatalogReleaseWithAssociation = CatalogRelease & {
    editionId: string | null;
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
            const pageReleases: InferEntity<typeof CatalogReleaseEntity>[] = [];
            for (const release of page.releases) {
                let stored = await releases.findOne({
                    id: release.id,
                    album: albumId,
                });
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
            return {
                releases: pageReleases.map(catalogReleaseResult),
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
