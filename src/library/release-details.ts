import { z } from 'zod';

/**
 * The stored shapes of a Release's Discs, labels, release events and data
 * quality: the one source for the database columns, catalog values and API
 * responses. Unknown values are null.
 */

/**
 * How MusicBrainz says that a Release has no barcode, Packaging or catalog
 * number, stored as it comes and apart from an unknown one, which is null.
 */
export const NO_BARCODE = '';
export const NO_PACKAGING = 'None';
export const NO_CATALOG_NUMBER = '[none]';

/** A Disc (MusicBrainz medium) of a Release. */
export const releaseDiscSchema = z.object({
    position: z.number().int().nonnegative().nullable(),
    format: z.string().nullable(),
    title: z.string().nullable(),
    trackCount: z.number().int().positive().nullable(),
});
export type ReleaseDisc = z.infer<typeof releaseDiscSchema>;

/** Whether a Disc's format, as MusicBrainz names it, is a digital one. */
export function isDigitalFormat(format: string | null): boolean {
    return ['digital media', 'digital', 'file'].includes(
        format?.trim().toLowerCase() ?? '',
    );
}

/** A label of a Release with its catalog number. */
export const releaseLabelSchema = z.object({
    id: z.string().nullable(),
    name: z.string().nullable(),
    catalogNumber: z.string().nullable(),
});
export type ReleaseLabel = z.infer<typeof releaseLabelSchema>;

/** Where and when a Release came out. */
export const releaseEventSchema = z.object({
    /** An ISO 3166-1 code, or a MusicBrainz code such as XW (Worldwide). */
    country: z.string().nullable(),
    date: z.string().nullable(),
});
export type ReleaseEvent = z.infer<typeof releaseEventSchema>;

/** MusicBrainz's data quality of a Release. */
export const releaseQualitySchema = z.enum(['low', 'normal', 'high']);
export type ReleaseQuality = z.infer<typeof releaseQualitySchema>;

/** A data quality, or null when the value is not one MusicBrainz uses. */
export function releaseQuality(value: unknown): ReleaseQuality | null {
    const parsed = releaseQualitySchema.safeParse(value);
    return parsed.success ? parsed.data : null;
}
