import { Brand } from '@/components/molecules/brand';
import {
    NavigationLink,
    type NavigationItem,
} from '@/components/molecules/navigation-link';

/**
 * The main navigation below tablet width (48rem): the brand at the top, which
 * scrolls away with the page, and a floating bar at the bottom of the window.
 *
 * The bar is under dialogs (20) and menus (30). The room that keeps the end of
 * the page and focused controls clear of it is set in `globals.css`, on
 * `.main-content` and as the page's scroll padding.
 */
function PhoneNavigation({ items }: { items: NavigationItem[] }) {
    return (
        <>
            <header className='px-5 pt-[0.9rem] md:hidden'>
                <Brand className='min-h-11' />
            </header>
            <nav
                aria-label='Main navigation'
                className='fixed right-[calc(0.75rem+env(safe-area-inset-right))] bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-[calc(0.75rem+env(safe-area-inset-left))] z-15 grid grid-cols-3 gap-1 rounded-[1.25rem] bg-surface p-[0.35rem] shadow-[0_0.25rem_1.5rem_rgb(0_0_0/55%)] [view-transition-name:main-navigation] md:hidden'
            >
                {items.map((item) => (
                    <NavigationLink
                        key={item.href}
                        item={item}
                        layout='bar'
                        idPrefix='phone-navigation'
                    />
                ))}
            </nav>
        </>
    );
}

export { PhoneNavigation };
