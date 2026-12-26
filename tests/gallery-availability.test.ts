import assert from 'node:assert/strict';
import { test } from 'node:test';
import { register } from 'tsx/esm/api';

register();
const { isGalleryAvailable } = await import('@/app/gallery/availability');

test('the gallery is available in development and demo mode', () => {
    assert.equal(isGalleryAvailable({ NODE_ENV: 'development' }), true);
    assert.equal(
        isGalleryAvailable({
            NODE_ENV: 'development',
            DISCFOLIO_DEMO_MODE: '1',
        }),
        true,
    );
});

test('a production build has no gallery, even with demo mode set', () => {
    assert.equal(isGalleryAvailable({ NODE_ENV: 'production' }), false);
    assert.equal(
        isGalleryAvailable({
            NODE_ENV: 'production',
            DISCFOLIO_DEMO_MODE: '1',
        }),
        false,
    );
});
