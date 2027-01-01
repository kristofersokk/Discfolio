import { z } from 'zod';
import { albumIdSchema } from '@/catalog/schemas';
import { catalogSources, metadataSources } from '@/library/metadata';
import type { OutdatedCode } from '@/library/store';
import {
    releaseDiscSchema,
    releaseEventSchema,
    releaseLabelSchema,
    releaseQualitySchema,
} from '@/library/release-details';

export const ownedFormatSchema = z.enum(['vinyl', 'cd', 'digital', 'cassette']);
export type OwnedFormat = z.infer<typeof ownedFormatSchema>;
export const ownedFormats = ownedFormatSchema.options;

export const formatLabels: Record<OwnedFormat, string> = {
    vinyl: 'Vinyl/LP',
    cd: 'CD',
    digital: 'Digital',
    cassette: 'Cassette',
};

export const editionKindSchema = z.enum([
    'standard',
    'named',
    'collector',
    'expanded',
    'unknown',
]);
/**
 * Which group an Edition holds: the Standard edition, an Edition named by
 * a keyword, an Expanded edition that adds tracks to the Standard one, or
 * the single Unknown edition of an Album, all derived (ADR 0005); or an
 * Edition the collector made and named, a correction that derivation never
 * changes (ADR 0002).
 */
export type EditionKind = z.infer<typeof editionKindSchema>;
export const standardEditionName = 'Standard edition';
export const unknownEditionName = 'Unknown edition';

/** What orders an Edition among an Album's Editions. */
type OrderedEdition = {
    kind: EditionKind;
    name: string;
    correctedName?: string | null | undefined;
    trackCount?: number | null | undefined;
};

const kindOrder: Record<EditionKind, number> = {
    standard: 0,
    named: 1,
    collector: 2,
    expanded: 3,
    unknown: 4,
};

/**
 * Orders Editions as Standard, named Editions alphabetically, collector-made
 * Editions alphabetically, Expanded editions by track count, then Unknown. A renamed Edition keeps its
 * derived kind and sorts by its new name.
 */
export function compareEditions(a: OrderedEdition, b: OrderedEdition): number {
    return (
        kindOrder[a.kind] - kindOrder[b.kind] ||
        (a.kind === 'expanded'
            ? (a.trackCount ?? 0) - (b.trackCount ?? 0)
            : 0) ||
        editionDisplayName(a).localeCompare(editionDisplayName(b), 'en', {
            numeric: true,
        })
    );
}

/** The name an Edition shows: the collector's, else the derived one. */
export function editionDisplayName(edition: {
    name: string;
    correctedName?: string | null | undefined;
}): string {
    return edition.correctedName ?? edition.name;
}

/** An Edition name as compared with others: the case does not matter. */
export function editionNameKey(name: string): string {
    return name.toLocaleLowerCase('en');
}

export const editionSchema = z.object({
    id: z.uuid(),
    kind: editionKindSchema,
    /** The shown name: the collector's rename, else the derived name. */
    name: z.string(),
    /** The derived name; differs from `name` when the Edition was renamed. */
    derivedName: z.string(),
    /** The Formats the Edition's Releases come in. */
    formats: z.array(ownedFormatSchema),
    releaseIds: z.array(z.uuid()),
    /** The Releases a collector moved into this Edition. */
    movedReleaseIds: z.array(z.uuid()),
});
export type Edition = z.infer<typeof editionSchema>;

const refreshGaps = {
    /** Whether the refresh could not update everything so far. */
    incomplete: z.boolean(),
    /** Whether a retry may fix some of that, such as a cover that failed. */
    retryable: z.boolean(),
};

export const refreshCursorSchema = z.discriminatedUnion('phase', [
    z.object({
        phase: z.literal('album-artwork'),
        token: z.uuid(),
        ...refreshGaps,
    }),
    z.object({
        phase: z.literal('releases'),
        token: z.uuid(),
        offset: z.number().int().nonnegative().safe(),
        ...refreshGaps,
    }),
    z.object({
        phase: z.literal('eligibility'),
        token: z.uuid(),
        offset: z.number().int().nonnegative().safe(),
        sawPseudo: z.boolean(),
        unknown: z.boolean(),
        ...refreshGaps,
    }),
    z.object({
        phase: z.literal('artwork'),
        token: z.uuid(),
        after: z.union([z.literal('group'), z.uuid()]).nullable(),
        processed: z.number().int().nonnegative().safe(),
        ...refreshGaps,
    }),
]);
export type RefreshCursor = z.infer<typeof refreshCursorSchema>;

