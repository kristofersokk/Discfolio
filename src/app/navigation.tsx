'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const links = [
    { href: '/', label: 'Library', icon: 'library' },
    { href: '/wishlist', label: 'Wishlist', icon: 'wishlist' },
    { href: '/search', label: 'Search', icon: 'search' },
] as const;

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
                {links.map(({ href, label, icon }) => (
                    <Link
                        key={href}
                        href={href}
                        aria-current={pathname === href ? 'page' : undefined}
                    >
                        <NavigationIcon icon={icon} />
                        <span>{label}</span>
                    </Link>
                ))}
            </nav>
        </aside>
    );
}
