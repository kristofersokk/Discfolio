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
