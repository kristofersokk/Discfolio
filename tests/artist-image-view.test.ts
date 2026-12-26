import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { test } from 'node:test';
import { register } from 'tsx/esm/api';

register();
const { ArtistPortrait } = await import('@/app/artist-portrait');

test('artist portraits display the required credit alongside the image', () => {
    const markup = renderToStaticMarkup(
        createElement(ArtistPortrait, {
            name: 'Example Artist',
            image: {
                url: '/api/artists/a/image?v=1',
                credit: {
                    credit: 'Photographer',
                    license: 'CC BY 4.0',
                    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
                    sourceUrl:
                        'https://commons.wikimedia.org/wiki/File:Portrait.png',
                },
            },
        }),
    );
    assert.match(markup, /alt="Example Artist"/u);
    assert.match(markup, /src="\/api\/artists\/a\/image\?v=1"/u);
    assert.match(markup, /Photographer/u);
    assert.match(markup, /CC BY 4\.0/u);
    assert.match(markup, /creativecommons\.org\/licenses\/by\/4\.0/u);
});

test('an Artist image that is still loading shows a Skeleton, not a missing image', async () => {
    const { ArtistImage } = await import('@/app/artist-image');
    const markup = renderToStaticMarkup(
        createElement(ArtistImage, {
            id: '00000000-0000-4000-8000-000000000001',
            name: 'Example Artist',
        }),
    );
    assert.match(markup, /aria-busy="true"/u);
    assert.match(markup, /data-slot="skeleton"/u);
    assert.doesNotMatch(markup, /Artist image missing/u);
});
