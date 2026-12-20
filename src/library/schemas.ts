import { z } from 'zod';
import { albumIdSchema } from '../catalog/schemas.ts';

export const ownedFormatSchema = z.enum(['vinyl', 'cd', 'digital', 'cassette']);
export type OwnedFormat = z.infer<typeof ownedFormatSchema>;
export const ownedFormats = ownedFormatSchema.options;

export const formatLabels: Record<OwnedFormat, string> = {
    vinyl: 'Vinyl/LP',
    cd: 'CD',
    digital: 'Digital',
    cassette: 'Cassette',
};

export const editionNameSchema = z
    .string()
    .trim()
    .min(1, 'Enter an edition name.')
    .max(200);
export const editionNameConflictMessage =
    'An edition with this name already exists.';
export function normalizeEditionName(name: string): string {
    return Array.from(name.toLowerCase(), (character) => {
        const folded = character.toUpperCase().toLowerCase();
        return Array.from(folded).length > 1 ||
            new RegExp(`^${RegExp.escape(character)}$`, 'iu').test(folded)
            ? folded
            : character;
    }).join('');
}
export const namedEditionSchema = z.object({
    id: z.uuid(),
    name: editionNameSchema,
    libraryFormats: z.array(ownedFormatSchema).nullable(),
    wishlistFormats: z.array(ownedFormatSchema).nullable(),
    catalogFormats: z.array(ownedFormatSchema).default([]),
});
export type NamedEdition = z.infer<typeof namedEditionSchema>;

export const refreshCursorSchema = z.discriminatedUnion('phase', [
    z.object({
        phase: z.literal('album-artwork'),
        token: z.uuid(),
        incomplete: z.boolean(),
    }),
    z.object({
        phase: z.literal('releases'),
        token: z.uuid(),
        offset: z.number().int().nonnegative().safe(),
        incomplete: z.boolean(),
    }),
    z.object({
        phase: z.literal('eligibility'),
        token: z.uuid(),
        offset: z.number().int().nonnegative().safe(),
        sawPseudo: z.boolean(),
        unknown: z.boolean(),
        incomplete: z.boolean(),
    }),
    z.object({
        phase: z.literal('artwork'),
        token: z.uuid(),
        after: z.union([z.literal('group'), z.uuid()]).nullable(),
        processed: z.number().int().nonnegative().safe(),
        incomplete: z.boolean(),
    }),
]);
export type RefreshCursor = z.infer<typeof refreshCursorSchema>;

const editionFormatsSchema = z
    .array(ownedFormatSchema)
    .max(4)
    .refine(
        (formats) => new Set(formats).size === formats.length,
        'Select each format only once.',
    );

export const editionChangeSchema = z
    .discriminatedUnion('action', [
        z.object({
            action: z.literal('create'),
            name: editionNameSchema,
            list: z.enum(['library', 'wishlist']),
            formats: editionFormatsSchema,
        }),
        z.object({
            action: z.literal('save'),
            id: z.uuid(),
            list: z.enum(['library', 'wishlist']),
            formats: editionFormatsSchema,
            confirmRemoval: z.boolean().optional(),
        }),
        z.object({
            action: z.literal('rename'),
            id: z.uuid(),
            name: editionNameSchema,
        }),
        z.object({
            action: z.literal('remove'),
            id: z.uuid(),
            list: z.enum(['library', 'wishlist']),
            confirmRemoval: z.boolean().optional(),
        }),
        z.object({
            action: z.literal('assign-release'),
            releaseId: z.uuid(),
            editionId: z.uuid().nullable(),
            standard: z.boolean(),
        }),
    ])
    .refine(
        (value) =>
            value.action !== 'create' ||
            value.list !== 'library' ||
            value.formats.length > 0,
        {
            message: 'Choose at least one owned format.',
        },
    );

export const artistCreditSchema = z.object({
    id: albumIdSchema.nullable(),
    name: z.string(),
    joinPhrase: z.string(),
});

const metadataSourceSchema = z.enum([
    'musicbrainz',
    'discogs',
    'user',
    'locally-inferred',
    'unknown',
]);
export const metadataProvenanceSchema = z.record(
    z.string(),
    metadataSourceSchema,
);
export const metadataValuesSchema = z.record(
    z.string(),
    z.partialRecord(metadataSourceSchema, z.json()),
);
export const sourceIdentifiersSchema = z.partialRecord(
    metadataSourceSchema,
    z.string(),
);

