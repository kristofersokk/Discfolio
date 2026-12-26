import { cva } from 'class-variance-authority';
import Link from 'next/link';
import type { ComponentProps } from 'react';
import { LibraryIcon, WishlistIcon } from '@/components/atoms/collection-icons';
import { Skeleton } from '@/components/atoms/skeleton';
import { cn } from '@/lib/utils';

export type NavigationCount =
    | { status: 'loading' }
    | { status: 'unavailable' }
    | { status: 'loaded'; count: number };

/** One destination of the main navigation, whatever form that takes. */
export type NavigationItem = {
    href: string;
    label: string;
    icon: 'library' | 'wishlist' | 'search';
    /** Whether its page is open. */
    active: boolean;
    /** How many Albums it holds; null for a destination without a count. */
    count: NavigationCount | null;
};

// The active page is told by its solid icon and bolder label too, not by
// colour alone.
const navigationLinkVariants = cva(
    'flex shrink-0 items-center rounded-[0.75rem] font-medium not-aria-[current=page]:hover:bg-foreground/7 aria-[current=page]:bg-tertiary/14 aria-[current=page]:font-bold aria-[current=page]:text-tertiary motion-safe:transition-colors [&>svg]:size-5 [&>svg]:shrink-0',
    {
        variants: {
            layout: {
                /** Icon, label and count in a row. */
                row: 'h-11 gap-3 px-3',
                /** Only the icon, with the count under it. */
                icon: 'w-12 flex-col justify-center gap-1',
                /** The icon above the label, with the count beside the label. */
                bar: 'min-h-14 min-w-0 flex-col justify-center gap-[0.2rem] text-[0.8125rem]',
            },
            counted: { true: '', false: '' },
        },
        compoundVariants: [
            { layout: 'icon', counted: true, className: 'h-14' },
            { layout: 'icon', counted: false, className: 'h-11' },
        ],
    },
);

/** The count in words, such as "3 albums"; undefined without a count. */
export function describeCount(count: NavigationCount | null) {
    switch (count?.status) {
        case undefined:
            return undefined;
        case 'loaded':
            return `${count.count} ${count.count === 1 ? 'album' : 'albums'}`;
        case 'loading':
            return 'Loading count';
        case 'unavailable':
            return 'Count unavailable';
    }
}

/**
 * A link of the main navigation: icon, label and Album count, in the form that
 * `layout` names. The accessible name is the label, and the count in words is
 * its description. `idPrefix` keeps the ids apart when two forms of the
 * navigation are on the page, one of them hidden.
 */
function NavigationLink({
    item: { href, label, icon, active, count },
    layout,
    idPrefix = 'navigation',
    className,
    ...props
}: Omit<ComponentProps<typeof Link>, 'href' | 'children'> & {
    item: NavigationItem;
    layout: 'row' | 'icon' | 'bar';
    idPrefix?: string;
}) {
    const descriptionId = count
        ? `${idPrefix}-${icon}-count-description`
        : undefined;
    return (
        <Link
            {...props}
            href={href}
            aria-label={label}
            aria-current={active ? 'page' : undefined}
            aria-describedby={descriptionId}
            aria-busy={count?.status === 'loading' ? true : undefined}
            className={cn(
                navigationLinkVariants({ layout, counted: count !== null }),
                className,
            )}
        >
            <NavigationIcon icon={icon} active={active} />
            {/* In the bar, a count without room beside the label goes below it,
                as with enlarged text. */}
            <span
                className={
                    layout === 'bar'
                        ? 'flex max-w-full flex-wrap items-center justify-center gap-x-[0.35rem]'
                        : 'contents'
                }
            >
                {layout !== 'icon' && (
                    <span className='min-w-0 truncate'>{label}</span>
                )}
                {count && (
                    <>
                        <span
                            data-slot='navigation-count'
                            aria-hidden='true'
                            className={cn(
                                'inline-flex h-[1.35rem] min-w-[1.35rem] shrink-0 items-center justify-center px-[0.35rem] text-xs leading-none font-medium text-muted-foreground tabular-nums',
                                layout === 'row' && 'ml-auto',
                                layout === 'bar' &&
                                    'h-[1.1rem] min-w-5 max-[22.5rem]:px-0',
                            )}
                        >
                            {count.status === 'loaded' && count.count}
                            {count.status === 'unavailable' && '—'}
                            {count.status === 'loading' && (
                                <Skeleton className='h-3 w-5' />
                            )}
                        </span>
                        <span className='sr-only' id={descriptionId}>
                            {describeCount(count)}
                        </span>
                    </>
                )}
            </span>
        </Link>
    );
}

function NavigationIcon({
    icon,
    active,
}: {
    icon: NavigationItem['icon'];
    active: boolean;
}) {
    if (icon === 'library') return <LibraryIcon filled={active} />;
    if (icon === 'wishlist') return <WishlistIcon filled={active} />;
    return (
        <svg
            aria-hidden='true'
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            strokeWidth={active ? '2.8' : '1.8'}
            strokeLinecap='round'
            strokeLinejoin='round'
        >
            <circle cx='10.5' cy='10.5' r='6.5' />
            <path d='m15.5 15.5 4.5 4.5' />
        </svg>
    );
}

export { NavigationLink };
