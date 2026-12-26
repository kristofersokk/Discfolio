'use client';

import {
    collectionListLabels,
    type CollectionList,
} from '@/library/release-collection';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import type {
    NavigationCount,
    NavigationItem,
} from '@/components/molecules/navigation-link';
import { PhoneNavigation } from '@/components/organisms/phone-navigation';
import { Sidebar } from '@/components/organisms/sidebar';
import {
    readLibrary,
    readLibraryResponse,
    readWishlist,
} from './library-response';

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

const initialCounts: Record<CollectionList, NavigationCount> = {
    library: { status: 'loading' },
    wishlist: { status: 'loading' },
};

/**
 * The main navigation. It loads the counts once and gives the same items to
 * each of its forms: the sidebar, and the bottom bar on narrower windows.
 */
export function Navigation({
    sidebarCollapsed,
}: {
    /** Whether the sidebar starts collapsed. */
    sidebarCollapsed: boolean;
}) {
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
                            collectionListLabels[list],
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

    const items: NavigationItem[] = links.map(
        ({ href, label, icon, list }) => ({
            href,
            label,
            icon,
            active: pathname === href,
            count: list && counts[list],
        }),
    );

    // Both forms are on the page and the stylesheet shows one of them, because
    // the server does not know the window's width.
    return (
        <>
            <PhoneNavigation items={items} />
            <Sidebar items={items} initialCollapsed={sidebarCollapsed} />
        </>
    );
}