export const albumMetadataSchema = z.object({
    id: albumIdSchema,
    title: z.string(),
    artist: z.string(),
    year: z.string().nullable(),
    credits: z.array(artistCreditSchema),
    metadataSources: metadataProvenanceSchema.optional(),
    metadataValues: metadataValuesSchema.optional(),
    sourceIds: sourceIdentifiersSchema.optional(),
});

export const editionSelectionsChangeSchema = z
    .object({
        list: z.enum(['library', 'wishlist']),
        confirmRemoval: z.boolean().optional(),
        removeReleaseIds: z.array(z.uuid()).max(500).default([]),
        selections: z
            .array(
                z.object({
                    name: editionNameSchema.nullable(),
                    formats: editionFormatsSchema.nullable(),
                    releaseIds: z.array(z.uuid()).max(500).default([]),
                    removeWish: z.boolean().optional(),
                    removeWishReleaseIds: z
                        .array(z.uuid())
                        .max(500)
                        .default([]),
                }),
            )
            .max(100),
        album: albumMetadataSchema.optional(),
    })
    .superRefine((value, context) => {
        const names = new Set<string>();
        for (const selection of value.selections) {
            const name = selection.name
                ? normalizeEditionName(selection.name)
                : '';
            if (names.has(name)) {
                context.addIssue({
                    code: 'custom',
                    message: 'Select each Edition only once.',
                });
            }
            names.add(name);
            if (
                selection.removeWishReleaseIds.some(
                    (id) => !selection.releaseIds.includes(id),
                ) ||
                (selection.removeWish && selection.formats === null)
            )
                context.addIssue({
                    code: 'custom',
                    message: 'Remove only wishes matching selected entries.',
                });
            if (selection.formats === null && selection.releaseIds.length === 0)
                context.addIssue({
                    code: 'custom',
                    message: 'Choose an unspecified or exact Release.',
                });
            if (
                value.list === 'library' &&
                selection.formats !== null &&
                selection.formats.length === 0
            ) {
                context.addIssue({
                    code: 'custom',
                    message:
                        'Choose at least one owned format for each Edition.',
                });
            }
        }
        const releases = value.selections.flatMap((item) => item.releaseIds);
        if (new Set(releases).size !== releases.length)
            context.addIssue({
                code: 'custom',
                message: 'Select each Release only once.',
            });
        if (value.removeReleaseIds.some((id) => releases.includes(id)))
            context.addIssue({
                code: 'custom',
                message: 'A Release cannot be added and removed together.',
            });
    });

export const scopedCollectionRemovalSchema = z.strictObject({
    list: z.enum(['library', 'wishlist']),
    edition: editionNameSchema.nullable().optional(),
    confirmRemoval: z.boolean().optional(),
});

export const editionSelectionsResponseSchema = z.object({
    hasLibrary: z.boolean(),
    hasWishlist: z.boolean(),
    libraryReleaseIds: z.array(z.uuid()).default([]),
    libraryReleaseCopyCounts: z
        .array(
            z.object({
                releaseId: z.uuid(),
                count: z.number().int().positive(),
            }),
        )
        .default([]),
    wishlistReleaseIds: z.array(z.uuid()).default([]),
    editions: z.array(
        z.object({
            id: albumIdSchema,
            name: editionNameSchema.nullable(),
            libraryFormats: z.array(ownedFormatSchema).nullable(),
            wishlistFormats: z.array(ownedFormatSchema).nullable(),
            libraryCopyCount: z.number().int().nonnegative(),
            libraryCount: z.number().int().nonnegative().default(0),
            wishlistCount: z.number().int().nonnegative().default(0),
        }),
    ),
});
export type EditionSelection = z.infer<
    typeof editionSelectionsResponseSchema
>['editions'][number];

export const catalogReleaseSchema = z.object({
    id: z.uuid(),
    title: z.string(),
    status: z.string().nullable(),
    date: z.string().nullable(),
    country: z.string().nullable(),
    formats: z.array(ownedFormatSchema),
    vinylSizes: z.array(z.enum(['7-inch', '10-inch', '12-inch'])).default([]),
    vinylCount: z.number().int().positive().nullable().default(null),
    lpCount: z.number().int().positive().nullable().default(null),
    mediaKnown: z.boolean().default(false),
    classifications: z
        .array(
            z.object({
                name: z.enum(['Album', 'EP', 'Single']),
                appliesTo: z.enum(['release', 'album-group']),
            }),
        )
        .default([]),
    formatDescriptions: z.array(z.string()).default([]),
    uncertain: z.boolean(),
    editionId: z.uuid().nullable(),
    standard: z.boolean(),
    metadataSources: metadataProvenanceSchema.optional(),
    metadataValues: metadataValuesSchema.optional(),
    sourceIds: sourceIdentifiersSchema.optional(),
});
export type CatalogRelease = z.infer<typeof catalogReleaseSchema>;

