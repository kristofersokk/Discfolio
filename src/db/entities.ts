import { defineEntity, p } from '@mikro-orm/core';
import type { z } from 'zod';
import type { AlbumSearchPage, ArtistSearchPage } from '@/catalog/musicbrainz';
import type { MetadataValues, SourceIdentifiers } from '@/library/metadata';
import type {
    ReleaseDisc,
    ReleaseEvent,
    ReleaseLabel,
    ReleaseQuality,
} from '@/library/release-details';
import type { artistCreditSchema, OwnedFormat } from '@/library/schemas';

export const AlbumEntity = defineEntity({
    name: 'SavedAlbum',
    tableName: 'saved_albums',
    properties: {
        id: p.string().primary(),
        title: p.string(),
        artist: p.string(),
        year: p.string().nullable(),
        credits: p.json<z.infer<typeof artistCreditSchema>[]>(),
        catalogFormats: p.json<OwnedFormat[]>().defaultRaw("'[]'"),
        metadataValues: p.json<MetadataValues>().defaultRaw("'{}'"),
        sourceIds: p.json<SourceIdentifiers>().defaultRaw("'{}'"),
    },
});

export const StandardEditionEntity = defineEntity({
    name: 'StandardEdition',
    tableName: 'standard_editions',
    properties: {
        album: () => p.oneToOne(AlbumEntity).primary().deleteRule('cascade'),
        formats: p.json<OwnedFormat[]>(),
        dateAdded: p.string().nullable(),
    },
});

export const WishlistEntryEntity = defineEntity({
    name: 'WishlistEntry',
    tableName: 'wishlist_entries',
    properties: {
        album: () => p.oneToOne(AlbumEntity).primary().deleteRule('cascade'),
        formats: p.json<OwnedFormat[]>(),
        dateAdded: p.string().nullable(),
    },
});

export const NamedEditionEntity = defineEntity({
    name: 'NamedEdition',
    tableName: 'named_editions',
    uniques: [{ properties: ['album', 'normalizedName'] }],
    properties: {
        id: p.string().primary(),
        album: () => p.manyToOne(AlbumEntity).deleteRule('cascade'),
        name: p.string(),
        normalizedName: p.string(),
        libraryFormats: p.json<OwnedFormat[]>().nullable(),
        wishlistFormats: p.json<OwnedFormat[]>().nullable(),
        libraryDateAdded: p.string().nullable(),
        wishlistDateAdded: p.string().nullable(),
        catalogFormats: p.json<OwnedFormat[]>().defaultRaw("'[]'"),
    },
});

export const CatalogReleaseEntity = defineEntity({
    name: 'CatalogRelease',
    tableName: 'catalog_releases',
    properties: {
        id: p.string().primary(),
        album: () =>
            p
                .manyToOne(AlbumEntity)
                .deleteRule('cascade')
                .updateRule('cascade'),
        title: p.string(),
        status: p.string().nullable(),
        date: p.string().nullable(),
        country: p.string().nullable(),
        formats: p.json<OwnedFormat[]>(),
        vinylSizes: p
            .json<('7-inch' | '10-inch' | '12-inch')[]>()
            .defaultRaw("'[]'"),
        vinylCount: p.integer().nullable(),
        lpCount: p.integer().nullable(),
        mediaKnown: p.boolean().defaultRaw('0'),
        classifications: p
            .json<
                {
                    name: 'Album' | 'EP' | 'Single';
                    appliesTo: 'release' | 'album-group';
                }[]
            >()
            .defaultRaw("'[]'"),
        uncertain: p.boolean().defaultRaw('1'),
        editionId: p.string().nullable(),
        standard: p.boolean().defaultRaw('0'),
        metadataValues: p.json<MetadataValues>().defaultRaw("'{}'"),
        sourceIds: p.json<SourceIdentifiers>().defaultRaw("'{}'"),
        /** The displayed discs; null while MusicBrainz lists no media. */
        discs: p.json<ReleaseDisc[]>().nullable(),
        /** The displayed total track count; null while unknown. */
        trackCount: p.integer().nullable(),
        /**
         * The sorted set of recording MBIDs on all discs, from MusicBrainz;
         * null while a disc lists no tracks, which an empty list is not.
         */
        tracklistFingerprint: p.json<string[]>().nullable(),
        /** The displayed Packaging, such as Gatefold Cover; null while unknown. */
        packaging: p.string().nullable(),
        /** The displayed disambiguation; null while the Release has none. */
        disambiguation: p.string().nullable(),
        /** The displayed barcode; null while unknown. */
        barcode: p.string().nullable(),
        /** The displayed labels with catalog numbers; null while unknown. */
        labels: p.json<ReleaseLabel[]>().nullable(),
        /** Every displayed release country and date; null while unknown. */
        releaseEvents: p.json<ReleaseEvent[]>().nullable(),
        /**
         * MusicBrainz's data quality: low, normal or high; null while unknown.
         * Read through `releaseQuality`, so another stored value is unknown.
         */
        quality: p.string().$type<ReleaseQuality>().nullable(),
    },
});

