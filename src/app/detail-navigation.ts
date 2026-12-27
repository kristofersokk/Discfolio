import { albumIdSchema } from '@/catalog/schemas';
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
const returnPathSchema = z
    .string()
    .max(10000)
    .startsWith('/')
    .refine((value) => !value.startsWith('//') && !value.includes('\\'));

// Only resolves paths of the app; nothing is requested from it.
const pathOrigin = 'https://discfolio.invalid';

/**
 * The longest way back that is kept whole. The path of a detail page holds its
 * own way back, so it grows with every detail page opened from another one,
 * and the server refuses requests with very long URLs.
 */
const longestReturnPath = 2000;

/**
 * The page of a path and the pages further back in it, nearest first, each
 * without its own way back. Stops at one that is not a page to return to.
 */
function pagesBack(path: string): URL[] {
    const pages: URL[] = [];
    let next: string | null = path;
    while (next !== null) {
        const page: URL = new URL(next, pathOrigin);
        next = safeReturnPath(page.searchParams.get('returnTo'));
        page.searchParams.delete('returnTo');
        pages.push(page);
    }
    return pages;
}

/** The path of the first page, with the others as its way back. */
function nestedPath(pages: URL[]): string {
    return pages.reduceRight<string | null>((returnTo, page) => {
        const url = new URL(page);
        if (returnTo !== null) url.searchParams.set('returnTo', returnTo);
        return `${url.pathname}${url.search}`;
    }, null)!;
}

/** The path without the oldest pages in it that make it too long. */
function shortened(path: string): string {
    const pages = pagesBack(path);
    let shorter = nestedPath(pages.slice(0, 1));
    for (let count = 2; count <= pages.length; count += 1) {
        const longer = nestedPath(pages.slice(0, count));
        if (longer.length > longestReturnPath) break;
        shorter = longer;
    }
    return shorter;
}

function detailHref(pathname: string, returnTo: string | null): string {
    if (returnTo === null) return pathname;
    const path =
        returnTo.length > longestReturnPath ? shortened(returnTo) : returnTo;
    return `${pathname}?${new URLSearchParams({ returnTo: path })}`;
}

/**
 * The path of an Album page. `returnTo` is the path its back link opens: that
 * of the page with the link, its own way back included, or null for none.
 */
export function albumHref(id: string, returnTo: string | null): string {
    return detailHref(`/albums/${encodeURIComponent(id)}`, returnTo);
}

/** The path of an Artist page, with `returnTo` as in `albumHref`. */
export function artistHref(id: string, returnTo: string | null): string {
    return detailHref(`/artists/${encodeURIComponent(id)}`, returnTo);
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

/** The `returnTo` of a detail page's URL, or null if it is not a page to return to. */
export function safeReturnPath(value: unknown): string | null {
    const parsed = returnPathSchema.safeParse(value);
    if (!parsed.success) return null;

    try {
        const url = new URL(parsed.data, pathOrigin);
        if (url.origin !== pathOrigin || url.hash) return null;

        if (
            url.pathname === '/' ||
            url.pathname === '/search' ||
            url.pathname === '/wishlist'
        )
            return `${url.pathname}${url.search}`;

        const detailPath = /^\/(?:albums|artists)\/([^/]+)$/u.exec(
            url.pathname,
        );
        if (detailPath) {
            const id = decodeURIComponent(detailPath[1]!);
            if (albumIdSchema.safeParse(id).success)
                return `${url.pathname}${url.search}`;
        }
    } catch {}

    return null;
}
