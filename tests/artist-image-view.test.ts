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

/** The caption's markup for a credit. */
function caption(credit: {
    credit: string | null;
    license: string;
    licenseUrl: string | null;
}) {
    const markup = renderToStaticMarkup(
        createElement(ArtistPortrait, {
            name: 'Example Artist',
            image: {
                url: '/api/artists/a/image?v=1',
                credit: {
                    ...credit,
                    sourceUrl:
                        'https://commons.wikimedia.org/wiki/File:Portrait.png',
                },
            },
        }),
    );
    return /<figcaption>(.*)<\/figcaption>/u
        .exec(markup)?.[1]
        ?.replaceAll('<!-- -->', '');
}

const commonsLink =
    '<a href="https://commons.wikimedia.org/wiki/File:Portrait.png">Wikimedia Commons</a>';

test('the caption shows only the author and licence link that are known', () => {
    const cc0 = 'https://creativecommons.org/publicdomain/zero/1.0/';
    assert.equal(
        caption({ credit: 'Someone', license: 'CC0', licenseUrl: cc0 }),
        `Someone · ${commonsLink} · <a href="${cc0}">CC0</a>`,
    );
    assert.equal(
        caption({ credit: null, license: 'CC0', licenseUrl: cc0 }),
        `${commonsLink} · <a href="${cc0}">CC0</a>`,
    );
    assert.equal(
        caption({
            credit: 'Someone',
            license: 'Public domain',
            licenseUrl: null,
        }),
        `Someone · ${commonsLink} · Public domain`,
    );
    assert.equal(
        caption({ credit: null, license: 'Public domain', licenseUrl: null }),
        `${commonsLink} · Public domain`,
    );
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