export const catalogReleasePageSchema = z.object({
    releases: z.array(catalogReleaseSchema),
    nextOffset: z.number().int().nonnegative().nullable(),
    incomplete: z.boolean().default(false),
    fresh: z.boolean().default(false),
    discoveryToken: z.uuid().nullable().optional(),
});

export const discogsReleasePreviewSchema = z.object({
    id: z.string().regex(/^\d+$/u),
    title: z.string(),
    artists: z.array(z.string()),
    labels: z.array(
        z.object({
            name: z.string(),
            catalogNumber: z.string().nullable(),
        }),
    ),
    country: z.string().nullable(),
    date: z.string().nullable(),
    formats: z.array(
        z.object({
            name: z.string(),
            quantity: z.string().nullable(),
            descriptions: z.array(z.string()),
        }),
    ),
    identifiers: z.array(
        z.object({
            type: z.string(),
            value: z.string(),
            description: z.string().nullable(),
        }),
    ),
    notes: z.string().nullable(),
    resourceUrl: z.url(),
});

const discogsCatalogStatusSchema = z.enum([
    'available',
    'missing-credentials',
    'authentication',
    'permission',
    'not-found',
    'malformed-response',
    'rate-limit',
    'timeout',
    'provider-failure',
]);

export const discogsReleaseDiscoveryPageSchema = z.object({
    results: z.array(discogsReleasePreviewSchema),
    pagination: z.object({
        page: z.number().int().positive(),
        items: z.number().int().nonnegative(),
        nextPage: z.number().int().positive().nullable(),
        nextUrl: z.url().nullable(),
        capped: z.boolean(),
    }),
    status: discogsCatalogStatusSchema,
    message: z.string().nullable(),
    incomplete: z.boolean(),
});
export type DiscogsReleaseDiscoveryPage = z.infer<
    typeof discogsReleaseDiscoveryPageSchema
>;

export const musicBrainzDiscogsLinksSchema = z.object({
    releaseIds: z.array(z.string().regex(/^\d+$/u)),
    ambiguous: z.boolean(),
    releases: z.array(discogsReleasePreviewSchema),
    status: discogsCatalogStatusSchema,
    message: z.string().nullable(),
    incomplete: z.boolean(),
});
export type MusicBrainzDiscogsLinks = z.infer<
    typeof musicBrainzDiscogsLinksSchema
>;

export const namedEditionsResponseSchema = z.object({
    album: albumMetadataSchema.nullable(),
    editions: z.array(namedEditionSchema),
});

export const savedAlbumSchema = albumMetadataSchema.extend({
    formats: z.array(ownedFormatSchema),
    hasUnknownFormat: z.boolean().default(false),
    dateAdded: z.string().nullable().optional(),
    editionId: z.uuid().optional(),
    editionName: editionNameSchema.optional(),
});

export type SavedAlbum = z.infer<typeof savedAlbumSchema>;

export const wishedAlbumSchema = albumMetadataSchema.extend({
    formats: z.array(ownedFormatSchema),
    dateAdded: z.string().nullable().optional(),
    editionId: z.uuid().optional(),
    editionName: editionNameSchema.optional(),
});

export type WishedAlbum = z.infer<typeof wishedAlbumSchema>;

export const libraryChangeSchema = z
    .object({
        mode: z.enum(['add', 'replace']),
        formats: z.array(ownedFormatSchema).max(4),
        confirmRemoval: z.boolean().optional(),
    })
    .refine((value) => new Set(value.formats).size === value.formats.length, {
        message: 'Select each format only once.',
    })
    .refine((value) => value.mode !== 'add' || value.formats.length > 0, {
        message: 'Choose at least one owned format.',
    });

export const wishlistChangeSchema = z.discriminatedUnion('action', [
    z.object({
        action: z.literal('save'),
        formats: z
            .array(ownedFormatSchema)
            .max(4)
            .refine((formats) => new Set(formats).size === formats.length, {
                message: 'Select each format only once.',
            }),
    }),
    z.object({
        action: z.literal('remove'),
        confirmRemoval: z.boolean().optional(),
    }),
]);
