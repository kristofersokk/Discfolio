import { useId } from 'react';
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

/**
 * The Library: records standing upright on a shelf. With `on`, a check mark
 * badge marks it as on, as the Wishlist heart is filled; the records are cut
 * around the badge, which keeps the icon's footprint.
 */
export function LibraryIcon({
    className,
    on = false,
}: {
    className?: string;
    on?: boolean;
}) {
    const id = useId();
    const records = <path d='M4 19V5m5 14V5m5 14V8l5 11V5' />;
    if (!on)
        return <CollectionIcon className={className}>{records}</CollectionIcon>;
    return (
        <CollectionIcon className={className}>
            <mask id={`${id}-records`}>
                <rect width='24' height='24' fill='white' />
                <circle cx='19' cy='19' r='6.25' fill='black' />
            </mask>
            <mask id={`${id}-badge`}>
                <circle cx='19' cy='19' r='4.75' fill='white' />
                <path
                    d='m16.9 19.1 1.4 1.4 2.8-2.9'
                    stroke='black'
                    strokeWidth='1.8'
                />
            </mask>
            <g mask={`url(#${id}-records)`}>{records}</g>
            <circle
                data-on='true'
                cx='19'
                cy='19'
                r='4.75'
                fill='currentColor'
                stroke='none'
                mask={`url(#${id}-badge)`}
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
            {/* Raised so that the heart's drawn shape is centred in the box. */}
            <path
                transform='translate(0 -0.9)'
                d='M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z'
            />
        </CollectionIcon>
    );
}
