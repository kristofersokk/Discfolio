import { albumIdSchema } from '../catalog/schemas';

type SearchParams = Record<string, string | string[] | undefined>;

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
    values: SearchParams,
): string {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(values)) {
        if (typeof value === 'string') params.set(key, value);
        else value?.forEach((item) => params.append(key, item));
    }
    const query = params.toString();
    return query ? `${pathname}?${query}` : pathname;
}

export function safeAlbumReturnPath(value: unknown): string | null {
    if (
        typeof value !== 'string' ||
        value.length > 2048 ||
        !value.startsWith('/') ||
        value.startsWith('//') ||
        value.includes('\\')
    )
        return null;

    try {
        const url = new URL(value, 'https://discfolio.invalid');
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
