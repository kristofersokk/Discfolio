'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
    readLibrary,
    readLibraryResponse,
    readWishlist,
} from './library-response';
import { Skeleton } from '@/components/ui/skeleton';

const links = [
    { href: '/', label: 'Library', icon: 'library', list: 'library' },
    {
        href: '/wishlist',
        label: 'Wishlist',
        icon: 'wishlist',
        list: 'wishlist',
    },
    { href: '/search', label: 'Search', icon: 'search', list: null },
] as const;

type CollectionList = 'library' | 'wishlist';
type CountState =
    | { status: 'loading' }
    | { status: 'unavailable' }
    | { status: 'loaded'; count: number };

const initialCounts: Record<CollectionList, CountState> = {
    library: { status: 'loading' },
    wishlist: { status: 'loading' },
};

function NavigationIcon({ icon }: { icon: (typeof links)[number]['icon'] }) {
    return (
        <svg
            aria-hidden='true'
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            strokeWidth='1.8'
            strokeLinecap='round'
            strokeLinejoin='round'
        >
            {icon === 'library' ? (
                <>
                    <path d='M4 4v16M8 4v16M12 5l4-1 4 15-4 1z' />
                    <path d='M4 7h4M4 17h4' />
                </>
            ) : icon === 'wishlist' ? (
                <path d='M20.5 8.5c0 4-5.3 7.8-8.5 10-3.2-2.2-8.5-6-8.5-10a4.5 4.5 0 0 1 8.5-2 4.5 4.5 0 0 1 8.5 2Z' />
            ) : (
                <>
                    <circle cx='10.5' cy='10.5' r='6.5' />
                    <path d='m15.5 15.5 4.5 4.5' />
                </>
            )}
        </svg>
    );
}

export function Navigation() {
    const pathname = usePathname();
    const [counts, setCounts] = useState(initialCounts);

    useEffect(() => {
        let controller: AbortController | undefined;
        const refresh = () => {
            controller?.abort();
            const requestController = new AbortController();
            controller = requestController;
            for (const list of ['library', 'wishlist'] as const) {
                void (async () => {
                    try {
                        const response = await fetch(`/api/${list}`, {
                            signal: requestController.signal,
                        });
                        const data = await readLibraryResponse(
                            response,
                            list === 'library' ? 'Library' : 'Wishlist',
                        );
                        const albums =
                            list === 'library'
                                ? readLibrary(data)
                                : readWishlist(data);
                        if (!requestController.signal.aborted) {
                            setCounts((current) => ({
                                ...current,
                                [list]: {
                                    status: 'loaded',
                                    count: new Set(
                                        albums.map((album) => album.id),
                                    ).size,
                                },
                            }));
                        }
                    } catch {
                        if (!requestController.signal.aborted) {
                            setCounts((current) => ({
                                ...current,
                                [list]: { status: 'unavailable' },
                            }));
                        }
                    }
                })();
            }
        };
        refresh();
        window.addEventListener('discfolio:collection-counts-refresh', refresh);
        return () => {
            controller?.abort();
            window.removeEventListener(
                'discfolio:collection-counts-refresh',
                refresh,
            );
        };
    }, []);

    return (
        <aside className='sidebar'>
            <Link href='/' className='brand'>
                <svg
                    aria-hidden='true'
                    viewBox='0 0 40 40'
                    className='brand-mark'
                >
                    <circle cx='20' cy='20' r='19' fill='currentColor' />
                    <circle
                        cx='20'
                        cy='20'
                        r='13'
                        fill='none'
                        stroke='var(--color-background)'
                        strokeWidth='1'
                    />
                    <circle
                        cx='20'
                        cy='20'
                        r='7'
                        fill='none'
                        stroke='var(--color-background)'
                        strokeWidth='1'
                    />
                    <circle
                        cx='20'
                        cy='20'
                        r='2'
                        fill='var(--color-background)'
                    />
                </svg>
                <span>Discfolio</span>
            </Link>
            <nav aria-label='Main navigation'>
                {links.map(({ href, label, icon, list }) => {
                    const count = list ? counts[list] : null;
                    const countId = list
                        ? `navigation-${list}-count-description`
                        : undefined;
                    const description = !count
                        ? undefined
                        : count.status === 'loaded'
                          ? `${count.count} ${count.count === 1 ? 'album' : 'albums'}`
                          : count.status === 'loading'
                            ? 'Loading count'
                            : 'Count unavailable';
                    return (
                        <Link
                            key={href}
                            href={href}
                            aria-label={label}
                            aria-current={
                                pathname === href ? 'page' : undefined
                            }
                            aria-describedby={countId}
                            aria-busy={
                                count?.status === 'loading' ? true : undefined
                            }
                        >
                            <NavigationIcon icon={icon} />
                            <span>{label}</span>
                            {count && (
                                <>
                                    {count.status === 'loading' ? (
                                        <Skeleton className='navigation-count navigation-count-skeleton' />
                                    ) : (
                                        <span
                                            className='navigation-count'
                                            aria-hidden='true'
                                        >
                                            {count.status === 'loaded'
                                                ? count.count
                                                : '—'}
                                        </span>
                                    )}
                                    <span className='sr-only' id={countId}>
                                        {description}
                                    </span>
                                </>
                            )}
                        </Link>
                    );
                })}
            </nav>
        </aside>
    );
}
