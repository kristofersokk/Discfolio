/** The credit and licence an image must be shown with. */
export type ImageCredit = {
    /** The author, or null when unknown and not required. */
    credit: string | null;
    license: string;
    /** Null when the licence has no link, as for some public-domain images. */
    licenseUrl: string | null;
    sourceUrl: string;
};

export type CachedImage = {
    source: string;
    revision: number;
    url: string | null;
    error: 'invalid' | 'missing' | 'storage' | 'network' | null;
    /** Set for images that must show a credit, such as Artist portraits. */
    credit?: ImageCredit;
};

export type ImageCache<E extends { url: string | null } = CachedImage> = {
    /** Returns the entry and marks it most recently used. */
    get(key: string): E | undefined;
    /** Stores the entry, releasing a replaced URL and the least recently used overflow. */
    set(key: string, entry: E): void;
    /**
     * Stores the entry unless the key already holds an image, and returns the
     * entry to show; an unused new URL is released.
     */
    add(key: string, entry: E): E;
    /** Drops the entry if it is still the cached one, then releases its URL if unused. */
    forget(key: string, entry: E): void;
    /** Drops every entry whose key matches, releasing the URLs not on screen. */
    forgetWhere(matches: (key: string) => boolean): void;
    /** Marks the entry's URL as on screen, so it is neither evicted nor released. */
    retain(key: string, entry: E): void;
    /** Marks the entry's URL as off screen; releases it if it is no longer cached. */
    release(key: string, entry: E): void;
    /** Releases the URL of an entry that was never cached, unless on screen. */
    discard(key: string, entry: E): void;
};

/**
 * One in-memory image cache with least recently used eviction. Images on
 * screen are not evicted, so the cache may hold more than `limit` while they
 * are shown. Object URLs (`blob:`) are released once they are neither cached
 * nor on screen; screen use is counted per URL.
 */
export function createImageCache<
    E extends { url: string | null } = CachedImage,
>(
    limit: number,
    revokeUrl: (url: string) => void = (url) => URL.revokeObjectURL(url),
): ImageCache<E> {
    const entries = new Map<string, E>();
    /** How many components show each URL. */
    const references = new Map<string, number>();

    const revokeIfUnused = (key: string, entry: E) => {
        const url = entry.url;
        if (!url?.startsWith('blob:')) return;
        if (references.has(url) || entries.get(key)?.url === url) return;
        revokeUrl(url);
    };
    /** Evicts the least recently used entries not on screen while over the limit. */
    const trim = (keep?: string) => {
        if (entries.size <= limit) return;
        for (const [key, entry] of entries) {
            if (entries.size <= limit) return;
            if (key === keep || (entry.url && references.has(entry.url)))
                continue;
            entries.delete(key);
            revokeIfUnused(key, entry);
        }
    };

    return {
        get(key) {
            const entry = entries.get(key);
            if (!entry) return undefined;
            entries.delete(key);
            entries.set(key, entry);
            return entry;
        },
        set(key, entry) {
            const replaced = entries.get(key);
            entries.delete(key);
            entries.set(key, entry);
            if (replaced && replaced.url !== entry.url)
                revokeIfUnused(key, replaced);
            trim(key);
        },
        add(key, entry) {
            const cached = this.get(key);
            if (cached?.url) {
                if (cached.url !== entry.url) revokeIfUnused(key, entry);
                return cached;
            }
            this.set(key, entry);
            return entry;
        },
        forget(key, entry) {
            if (entries.get(key)?.url === entry.url) entries.delete(key);
            revokeIfUnused(key, entry);
        },
        forgetWhere(matches) {
            for (const [key, entry] of entries) {
                if (!matches(key)) continue;
                entries.delete(key);
                revokeIfUnused(key, entry);
            }
        },
        retain(_key, entry) {
            if (!entry.url) return;
            references.set(entry.url, (references.get(entry.url) ?? 0) + 1);
        },
        release(key, entry) {
            if (!entry.url) return;
            const remaining = (references.get(entry.url) ?? 1) - 1;
            if (remaining > 0) {
                references.set(entry.url, remaining);
                return;
            }
            references.delete(entry.url);
            revokeIfUnused(key, entry);
            trim();
        },
        discard(key, entry) {
            revokeIfUnused(key, entry);
        },
    };
}

/**
 * Entries in the shared cache. Well-known Albums have 75–100 MusicBrainz
 * Releases (measured in December 2026), so 500 holds a few such Releases lists
 * with their Album covers. A 250 px cover is about 10–30 KB, so a full cache
 * stays under about 15 MB. Images on screen never count against eviction.
 */
export const imageCacheLimit = 500;

/** The shared client cache for every externally sourced image. */
export const imageCache = createImageCache(imageCacheLimit);
