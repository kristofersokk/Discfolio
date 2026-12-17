import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { register } from 'tsx/esm/api';

register();
const { AlbumDetail } = await import('../src/app/albums/[id]/detail.tsx');
const { ToastProvider } = await import('../src/app/toasts.tsx');

test('Album detail renders its artwork while metadata is loading', () => {
    const markup = renderToStaticMarkup(
        createElement(
            ToastProvider,
            null,
            createElement(AlbumDetail, {
                id: '00000000-0000-0000-0000-000000000001',
                returnTo: '/search',
            }),
        ),
    );
    assert.match(markup, /class="album-art"/);
    assert.match(markup, /Loading album/);
});
