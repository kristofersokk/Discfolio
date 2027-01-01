import { defineEntity, p } from '@mikro-orm/core';
import type { z } from 'zod';
import type {
    AlbumDetail,
    AlbumSearchPage,
} from '@/catalog/musicbrainz-albums';
import type { ArtistSearchPage } from '@/catalog/musicbrainz-artists';
import type { MetadataValues, SourceIdentifiers } from '@/library/metadata';
import type {
    ReleaseDisc,
    ReleaseEvent,
    ReleaseLabel,
    ReleaseQuality,
} from '@/library/release-details';
import type {
    artistCreditSchema,
    EditionKind,
    OwnedFormat,
} from '@/library/schemas';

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
                }[]
            >()
            .defaultRaw("'[]'"),
        uncertain: p.boolean().defaultRaw('1'),
        /** The derived Edition the Release belongs to; null until derived. */
        edition: () =>
            p
                .manyToOne(EditionEntity)
                .nullable()
                .deleteRule('set null')
                .updateRule('cascade'),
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
        /** The displayed barcode; empty when the Release has none, null while unknown. */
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

// MikroORM cuts a check at a comma followed by a space when it reads the
// database, so the lists of values in the checks below have no spaces.
export const EditionEntity = defineEntity({
    name: 'Edition',
    tableName: 'editions',
    checks: [
        {
            name: 'editions_kind_check',
            expression:
                "`kind` in ('standard','named','collector','expanded','unknown')",
        },
    ],
    properties: {
        id: p.string().primary(),
        album: () =>
            p
                .manyToOne(AlbumEntity)
                .deleteRule('cascade')
                .updateRule('cascade'),
        /**
         * Which derived group the Edition holds (see `edition-derivation`),
         * or `collector` for one the collector made, which derivation never
         * changes.
         */
        kind: p.string().$type<EditionKind>(),
        /**
         * The derived name, such as "Deluxe edition (18 tracks)"; for a
         * collector-made Edition, the collector's name.
         */
        name: p.string(),
        /** The collector's rename of a derived Edition, which wins over `name`. */
        correctedName: p.string().nullable(),
        /** The number of recordings on its tracklist; null for Unknown. */
        trackCount: p.integer().nullable(),
    },
});

/**
 * A collector's correction that moves a Release to another Edition than
 * the derived one (ADR 0002). Applied after every derivation.
 */
export const ReleaseMoveEntity = defineEntity({
    name: 'ReleaseMove',
    tableName: 'release_moves',
    properties: {
        release: () =>
            p
                .oneToOne(CatalogReleaseEntity)
                .primary()
                .deleteRule('cascade')
                .updateRule('cascade'),
        edition: () =>
            p
                .manyToOne(EditionEntity)
                .deleteRule('cascade')
                .updateRule('cascade'),
    },
});

export const CopyEntity = defineEntity({
    name: 'Copy',
    tableName: 'copies',
    checks: [
        {
            name: 'copies_format_check',
            expression:
                "`format` is null or `format` in ('vinyl','cd','digital','cassette')",
        },
        // A Copy has either a Release or a format, never both.
        {
            name: 'copies_release_without_format_check',
            expression: '`release_id` is null or `format` is null',
        },
        {
            name: 'copies_release_or_format_check',
            expression: '`release_id` is not null or `format` is not null',
        },
    ],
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
    checks: [
        {
            name: 'wishlist_selections_formats_check',
            expression:
                "json_valid(`formats`) and json_type(`formats`) = 'array'",
        },
        {
            name: 'wishlist_selections_release_with_edition_check',
            expression: '`release_id` is null or `edition_id` is not null',
        },
    ],
    uniques: [
        {
            name: 'wishlist_selections_album_wish_unique',
            properties: ['album'],
            where: '`edition_id` is null',
        },
    ],
    properties: {
        id: p.string().primary(),
        album: () =>
            p
                .manyToOne(AlbumEntity)
                .deleteRule('cascade')
                .updateRule('cascade'),
        /** Null for an Album wish, which is for any Edition. */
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
        credit: p.text().nullable(),
        license: p.string(),
        licenseUrl: p.string().nullable(),
        sourceUrl: p.string(),
    },
});

/** An Artist whose sources said that there is no accepted image. */
export const ArtistWithoutImageEntity = defineEntity({
    name: 'ArtistWithoutImage',
    tableName: 'artists_without_image',
    properties: {
        artistId: p.string().primary(),
        /** Whether an update or a refresh asks to look for one again. */
        due: p.boolean(),
    },
});

/** An Artist's description, or that there is none when it has no text. */
export const ArtistDescriptionEntity = defineEntity({
    name: 'ArtistDescription',
    tableName: 'artist_descriptions',
    properties: {
        artistId: p.string().primary(),
        text: p.text().nullable(),
        title: p.string().nullable(),
        url: p.string().nullable(),
        /** Whether an update or a refresh asks to fetch it again. */
        due: p.boolean(),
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
        album: () =>
            p
                .oneToOne(AlbumEntity)
                .primary()
                .deleteRule('cascade')
                .updateRule('cascade'),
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

/** An Artist with a complete discography, as the last load received them. */
export const ArtistDiscographyEntity = defineEntity({
    name: 'ArtistDiscography',
    tableName: 'artist_discographies',
    properties: {
        artistId: p.string().primary(),
        name: p.string(),
        disambiguation: p.string().nullable(),
        type: p.string().nullable(),
        country: p.string().nullable(),
        albums: p.json<AlbumDetail[]>(),
        ineligibleIds: p.json<string[]>(),
        pseudoOnlyIds: p.json<string[]>(),
        lostAlbums: p.boolean(),
        completedAt: p.string(),
    },
});
