export type CachedImage = {
    source: string;
    revision: number;
    url: string | null;
    error: 'invalid' | 'missing' | 'storage' | 'network' | null;
};

export type ImageCache<E extends { url: string | null } = CachedImage> = {
    /** Returns the entry and marks it most recently used. */
    get(key: string): E | undefined;
    /** Stores the entry, releasing a replaced URL and the least recently used overflow. */
    set(key: string, entry: E): void;
    /** Drops the entry if it is still the cached one, then releases its URL if unused. */
    forget(key: string, entry: E): void;
    /** Marks the entry as on screen so eviction does not release its URL. */
    retain(key: string): void;
    /** Marks the entry as off screen; releases its URL if it is no longer cached. */
    release(key: string, entry: E): void;
    /** Releases the URL of an entry that was never cached, unless on screen. */
    discard(key: string, entry: E): void;
};

/**
 * One in-memory image cache with least recently used eviction. Object URLs
 * (`blob:`) are released once their entry is neither cached nor on screen.
 */
export function createImageCache<
    E extends { url: string | null } = CachedImage,
>(
    limit: number,
    revokeUrl: (url: string) => void = (url) => URL.revokeObjectURL(url),
): ImageCache<E> {
    const entries = new Map<string, E>();
    const references = new Map<string, number>();

    const revoke = (entry: E) => {
        if (entry.url?.startsWith('blob:')) revokeUrl(entry.url);
    };
    const revokeIfUnused = (key: string, entry: E) => {
        if (!references.has(key)) revoke(entry);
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
            if (entries.size > limit) {
                const oldestKey = entries.keys().next().value;
                if (oldestKey !== undefined) {
                    const oldest = entries.get(oldestKey);
                    entries.delete(oldestKey);
                    if (oldest) revokeIfUnused(oldestKey, oldest);
                }
            }
        },
        forget(key, entry) {
            if (entries.get(key)?.url === entry.url) entries.delete(key);
            revokeIfUnused(key, entry);
        },
        retain(key) {
            references.set(key, (references.get(key) ?? 0) + 1);
        },
        release(key, entry) {
            const remaining = (references.get(key) ?? 1) - 1;
            if (remaining > 0) references.set(key, remaining);
            else {
                references.delete(key);
                if (entries.get(key)?.url !== entry.url) revoke(entry);
            }
        },
        discard(key, entry) {
            if (entries.get(key)?.url !== entry.url) revokeIfUnused(key, entry);
        },
    };
}

/** The shared client cache for every externally sourced image. */
export const imageCache = createImageCache(64);
