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

test('an evicted image still on screen is released when it leaves', () => {
    const { cache, revoked } = setup(1);
    const a = { url: 'blob:a' };
    cache.set('a', a);
    cache.retain('a');
    cache.set('b', { url: 'blob:b' });
    assert.deepEqual(revoked, []);
    cache.release('a', a);
    assert.deepEqual(revoked, ['blob:a']);
});

test('a retained image that stays cached is not released', () => {
    const { cache, revoked } = setup(2);
    const a = { url: 'blob:a' };
    cache.set('a', a);
    cache.retain('a');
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
