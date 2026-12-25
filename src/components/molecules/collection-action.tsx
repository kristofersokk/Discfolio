'use client';

import type { ComponentProps } from 'react';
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
    /** What the action does, such as "Add to Library"; the accessible name. */
    name: string;
    /** Shows only the icon, as a square. */
    iconOnly?: boolean;
    size?: 'sm' | 'md';
    /** Sets `aria-pressed`, for an action that reads as a toggle. */
    pressed?: boolean;
};

/**
 * The Library or Wishlist action, the same everywhere. Off: an outline button
 * with the outlined icon. On: the Library is solid secondary with the filled
 * icon and "In Library"; the Wishlist is a gold outline with a filled heart
 * and "On Wishlist". Pending shows a Spinner in a tertiary outline, and a
 * disabled action is the outline button faded.
 */
function CollectionAction({
    list,
    on,
    name,
    iconOnly = false,
    size = 'md',
    pressed,
    pending,
    className,
    ...props
}: CollectionActionProps) {
    const label = collectionListLabels[list];
    const Icon = list === 'library' ? LibraryIcon : WishlistIcon;
    const variant = on && list === 'library' ? 'secondary' : 'outline';
    const shared = {
        variant,
        'aria-label': name,
        'aria-pressed': pressed,
        'data-list': list,
        'data-on': on ? 'true' : undefined,
        ...(pending === undefined ? {} : { pending }),
        leadingIcon: <Icon filled={on} />,
        className: cn(
            on &&
                list === 'wishlist' &&
                'border-wishlist text-wishlist-mark not-data-disabled:hover:bg-wishlist/15',
            'data-pending:border-tertiary data-pending:text-tertiary',
            className,
        ),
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
