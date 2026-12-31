import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { test } from 'node:test';
import { register } from 'tsx/esm/api';

register();
const { Button } = await import('@/components/atoms/button');

type ButtonProps = Parameters<typeof Button>[0];

function render(props: ButtonProps) {
    return renderToStaticMarkup(createElement(Button, props));
}

test('every variant renders its own colours', () => {
    const expected = {
        primary: 'bg-primary',
        secondary: 'bg-secondary',
        tertiary: 'bg-tertiary',
        outline: 'border-input',
        filled: 'bg-filled',
        wishlist: 'bg-wishlist',
        ghost: 'hover:bg-border',
        destructive: 'bg-destructive',
        link: 'underline',
    } as const;
    for (const [variant, className] of Object.entries(expected)) {
        const markup = render({
            variant: variant as keyof typeof expected,
            children: 'Go',
        });
        assert.ok(
            markup.includes(className),
            `${variant} renders ${className}`,
        );
    }
});

test('a button defaults to the primary variant at the md size', () => {
    const markup = render({ children: 'Go' });
    assert.match(markup, /bg-primary/u);
    assert.match(markup, /h-9/u);
});

test('sizes are 32, 36 and 44 px high and icon sizes are squares', () => {
    assert.match(render({ size: 'sm', children: 'Go' }), /h-8/u);
    assert.match(render({ size: 'md', children: 'Go' }), /h-9/u);
    assert.match(render({ size: 'lg', children: 'Go' }), /h-11/u);
    const name = { 'aria-label': 'Go' } as const;
    assert.match(
        render({ size: 'icon-sm', children: 'x', ...name }),
        /size-8/u,
    );
    assert.match(render({ size: 'icon', children: 'x', ...name }), /size-9/u);
    assert.match(
        render({ size: 'icon-lg', children: 'x', ...name }),
        /size-11/u,
    );
});

test('a disabled button fades its own colours and does not hover', () => {
    const markup = render({
        variant: 'secondary',
        disabled: true,
        children: 'Go',
    });
    assert.match(markup, /<button[^>]* disabled(?:=""|[ >])/u);
    assert.match(markup, /bg-secondary/u);
    assert.match(markup, /disabled:opacity-40/u);
    assert.match(markup, /disabled:cursor-not-allowed/u);
    assert.match(markup, /not-data-disabled:hover:bg-secondary\/80/u);
});

test('a button with an href renders a link that looks like the button', () => {
    const button = render({ variant: 'outline', children: 'Go' });
    const link = render({
        variant: 'outline',
        href: '/albums/1',
        children: 'Go',
    });
    assert.match(link, /^<a /u);
    assert.match(link, /href="\/albums\/1"/u);
    assert.match(link, /data-slot="button"/u);
    const classOf = (markup: string) => /class="([^"]*)"/u.exec(markup)?.[1];
    assert.equal(classOf(link), classOf(button));
});

test('a disabled link is not navigable', () => {
    const markup = render({
        href: '/albums/1',
        disabled: true,
        children: 'Go',
    });
    assert.doesNotMatch(markup, /href=/u);
    assert.match(markup, /aria-disabled="true"/u);
});

test('a disabled icon-only link keeps its name and other attributes as a dimmed link', () => {
    const markup = render({
        href: '/albums/1',
        size: 'icon',
        'aria-label': 'Open',
        id: 'open',
        title: 'Open the Album',
        disabled: true,
        onClick: () => {},
        children: 'x',
    });
    assert.match(markup, /aria-label="Open"/u);
    assert.match(markup, /id="open"/u);
    assert.match(markup, /title="Open the Album"/u);
    assert.match(markup, /role="link"/u);
    assert.doesNotMatch(markup, /href=/u);
});

test('leading and trailing icons surround the label', () => {
    const markup = render({
        leadingIcon: createElement('i', { id: 'lead' }),
        trailingIcon: createElement('i', { id: 'trail' }),
        children: 'Go',
    });
    const lead = markup.indexOf('id="lead"');
    const label = markup.indexOf('Go');
    const trail = markup.indexOf('id="trail"');
    assert.ok(lead !== -1 && lead < label && label < trail);
});

test('an icon-only button keeps its accessible name', () => {
    const markup = render({
        size: 'icon',
        'aria-label': 'Add to Library',
        children: createElement('i'),
    });
    assert.match(markup, /aria-label="Add to Library"/u);
});

test('an icon-only button without an accessible name fails type checking', () => {
    // @ts-expect-error size icon requires aria-label or aria-labelledby
    const props: ButtonProps = { size: 'icon', children: createElement('i') };
    assert.ok(props);
    const named: ButtonProps = {
        size: 'icon',
        'aria-labelledby': 'name',
        children: createElement('i'),
    };
    assert.ok(named);
});

test('a pending button is unavailable but focusable and shows a spinner before its label', () => {
    for (const disabled of [false, true]) {
        const markup = render({ pending: true, disabled, children: 'Save' });
        assert.doesNotMatch(markup, /<button[^>]* disabled(?:=""|[ >])/u);
        assert.match(markup, / aria-disabled="true"/u);
        assert.match(markup, / data-disabled=""/u);
        assert.match(markup, / data-pending=""/u);
        assert.ok(
            markup.indexOf('data-slot="spinner"') < markup.indexOf('Save'),
        );
    }
});

test('a disabled button can stay focusable', () => {
    const markup = render({
        disabled: true,
        focusableWhenDisabled: true,
        children: 'Load more',
    });
    assert.doesNotMatch(markup, /<button[^>]* disabled(?:=""|[ >])/u);
    assert.match(markup, / aria-disabled="true"/u);
    assert.match(markup, / data-disabled=""/u);
    assert.doesNotMatch(markup, / data-pending=""/u);
});

test('an idle button with a pending state is enabled and not pending', () => {
    const markup = render({ pending: false, children: 'Save' });
    assert.doesNotMatch(markup, /<button[^>]* disabled(?:=""|[ >])/u);
    assert.doesNotMatch(markup, / aria-disabled=/u);
    assert.doesNotMatch(markup, / data-pending=""/u);
});

test('a wrapping button grows from the least height of its size', () => {
    for (const [size, least] of [
        ['sm', 'min-h-8'],
        ['md', 'min-h-9'],
        ['lg', 'min-h-11'],
    ] as const) {
        const markup = render({ wrap: true, size, children: 'Go' });
        for (const className of [
            least,
            'h-auto',
            'whitespace-normal',
            'text-center',
            'text-balance',
            'leading-tight',
        ])
            assert.match(
                markup,
                new RegExp(`[" ]${className}[" ]`, 'u'),
                `${size} ${className}`,
            );
        assert.doesNotMatch(markup, /whitespace-nowrap/u, size);
    }
    assert.match(render({ children: 'Go' }), /whitespace-nowrap/u);
});
