import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { test } from 'node:test';
import { register } from 'tsx/esm/api';

register();
const { ErrorMark } = await import('@/components/atoms/error-mark');

test('the error mark is a hidden white "!" on a destructive disc', () => {
    const markup = renderToStaticMarkup(createElement(ErrorMark));
    assert.match(markup, /data-slot="error-mark"/u);
    assert.match(markup, /aria-hidden="true"/u);
    assert.match(markup, /fill-destructive/u);
    assert.match(markup, /stroke-destructive-foreground/u);
});
