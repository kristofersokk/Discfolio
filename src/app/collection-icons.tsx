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

/** The Library: records standing upright on a shelf. */
export function LibraryIcon({ className }: { className?: string }) {
    return (
        <CollectionIcon className={className}>
            <path d='M4 19V5m5 14V5m5 14V8l5 11V5' />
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
            {/* Raised so that the heart's drawn shape is centred in the box. */}
            <path
                transform='translate(0 -0.9)'
                d='M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z'
            />
        </CollectionIcon>
    );
}
