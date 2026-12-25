import { z } from 'zod';

/** A verified Artist image as the Artist page accepts it. */
export const verifiedArtistImageSchema = z.object({
    contentType: z.enum(['image/png', 'image/jpeg', 'image/gif', 'image/webp']),
    data: z.base64().max(7_000_000),
    credit: z.string().min(1).max(1000),
    license: z.string().min(1).max(100),
    licenseUrl: z.url().startsWith('https://creativecommons.org/licenses/'),
    sourceUrl: z.url().startsWith('https://commons.wikimedia.org/wiki/File:'),
});
