import { cn } from '@/lib/utils';

/*
 * The icons that stand for the Library and the Wishlist. Draw these
 * collections only with these components, so each icon can be changed in
 * one place. Both are decorative: the control or text beside them names the
 * collection.
 */

function CollectionIcon({
    className,
    filled = false,
    children,
}: {
    className?: string | undefined;
    filled?: boolean;
    children: React.ReactNode;
}) {
    return (
        <svg
            data-slot='collection-icon'
            data-filled={filled ? 'true' : 'false'}
            aria-hidden='true'
            focusable='false'
            className={cn('collection-symbol', className)}
            viewBox='0 0 24 24'
            fill={filled ? 'currentColor' : 'none'}
            stroke='currentColor'
            strokeWidth='2'
            strokeLinecap='round'
            strokeLinejoin='round'
        >
            {children}
        </svg>
    );
}

/**
 * The Library: record sleeves standing on a shelf, outlined, or solid when
 * `filled` marks it as on.
 */
export function LibraryIcon({
    className,
    filled = false,
}: {
    className?: string;
    filled?: boolean;
}) {
    return (
        <CollectionIcon className={className} filled={filled}>
            <rect x='3' y='5' width='3' height='14' rx='0.75' />
            <rect x='9.5' y='5' width='3' height='14' rx='0.75' />
            <rect
                x='15.5'
                y='6'
                width='3'
                height='13'
                rx='0.75'
                transform='rotate(14 15.5 19)'
            />
        </CollectionIcon>
    );
}

/** The Wishlist: a heart, outlined, or solid when `filled` marks it as on. */
export function WishlistIcon({
    className,
    filled = false,
}: {
    className?: string;
    filled?: boolean;
}) {
    return (
        <CollectionIcon className={className} filled={filled}>
            {/* Scaled down a little and lowered, so it matches the Library icon. */}
            <path
                transform='translate(12 12) scale(0.86) translate(-12 -11.6)'
                d='M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z'
            />
        </CollectionIcon>
    );
}
