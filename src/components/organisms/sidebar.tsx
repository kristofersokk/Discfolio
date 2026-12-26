'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/atoms/button';
import { Tooltip, TooltipProvider } from '@/components/atoms/tooltip';
import { Brand } from '@/components/molecules/brand';
import {
    describeCount,
    NavigationLink,
    type NavigationItem,
} from '@/components/molecules/navigation-link';
import { cn } from '@/lib/utils';
import { rememberSidebar } from './sidebar-cookie';

/**
 * The main navigation from tablet width (48rem) up: a floating panel that its
 * toggle or Ctrl+B collapses to a strip of icons. The form is remembered in a
 * cookie, from which the server gives `initialCollapsed`.
 *
 * Everything in the panel is placed from its left edge, and the collapsed
 * offsets centre it in the strip. So the toggle and the icons keep their
 * horizontal place while the width moves.
 */
function Sidebar({
    items,
    initialCollapsed,
}: {
    items: NavigationItem[];
    initialCollapsed: boolean;
}) {
    const [collapsed, setCollapsed] = useState(initialCollapsed);
    const root = useRef<HTMLElement>(null);

    const toggle = useCallback(() => {
        setCollapsed(!collapsed);
        rememberSidebar(!collapsed);
    }, [collapsed]);

    useEffect(() => {
        function onKeyDown(event: KeyboardEvent) {
            if (
                event.key.toLowerCase() !== 'b' ||
                !event.ctrlKey ||
                event.altKey ||
                event.shiftKey ||
                event.metaKey ||
                event.repeat ||
                event.defaultPrevented ||
                isTextField(event.target) ||
                // Below tablet width there is no sidebar to toggle.
                !root.current?.checkVisibility()
            )
                return;
            // Some browsers open their bookmarks with it.
            event.preventDefault();
            toggle();
        }
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [toggle]);

    return (
        <aside
            ref={root}
            data-slot='sidebar'
            data-collapsed={collapsed ? 'true' : 'false'}
            className={cn(
                'min-w-0 shrink-0 grow-0 py-3 pl-3 max-md:hidden motion-safe:transition-[flex-basis] motion-safe:duration-200',
                collapsed ? 'basis-20' : 'basis-62',
            )}
        >
            <div
                className={cn(
                    'sticky top-3 flex h-[calc(100vh-1.5rem)] flex-col overflow-x-hidden overflow-y-auto rounded-[1.25rem] bg-surface py-3',
                    collapsed ? 'px-2' : 'px-3',
                )}
            >
                <div
                    className={cn(
                        'flex shrink-0 border-b border-border pb-3',
                        collapsed
                            ? 'flex-col items-start gap-2'
                            : 'items-center',
                    )}
                >
                    {/* The ring is drawn inside: outside, it would run under
                        the mark. It takes `!` to beat the global ring. */}
                    <Button
                        variant='ghost'
                        size='icon-lg'
                        aria-label='Sidebar'
                        aria-expanded={!collapsed}
                        aria-keyshortcuts='Control+B'
                        onClick={toggle}
                        className={cn(
                            'rounded-full text-muted-foreground focus-visible:-outline-offset-3! [&_svg]:size-5',
                            collapsed && 'ml-1',
                        )}
                    >
                        <PanelIcon collapsed={collapsed} />
                    </Button>
                    <Brand
                        markOnly={collapsed}
                        className={collapsed ? 'ml-3' : ''}
                    />
                </div>
                <TooltipProvider>
                    <nav
                        aria-label='Main navigation'
                        className='mt-4 flex shrink-0 flex-col gap-[0.4rem]'
                    >
                        {items.map((item) => (
                            <Tooltip
                                key={item.href}
                                side='right'
                                sideOffset={20}
                                disabled={!collapsed}
                                content={
                                    <>
                                        {item.label}
                                        {item.count && (
                                            <span className='text-xs font-medium text-muted-foreground'>
                                                {describeCount(item.count)}
                                            </span>
                                        )}
                                    </>
                                }
                            >
                                <NavigationLink
                                    item={item}
                                    layout={collapsed ? 'icon' : 'row'}
                                    className={collapsed ? 'ml-0.5' : ''}
                                />
                            </Tooltip>
                        ))}
                    </nav>
                </TooltipProvider>
            </div>
        </aside>
    );
}

/** Whether a key press there may be typing, so shortcuts must leave it. */
function isTextField(target: EventTarget | null) {
    if (target instanceof HTMLInputElement)
        return ![
            'button',
            'checkbox',
            'color',
            'file',
            'image',
            'radio',
            'range',
            'reset',
            'submit',
        ].includes(target.type);
    return (
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLElement && target.isContentEditable)
    );
}

/** A panel whose chevron points the way the sidebar will move. */
function PanelIcon({ collapsed }: { collapsed: boolean }) {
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
            <rect x='3' y='4' width='18' height='16' rx='2.5' />
            <path d='M9 4v16' />
            <path
                d={
                    collapsed
                        ? 'm13.5 9.5 3 2.5-3 2.5'
                        : 'm16.5 9.5-3 2.5 3 2.5'
                }
            />
        </svg>
    );
}

export { Sidebar };
