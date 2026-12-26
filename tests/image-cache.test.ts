import assert from 'node:assert/strict';
import { test } from 'node:test';
import { register } from 'tsx/esm/api';

register();
const { createImageCache } = await import('@/lib/image-cache');

function setup(limit: number) {
    const revoked: string[] = [];
    const cache = createImageCache<{ url: string | null }>(limit, (url) =>
        revoked.push(url),
    );
    return { cache, revoked };
}

test('least recently used image is evicted and its object URL released', () => {
    const { cache, revoked } = setup(2);
    cache.set('a', { url: 'blob:a' });
    cache.set('b', { url: 'blob:b' });
    cache.get('a');
    cache.set('c', { url: 'blob:c' });
    assert.equal(cache.get('b'), undefined);
    assert.equal(cache.get('a')?.url, 'blob:a');
    assert.deepEqual(revoked, ['blob:b']);
});

test('an image on screen is never evicted; it is evicted once it leaves', () => {
    const { cache, revoked } = setup(1);
    const a = { url: 'blob:a' };
    cache.set('a', a);
    cache.retain('a', a);
    cache.set('b', { url: 'blob:b' });
    assert.deepEqual(revoked, []);
    cache.release('a', a);
    assert.equal(cache.get('a'), undefined);
    assert.deepEqual(revoked, ['blob:a']);
});

test('more images on screen than the limit all survive leaving and coming back', () => {
    const { cache, revoked } = setup(2);
    const shown = ['a', 'b', 'c', 'd'].map((key) => {
        const entry = { url: `blob:${key}` };
        cache.set(key, entry);
        cache.retain(key, entry);
        return [key, entry] as const;
    });
    // The two oldest leave the screen (a format switch hides them).
    for (const [key, entry] of shown.slice(0, 2)) cache.release(key, entry);
    // The two that left are the least recently used, so they go first
    // once the cache is over its limit.
    assert.deepEqual(revoked, ['blob:a', 'blob:b']);
    for (const [key] of shown.slice(2)) assert.ok(cache.get(key));
});

test("the shared cache holds a large Album's Releases list, hero and cards", async () => {
    const { imageCacheLimit } = await import('@/lib/image-cache');
    assert.ok(imageCacheLimit >= 500);
});

test('an image URL still on screen is kept until its last user leaves, whatever the cache holds', () => {
    const { cache, revoked } = setup(4);
    const a = { url: 'blob:a' };
    cache.set('k', a);
    cache.retain('k', a);
    cache.forget('k', a);
    // Another component fetches the same key again and shows it too.
    const b = { url: 'blob:b' };
    cache.set('k', b);
    cache.retain('k', b);
    assert.deepEqual(revoked, []);
    // The first component leaves: its URL is no longer used anywhere.
    cache.release('k', a);
    assert.deepEqual(revoked, ['blob:a']);
    cache.release('k', b);
    assert.deepEqual(revoked, ['blob:a']);
    assert.equal(cache.get('k')?.url, 'blob:b');
});

test('adding an image for a key already cached keeps the cached one and releases the new URL', () => {
    const { cache, revoked } = setup(4);
    const a = { url: 'blob:a' };
    assert.equal(cache.add('k', a), a);
    // A second component's fetch resolves before the first one shows it.
    assert.equal(cache.add('k', { url: 'blob:b' }), a);
    assert.deepEqual(revoked, ['blob:b']);
    assert.equal(cache.get('k'), a);
});

test('forgetting by key releases every matching image not on screen', () => {
    const { cache, revoked } = setup(8);
    const a = { url: 'blob:a' };
    cache.set('album/1\u00000', a);
    cache.retain('album/1\u00000', a);
    cache.set('album/1?edition=x\u00000', { url: 'blob:b' });
    cache.set('album/2\u00000', { url: 'blob:c' });
    cache.forgetWhere((key) => key.startsWith('album/1'));
    assert.equal(cache.get('album/1\u00000'), undefined);
    assert.equal(cache.get('album/1?edition=x\u00000'), undefined);
    assert.ok(cache.get('album/2\u00000'));
    assert.deepEqual(revoked, ['blob:b']);
    cache.release('album/1\u00000', a);
    assert.deepEqual(revoked, ['blob:b', 'blob:a']);
});

test('a retained image that stays cached is not released', () => {
    const { cache, revoked } = setup(2);
    const a = { url: 'blob:a' };
    cache.set('a', a);
    cache.retain('a', a);
    cache.release('a', a);
    assert.deepEqual(revoked, []);
});

test('replacing a cached image releases the old URL; forgetting releases it', () => {
    const { cache, revoked } = setup(4);
    const a = { url: 'blob:a' };
    cache.set('a', a);
    cache.set('a', { url: 'blob:a2' });
    assert.deepEqual(revoked, ['blob:a']);
    const a2 = cache.get('a')!;
    cache.forget('a', a2);
    assert.equal(cache.get('a'), undefined);
    assert.deepEqual(revoked, ['blob:a', 'blob:a2']);
});

test('only blob URLs are released', () => {
    const { cache, revoked } = setup(1);
    cache.set('a', { url: null });
    cache.set('b', { url: 'https://x/y.png' });
    assert.deepEqual(revoked, []);
});
