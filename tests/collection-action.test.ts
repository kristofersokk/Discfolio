import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { test } from 'node:test';
import { register } from 'tsx/esm/api';

register();
const { CollectionAction } =
    await import('@/components/molecules/collection-action');

type Props = Parameters<typeof CollectionAction>[0];

function render(props: Partial<Props> = {}) {
    return renderToStaticMarkup(
        createElement(CollectionAction, {
            list: 'library',
            on: false,
            name: 'Add to Library',
            ...props,
        } as Props),
    );
}

test('a Library action that is off is an outline button with the outlined icon', () => {
    const markup = render();
    assert.match(markup, /border-input/u);
    assert.match(markup, /data-filled="false"/u);
    assert.match(markup, />Library</u);
    assert.match(markup, /aria-label="Add to Library"/u);
});

test('an owned Library action is solid secondary, filled and says In Library', () => {
    const markup = render({ on: true, name: 'In Library: edit collection…' });
    assert.match(markup, /bg-secondary/u);
    assert.match(markup, /data-filled="true"/u);
    assert.match(markup, />In Library</u);
});

test('a wished action is solid gold with a filled heart and says On Wishlist', () => {
    const markup = render({
        list: 'wishlist',
        on: true,
        name: 'On Wishlist: edit collection…',
    });
    assert.match(markup, /bg-wishlist/u);
    assert.match(markup, /text-wishlist-foreground/u);
    assert.doesNotMatch(markup, /border-input/u);
    assert.match(markup, /data-filled="true"/u);
    assert.match(markup, />On Wishlist</u);
});

test('an icon-only action has no visible label and is a 32 px square at sm', () => {
    const markup = render({ iconOnly: true, size: 'sm' });
    assert.match(markup, /size-8/u);
    assert.doesNotMatch(markup, />Library</u);
    assert.match(markup, /aria-label="Add to Library"/u);
});

test('a pending action shows a spinner in place of the icon', () => {
    const markup = render({ pending: true });
    assert.match(markup, /data-pending/u);
    assert.match(markup, /data-slot="spinner"/u);
    assert.doesNotMatch(markup, /data-slot="collection-icon"/u);
});

test('a disabled action is the outline button, disabled', () => {
    const markup = render({ disabled: true });
    assert.match(markup, /disabled/u);
    assert.match(markup, /border-input/u);
});

test('an off action inside an outlined box is filled, also while pending', () => {
    const markup = render({ offVariant: 'filled', pending: true });
    assert.match(markup, /bg-filled/u);
    assert.doesNotMatch(markup, /border-input/u);
    assert.doesNotMatch(markup, /data-pending:border-tertiary/u);
});

test('a pending wished action stays solid gold with no tertiary colour', () => {
    const markup = render({
        list: 'wishlist',
        on: true,
        pending: true,
        name: 'On Wishlist',
    });
    assert.match(markup, /bg-wishlist/u);
    assert.doesNotMatch(markup, /data-pending:text-tertiary/u);
});

test('a pending owned Library action stays solid secondary with no tertiary colour', () => {
    const markup = render({ on: true, pending: true, name: 'In Library' });
    assert.match(markup, /bg-secondary/u);
    assert.match(markup, /data-pending/u);
    assert.doesNotMatch(markup, /data-pending:text-tertiary/u);
    assert.doesNotMatch(markup, /data-pending:border-tertiary/u);
});
