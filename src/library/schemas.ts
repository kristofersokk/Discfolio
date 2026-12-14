import { z } from 'zod';
import { albumIdSchema } from '../catalog/schemas.ts';

export const ownedFormatSchema = z.enum(['vinyl', 'cd', 'digital', 'cassette']);
export type OwnedFormat = z.infer<typeof ownedFormatSchema>;

export const formatLabels: Record<OwnedFormat, string> = {
    vinyl: 'Vinyl/LP',
    cd: 'CD',
    digital: 'Digital',
    cassette: 'Cassette',
};

export const artistCreditSchema = z.object({
    id: albumIdSchema.nullable(),
    name: z.string(),
    joinPhrase: z.string(),
});

export const savedAlbumSchema = z.object({
    id: albumIdSchema,
    title: z.string(),
    artist: z.string(),
    year: z.string().nullable(),
    credits: z.array(artistCreditSchema),
    formats: z.array(ownedFormatSchema).min(1),
});

export type SavedAlbum = z.infer<typeof savedAlbumSchema>;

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
