import { z } from 'zod';

const searchText = z
    .string()
    .max(200, 'Search terms must be 200 characters or fewer.');
export const offsetSchema = z
    .union([
        z.number(),
        z.string().regex(/^\d+$/u, 'Invalid search offset.').transform(Number),
    ])
    .pipe(z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER));

export const albumIdSchema = z
    .string()
    .regex(
        /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/iu,
        'Invalid album ID.',
    )
    .transform((value) => value.toLowerCase());

export const albumSearchSchema = z
    .object({
        query: searchText,
        artist: searchText,
        album: searchText,
        offset: offsetSchema,
    })
    .refine(
        ({ query, artist, album }) =>
            Boolean(query.trim() || artist.trim() || album.trim()),
        'Enter an artist or album to search.',
    );

export const artistSearchSchema = z.object({
    query: searchText.refine(
        (value) => Boolean(value.trim()),
        'Enter an artist to search.',
    ),
    offset: offsetSchema,
});