export const EditionEntity = defineEntity({
    name: 'Edition',
    tableName: 'editions',
    uniques: [{ properties: ['album', 'normalizedName'] }],
    properties: {
        id: p.string().primary(),
        album: () =>
            p
                .manyToOne(AlbumEntity)
                .deleteRule('cascade')
                .updateRule('cascade'),
        name: p.string().nullable(),
        normalizedName: p.string(),
        isStandard: p.boolean().defaultRaw('0'),
    },
});

export const CopyEntity = defineEntity({
    name: 'Copy',
    tableName: 'copies',
    properties: {
        id: p.string().primary(),
        album: () =>
            p
                .manyToOne(AlbumEntity)
                .deleteRule('cascade')
                .updateRule('cascade'),
        edition: () =>
            p
                .manyToOne(EditionEntity)
                .nullable()
                .deleteRule('restrict')
                .updateRule('cascade'),
        release: () =>
            p
                .manyToOne(CatalogReleaseEntity)
                .nullable()
                .deleteRule('restrict')
                .updateRule('cascade'),
        format: p.string().nullable(),
        dateAdded: p.string().nullable(),
    },
});

export const WishlistSelectionEntity = defineEntity({
    name: 'WishlistSelection',
    tableName: 'wishlist_selections',
    properties: {
        id: p.string().primary(),
        album: () =>
            p
                .manyToOne(AlbumEntity)
                .deleteRule('cascade')
                .updateRule('cascade'),
        edition: () =>
            p
                .manyToOne(EditionEntity)
                .nullable()
                .deleteRule('restrict')
                .updateRule('cascade'),
        release: () =>
            p
                .manyToOne(CatalogReleaseEntity)
                .nullable()
                .deleteRule('restrict')
                .updateRule('cascade'),
        formats: p.json<OwnedFormat[]>(),
        dateAdded: p.string().nullable(),
    },
});

export const CachedArtworkEntity = defineEntity({
    name: 'CachedArtwork',
    tableName: 'cached_artwork',
    properties: {
        source: p.string().primary(),
        contentType: p.string(),
        data: p.text(),
    },
});

export const CachedArtistImageEntity = defineEntity({
    name: 'CachedArtistImage',
    tableName: 'cached_artist_images',
    properties: {
        artistId: p.string().primary(),
        contentType: p.string(),
        data: p.text(),
        credit: p.text(),
        license: p.string(),
        licenseUrl: p.string(),
        sourceUrl: p.string(),
    },
});

export const SavedAlbumEligibilityEntity = defineEntity({
    name: 'SavedAlbumEligibility',
    tableName: 'saved_album_eligibility',
    properties: {
        album: () => p.oneToOne(AlbumEntity).primary().deleteRule('cascade'),
        eligible: p.boolean(),
    },
});

export const AlbumRefreshProgressEntity = defineEntity({
    name: 'AlbumRefreshProgress',
    tableName: 'album_refresh_progress',
    properties: {
        album: () => p.oneToOne(AlbumEntity).primary().deleteRule('cascade'),
        token: p.string(),
    },
});

export const ReleaseDiscoveryEntity = defineEntity({
    name: 'ReleaseDiscovery',
    tableName: 'release_discovery',
    properties: {
        albumId: p.string().primary(),
        completedAt: p.string().nullable(),
        token: p.string().nullable(),
        nextOffset: p.integer().nullable(),
        incomplete: p.boolean().defaultRaw('0'),
    },
});

export const CatalogSearchCacheEntity = defineEntity({
    name: 'CatalogSearchCache',
    tableName: 'catalog_search_cache',
    indexes: [{ properties: ['completedAt'] }],
    properties: {
        id: p.string().primary(),
        kind: p.string(),
        queryHash: p.string(),
        offset: p.integer(),
        page: p.json<AlbumSearchPage | ArtistSearchPage>(),
        completedAt: p.string(),
    },
});
