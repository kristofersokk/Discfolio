import { albumIdSchema } from '../catalog/schemas';
import { z } from 'zod';

const searchParamsSchema = z.custom<Record<string, unknown>>(
    (value): value is Record<string, unknown> =>
        typeof value === 'object' && value !== null && !Array.isArray(value),
);
const searchParamKeySchema = z
    .string()
    .max(128)
    .regex(/^[A-Za-z0-9._~-]+$/u);
const searchParamValueSchema = z.union([
    z.string().max(2048),
    z.array(z.string().max(2048)).max(32),
    z.undefined(),
]);
const albumReturnPathSchema = z
    .string()
    .max(10000)
    .startsWith('/')
    .refine((value) => !value.startsWith('//') && !value.includes('\\'));

export function albumHref(
    id: string,
    returnTo: string,
    fromArtist?: string,
): string {
    const params = new URLSearchParams({ returnTo });
    if (fromArtist) params.set('fromArtist', fromArtist);
    return `/albums/${encodeURIComponent(id)}?${params.toString()}`;
}

export function pathWithSearchParams(
    pathname: string,
    values: unknown,
): string {
    const parsed = searchParamsSchema.safeParse(values);
    if (!parsed.success) return pathname;

    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(parsed.data)) {
        const parsedKey = searchParamKeySchema.safeParse(key);
        const parsedValue = searchParamValueSchema.safeParse(value);
        if (!parsedKey.success || !parsedValue.success) continue;
        if (typeof parsedValue.data === 'string')
            params.set(parsedKey.data, parsedValue.data);
        else
            parsedValue.data?.forEach((item) =>
                params.append(parsedKey.data, item),
            );
    }
    const query = params.toString();
    return query ? `${pathname}?${query}` : pathname;
}

export function safeAlbumReturnPath(value: unknown): string | null {
    const parsed = albumReturnPathSchema.safeParse(value);
    if (!parsed.success) return null;

    try {
        const url = new URL(parsed.data, 'https://discfolio.invalid');
        if (url.origin !== 'https://discfolio.invalid' || url.hash) return null;

        if (
            url.pathname === '/' ||
            url.pathname === '/search' ||
            url.pathname === '/wishlist'
        )
            return `${url.pathname}${url.search}`;

        const artistPath = /^\/artists\/([^/]+)$/u.exec(url.pathname);
        if (artistPath) {
            const artistId = decodeURIComponent(artistPath[1]!);
            if (albumIdSchema.safeParse(artistId).success)
                return `${url.pathname}${url.search}`;
        }
    } catch {}

    return null;
}
