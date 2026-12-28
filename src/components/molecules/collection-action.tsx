'use client';

import { type ComponentProps, useLayoutEffect, useRef } from 'react';
import { Button } from '@/components/atoms/button';
import { LibraryIcon, WishlistIcon } from '@/components/atoms/collection-icons';
import { collectionListLabels } from '@/library/release-collection';
import type { CollectionList } from '@/library/release-collection';
import { cn } from '@/lib/utils';

type ButtonProps = Extract<ComponentProps<typeof Button>, { href?: undefined }>;

type CollectionActionProps = Omit<
    ButtonProps,
    | 'variant'
    | 'size'
    | 'children'
    | 'leadingIcon'
    | 'trailingIcon'
    | 'aria-label'
    | 'aria-labelledby'
> & {
    list: CollectionList;
    /** Whether the Album, Edition or Release is in the list. */
    on: boolean;
    /**
     * The accessible name. With a visible label it must contain that label
     * (Label in Name), so an on action's name starts with "In Library" or
     * "On Wishlist", such as "In Library: edit collection…".
     */
    name: string;
    /** Shows only the icon, as a square. */
    iconOnly?: boolean;
    size?: 'sm' | 'md';
    /** The look when off: `filled` inside an outlined box, such as a card. */
    offVariant?: 'outline' | 'filled';
    /** What gets the focus when the button is still disabled after its change. */
    focusIfDisabled?: () => HTMLElement | null;
};

/**
 * Gives a pressed button the focus back when its change ends, without
 * scrolling: the browser drops the focus of a button that is disabled while
 * it is pending. A press that did not focus the button, such as a click in
 * Safari, gets none, and someone who has moved on keeps their place. Returns
 * the function to call with the button at each press.
 */
function useFocusAfterPending(
    pending: boolean | undefined,
    focusIfDisabled: (() => HTMLElement | null) | undefined,
) {
    const focused = useRef<HTMLButtonElement>(null);
    const wasPending = useRef(false);
    useLayoutEffect(() => {
        if (pending) {
            wasPending.current = true;
            return;
        }
        if (!wasPending.current) return;
        wasPending.current = false;
        const button = focused.current;
        focused.current = null;
        const active = document.activeElement;
        if (!button || (active && active !== document.body)) return;
        const target = button.disabled ? focusIfDisabled?.() : button;
        target?.focus({ preventScroll: true });
    });
    return (button: HTMLButtonElement) => {
        focused.current = button === document.activeElement ? button : null;
    };
}

/**
 * The Library or Wishlist action, the same everywhere. Off: an outline button
 * (filled inside an outlined box) with the outlined icon. On: a solid button
 * with the filled icon, secondary with "In Library" or gold with "On
 * Wishlist". Pending shows a Spinner, and turns an off action's text and
 * outline tertiary. A disabled action is the same button faded. A pressed
 * action has the focus again when it is no longer pending.
 */
function CollectionAction({
    list,
    on,
    name,
    iconOnly = false,
    size = 'md',
    offVariant = 'outline',
    pending,
    className,
    focusIfDisabled,
    onClick,
    ...props
}: CollectionActionProps) {
    const press = useFocusAfterPending(pending, focusIfDisabled);
    const handleClick: ButtonProps['onClick'] = (event) => {
        press(event.currentTarget);
        onClick?.(event);
    };
    const label = collectionListLabels[list];
    const Icon = list === 'library' ? LibraryIcon : WishlistIcon;
    const onVariant = list === 'library' ? 'secondary' : 'wishlist';
    const variant = on ? onVariant : offVariant;
    const shared = {
        variant,
        'aria-label': name,
        'data-list': list,
        'data-on': on ? 'true' : undefined,
        ...(pending === undefined ? {} : { pending }),
        leadingIcon: <Icon filled={on} />,
        className: cn(
            // An on action keeps its solid look, with the Spinner in its
            // own text colour.
            !on && 'data-pending:text-tertiary',
            variant === 'outline' && 'data-pending:border-tertiary',
            className,
        ),
        onClick: handleClick,
        ...props,
    } as const;
    if (iconOnly)
        return <Button {...shared} size={size === 'sm' ? 'icon-sm' : 'icon'} />;
    return (
        <Button {...shared} size={size}>
            {on ? (list === 'library' ? 'In Library' : 'On Wishlist') : label}
        </Button>
    );
}

export { CollectionAction };
