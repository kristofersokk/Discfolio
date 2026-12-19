import assert from 'node:assert/strict';
import { test } from 'node:test';
import { register } from 'tsx/esm/api';

register();
const { readAlbumPage } = await import('../src/app/catalog-response.ts');

test('Album search rejects invalid source values at the response boundary', () => {
    assert.throws(() =>
        readAlbumPage({
            albums: [
                {
                    id: '00000000-0000-4000-8000-000000000001',
                    title: 'Album',
                    artist: 'Artist',
                    year: null,
                    metadataValues: { title: { musicbrainz: () => 'invalid' } },
                },
            ],
            nextOffset: null,
        }),
    );
});