/** What a step of a refresh answers; `next` is null after the last one. */
export const refreshResultSchema = z.object({
    ...refreshGaps,
    next: refreshCursorSchema.nullable(),
});
export type RefreshResult = z.infer<typeof refreshResultSchema>;

const editionFormatsSchema = z
    .array(ownedFormatSchema)
    .max(4)
    .refine(
        (formats) => new Set(formats).size === formats.length,
        'Select each format only once.',
    );

export const artistCreditSchema = z.object({
    id: albumIdSchema.nullable(),
    name: z.string(),
    joinPhrase: z.string(),
});

const catalogSourceSchema = z.enum(catalogSources);
const metadataSourceSchema = z.enum(metadataSources);
export const metadataProvenanceSchema = z.record(
    z.string(),
    metadataSourceSchema,
);
export const metadataValuesSchema = z.record(
    z.string(),
    z.partialRecord(metadataSourceSchema, z.json()),
);
export const sourceIdentifiersSchema = z.partialRecord(
    catalogSourceSchema,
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

const draftEditionSchema = z.object({ id: z.uuid(), kind: editionKindSchema });
type DraftEdition = z.infer<typeof draftEditionSchema>;

/**
 * Whether both are the same Editions with the same kinds, in any order. A
 * whole-Edition Copy or wish follows the kind, so a draft made from others
 * could put it back on the wrong Edition. Names do not matter.
 */
function sameEditions(
    one: readonly DraftEdition[],
    other: readonly DraftEdition[],
): boolean {
    const kinds = new Map(one.map(({ id, kind }) => [id, kind]));
    return (
        one.length === other.length &&
        other.every(({ id, kind }) => kinds.get(id) === kind)
    );
}

/** What the Library dialog's draft was made from. */
const madeFromSchema = z.object({
    /** The shown Editions, none for an Album that had none. */
    editions: z.array(draftEditionSchema).max(500),
    /** The Album's Copies and wishes. */
    entryIds: z.array(z.uuid()),
});
type MadeFrom = z.infer<typeof madeFromSchema>;

/** What of the Album is no longer as it was for the draft, or null. */
export function changedSince(
    madeFrom: MadeFrom,
    current: MadeFrom,
): OutdatedCode | null {
    if (!sameEditions(madeFrom.editions, current.editions))
        return 'editions-changed';
    return new Set(madeFrom.entryIds).symmetricDifference(
        new Set(current.entryIds),
    ).size
        ? 'selections-changed'
        : null;
}

/**
 * The Copies that the collector confirmed to remove, none when nothing was
 * asked. A change that would remove others is refused.
 */
const confirmedCopyIdsSchema = z.array(z.uuid()).default([]);

/** A wish is saved and removed by its target instead (see `wishSaveSchema`). */
const libraryOnlySchema = z.literal('library');

export const editionSelectionsChangeSchema = z
    .object({
        list: libraryOnlySchema,
        confirmedCopyIds: confirmedCopyIdsSchema,
        removeReleaseIds: z.array(z.uuid()).max(500).default([]),
        // The save is refused when this is not the current state.
        madeFrom: madeFromSchema,
        selections: z
            .array(
                z.object({
                    // Null is the Album's Unknown edition, which saving
                    // creates while the Album has no Editions yet; an Album
                    // with Editions but no Unknown one refuses null.
                    editionId: z.uuid().nullable(),
                    formats: editionFormatsSchema.nullable(),
                    releaseIds: z.array(z.uuid()).max(500).default([]),
                    removeWish: z.boolean().optional(),
                    // Only removes their wishes, and adds no Copy.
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
        const editionIds = new Set<string | null>();
        for (const selection of value.selections) {
            if (editionIds.has(selection.editionId)) {
                context.addIssue({
                    code: 'custom',
                    message: 'Select each Edition only once.',
                });
            }
            editionIds.add(selection.editionId);
            if (selection.removeWish && selection.formats === null)
                context.addIssue({
                    code: 'custom',
                    message: 'Remove only wishes matching selected entries.',
                });
            if (
                selection.formats === null &&
                selection.releaseIds.length === 0 &&
                selection.removeWishReleaseIds.length === 0
            )
                context.addIssue({
                    code: 'custom',
                    message: 'Choose an unspecified or exact Release.',
                });
            if (selection.formats !== null && selection.formats.length === 0) {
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

/**
 * A Release row's change to one exact Release: it adds the Release to the
 * Library and leaves every other selection as it is saved. Removing it is a
 * step in the Library dialog, so a row cannot.
 */
export const releaseCollectionChangeSchema = z.strictObject({
    list: libraryOnlySchema,
    action: z.literal('add'),
    releaseId: z.uuid(),
    album: albumMetadataSchema.optional(),
});

/**
 * The Release whose Copies and wish are moved to the Album that lists it now,
 * from the one that listed it before (see `moveReleaseEntries`).
 */
export const releaseEntriesMoveSchema = z.strictObject({ releaseId: z.uuid() });

export const scopedCollectionRemovalSchema = z.strictObject({
    list: libraryOnlySchema,
    editionId: z.uuid().optional(),
    confirmedCopyIds: confirmedCopyIdsSchema,
});

const albumWishTargetSchema = z.strictObject({ type: z.literal('album') });
/**
 * The Edition as the page shows it. A whole-Edition wish follows the kind, so
 * an Edition that has another kind now is not the one that was meant.
 */
const editionWishTargetSchema = z.strictObject({
    type: z.literal('edition'),
    // Null is the Unknown edition that an Album without Editions shows, which
    // saving the wish creates.
    editionId: z.uuid().nullable(),
    kind: editionKindSchema,
});
const releaseWishTargetSchema = z.strictObject({
    type: z.literal('release'),
    releaseId: z.uuid(),
});

/** What a wish is for. A saved or removed wish names this one target. */
const wishTargetSchema = z.discriminatedUnion('type', [
    albumWishTargetSchema,
    editionWishTargetSchema,
    releaseWishTargetSchema,
]);
export type WishTarget = z.infer<typeof wishTargetSchema>;

/**
 * Saves the wish for a target, new or existing. No Format means any; a wish
 * for a Release has none, as the Release has its own.
 */
export const wishSaveSchema = z.union([
    z.strictObject({
        target: z.discriminatedUnion('type', [
            albumWishTargetSchema,
            editionWishTargetSchema,
        ]),
        formats: editionFormatsSchema,
        /** Saves the Album with its first entry. */
        album: albumMetadataSchema.optional(),
    }),
    z.strictObject({
        target: releaseWishTargetSchema,
        album: albumMetadataSchema.optional(),
    }),
]);

/**
 * Wishes to remove: the one for a target, or those of the named ones that the
 * named Copies still fulfil (see `removeFulfilledWishes`).
 */
export const wishRemovalSchema = z.union([
    z.strictObject({ target: wishTargetSchema }),
    z.strictObject({
        fulfilled: z.strictObject({
            copyIds: z.array(z.uuid()).min(1),
            wishIds: z.array(z.uuid()).min(1),
        }),
    }),
]);

/** A wish that new Copies fulfil, as its offer to remove it names it. */
const fulfilledWishSchema = z.object({
    id: z.uuid(),
    /** Null for the Album wish, which is for any Edition. */
    editionName: z.string().nullable(),
    /** None means any. */
    formats: z.array(ownedFormatSchema),
});
export type FulfilledWish = z.infer<typeof fulfilledWishSchema>;

const albumLinkSchema = z.object({ id: albumIdSchema, title: z.string() });
export type AlbumLink = z.infer<typeof albumLinkSchema>;

export const editionSelectionsResponseSchema = z.object({
    hasLibrary: z.boolean(),
    /** Whether the Album, an Edition or a Release of it is wished for. */
    hasWishlist: z.boolean(),
    /** The Formats of the Album wish, none for any; null without that wish. */
    albumWishFormats: z.array(ownedFormatSchema).nullable().default(null),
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
    /** Each of the Album's Copies and wishes, with the Release it names. */
    entries: z
        .array(z.object({ id: z.uuid(), releaseId: z.uuid().nullable() }))
        .default([]),
    /**
     * Only in the answer to a change that added Copies: those that fulfil
     * wishes, and these wishes, or null for none.
     */
    fulfilled: z
        .object({
            copyIds: z.array(z.uuid()),
            wishes: z.array(fulfilledWishSchema),
        })
        .nullable()
        .default(null),
    /**
     * The Album's Releases that a Copy or wish in another Album names, with
     * those Albums: MusicBrainz moved the Release here from them.
     */
    releasesElsewhere: z
        .array(
            z.object({
                releaseId: z.uuid(),
                library: z.array(albumLinkSchema),
                wishlist: z.array(albumLinkSchema),
            }),
        )
        .default([]),
    editions: z.array(
        z.object({
            id: z.uuid(),
            kind: editionKindSchema,
            name: z.string(),
            /** The derived name; differs from `name` after a rename. */
            derivedName: z.string(),
            /** The Formats the Edition's Releases come in. */
            formats: z.array(ownedFormatSchema),
            /**
             * The Releases that the Edition's Copies and wishes name and that
             * another Album lists now, with that Album.
             */
            movedReleases: z
                .array(
                    z.object({
                        copies: z.number().int().nonnegative(),
                        wishes: z.number().int().nonnegative(),
                        album: albumLinkSchema,
                    }),
                )
                .default([]),
            /**
             * Each of the Edition's Copies: the Release it names, or null for
             * a whole-Edition Copy, and its Formats.
             */
            copies: z
                .array(
                    z.object({
                        id: z.uuid(),
                        releaseId: z.uuid().nullable(),
                        formats: z.array(ownedFormatSchema),
                    }),
                )
                .default([]),
            libraryFormats: z.array(ownedFormatSchema).nullable(),
            wishlistFormats: z.array(ownedFormatSchema).nullable(),
            libraryCopyCount: z.number().int().nonnegative(),
            libraryCount: z.number().int().nonnegative().default(0),
            wishlistCount: z.number().int().nonnegative().default(0),
        }),
    ),
});
/** The answer to the removal of fulfilled wishes. */
export const fulfilledWishRemovalResponseSchema =
    editionSelectionsResponseSchema.extend({
        /** The named wishes that stay, as the Copies fulfil them no more. */
        keptWishIds: z.array(z.uuid()),
    });
/** The Albums other than its own in which Copies and wishes name a Release. */
export type ReleaseElsewhere = Pick<
    z.infer<
        typeof editionSelectionsResponseSchema
    >['releasesElsewhere'][number],
    'library' | 'wishlist'
>;
export type CollectionEntry = z.infer<
    typeof editionSelectionsResponseSchema
>['entries'][number];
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
            }),
        )
        .default([]),
    formatDescriptions: z.array(z.string()).default([]),
    discs: z.array(releaseDiscSchema).nullable().default(null),
    trackCount: z.number().int().positive().nullable().default(null),
    packaging: z.string().nullable().default(null),
    disambiguation: z.string().nullable().default(null),
    barcode: z.string().nullable().default(null),
    labels: z.array(releaseLabelSchema).nullable().default(null),
    releaseEvents: z.array(releaseEventSchema).nullable().default(null),
    // A quality MusicBrainz does not use is unknown.
    quality: releaseQualitySchema.nullable().catch(null),
    uncertain: z.boolean(),
    editionId: z.uuid().nullable(),
    /** Whether a collector moved the Release to its Edition. */
    editionMoved: z.boolean().default(false),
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

/** A Release move: the Edition a collector puts a Release in. */
export const releaseMoveSchema = z.object(
    { editionId: z.uuid({ error: 'Choose an Edition.' }) },
    { error: 'Choose an Edition.' },
);

/** A collector's Edition name: trimmed, 1 to 100 characters. */
const editionNameSchema = z
    .string()
    .trim()
    .min(1, 'Enter a name for the Edition.')
    .max(100, 'Use at most 100 characters for the Edition name.');

/** An Edition rename: the collector's name for it. */
export const editionRenameSchema = z.object({ name: editionNameSchema });

/** A new collector-made Edition and the Release moved into it. */
export const editionCreateSchema = z.object({
    name: editionNameSchema,
    releaseId: z.uuid(),
});

export const editionsResponseSchema = z.object({
    album: albumMetadataSchema.nullable(),
    editions: z.array(editionSchema),
});

export const savedAlbumSchema = albumMetadataSchema.extend({
    formats: z.array(ownedFormatSchema),
    hasUnknownFormat: z.boolean().default(false),
    dateAdded: z.string().nullable().optional(),
    editionId: z.uuid().optional(),
    editionName: z.string().optional(),
});

export type SavedAlbum = z.infer<typeof savedAlbumSchema>;

export const wishedAlbumSchema = albumMetadataSchema.extend({
    formats: z.array(ownedFormatSchema),
    dateAdded: z.string().nullable().optional(),
    /** Whether this is the Album wish, which has no Edition. */
    anyEdition: z.boolean().optional(),
    editionId: z.uuid().optional(),
    editionName: z.string().optional(),
});

export type WishedAlbum = z.infer<typeof wishedAlbumSchema>;
