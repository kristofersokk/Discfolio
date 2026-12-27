import assert from 'node:assert/strict';
import { test } from 'node:test';
import { register } from 'tsx/esm/api';

register();
const { albumHref, artistHref, pathWithSearchParams, safeReturnPath } =
    await import('@/app/detail-navigation');

const artistId = '00000000-0000-4000-8000-000000000001';
const albumId = '00000000-0000-4000-8000-000000000002';

/** The pages that repeated use of the back link opens from a detail page. */
function pagesBack(href: string): string[] {
    const pages: string[] = [];
    let page: string | null = href;
    while (page !== null) {
        const url: URL = new URL(page, 'https://discfolio.invalid');
        page = safeReturnPath(url.searchParams.get('returnTo'));
        if (page !== null)
            pages.push(new URL(page, 'https://discfolio.invalid').pathname);
    }
    return pages;
}

test('detail page links keep the page they are on as the way back', () => {
    const libraryPath = pathWithSearchParams('/', { format: 'cd' });

    assert.equal(libraryPath, '/?format=cd');
    assert.equal(
        albumHref(albumId, libraryPath),
        `/albums/${albumId}?returnTo=%2F%3Fformat%3Dcd`,
    );
    assert.equal(
        artistHref(artistId, '/search?q=kid+a'),
        `/artists/${artistId}?returnTo=%2Fsearch%3Fq%3Dkid%2Ba`,
    );
    assert.equal(artistHref(artistId, null), `/artists/${artistId}`);
    assert.equal(albumHref(albumId, null), `/albums/${albumId}`);
});

test('invalid URL search params are not copied into return links', () => {
    assert.equal(pathWithSearchParams('/', { format: 1 }), '/');
    assert.equal(
        pathWithSearchParams('/', {
            format: 'cd',
            unexpected: 1,
            'invalid key': 'value',
        }),
        '/?format=cd',
    );
});

test('the way back is a list or detail page of the app', () => {
    for (const path of [
        '/',
        '/?format=cd',
        '/search?q=kid+a',
        '/wishlist?format=vinyl',
        artistHref(artistId, '/search?q=kid+a'),
        albumHref(albumId, artistHref(artistId, '/')),
    ])
        assert.equal(safeReturnPath(path), path);
    for (const path of [
        undefined,
        ['/', '/wishlist'],
        'https://example.invalid',
        '//example.invalid',
        '/\\example.invalid',
        '/settings',
        '/api/library',
        '/albums/invalid',
        `/artists/${artistId}/other`,
    ])
        assert.equal(safeReturnPath(path), null, String(path));
});

test('going back over several detail pages ends where they were entered', () => {
    const artist = artistHref(artistId, '/search?q=kid+a');
    const album = albumHref(albumId, artist);
    const artistAgain = artistHref(artistId, album);

    assert.deepEqual(pagesBack(artistAgain), [
        `/albums/${albumId}`,
        `/artists/${artistId}`,
        '/search',
    ]);
});

test('a long way back drops its oldest pages, not the previous one', () => {
    const search = `/search?${new URLSearchParams({ q: '音'.repeat(100) })}`;
    assert.deepEqual(pagesBack(artistHref(artistId, search)), ['/search']);

    let href = artistHref(artistId, search);
    for (let step = 0; step < 100; step += 1) {
        href = albumHref(albumId, href);
        assert.equal(pagesBack(href)[0], `/artists/${artistId}`);
        href = artistHref(artistId, href);
        assert.equal(pagesBack(href)[0], `/albums/${albumId}`);
        assert.ok(href.length < 4000, `${href.length} characters`);
    }
    assert.ok(pagesBack(href).length >= 5);
});

test('a long way back drops a page in it that is not one to return to', () => {
    const long = `q=${'a'.repeat(2000)}`;
    for (const crafted of [
        `http://[${'a'.repeat(2000)}`,
        `https://example.invalid/?${long}`,
        `/settings?${long}`,
    ]) {
        const inAlbum = `/albums/${albumId}?${new URLSearchParams({ returnTo: crafted })}`;
        assert.equal(
            artistHref(artistId, inAlbum),
            artistHref(artistId, `/albums/${albumId}`),
        );
        // Also further back than the previous page.
        const inArtist = `/artists/${artistId}?${new URLSearchParams({ returnTo: inAlbum })}`;
        assert.equal(
            albumHref(albumId, inArtist),
            albumHref(albumId, artistHref(artistId, `/albums/${albumId}`)),
        );
    }
});
