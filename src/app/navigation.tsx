'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const links = [
    { href: '/', label: 'Library' },
    { href: '/wishlist', label: 'Wishlist' },
    { href: '/search', label: 'Search' },
];

function NavigationLinks() {
    const pathname = usePathname();
    return (
        <nav aria-label='Main navigation'>
            {links.map(({ href, label }) => (
                <Link
                    key={href}
                    href={href}
                    aria-current={pathname === href ? 'page' : undefined}
                >
                    {label}
                </Link>
            ))}
        </nav>
    );
}

export function Navigation() {
    return (
        <aside className='sidebar'>
            <Link href='/' className='brand'>
                Discfolio
            </Link>
            <div className='desktop-nav'>
                <NavigationLinks />
            </div>
            <details className='mobile-nav'>
                <summary>Menu</summary>
                <NavigationLinks />
            </details>
        </aside>
    );
}
