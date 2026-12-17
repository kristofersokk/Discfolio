'use client';

import { Menu } from '@base-ui/react/menu';

export function CatalogSourceMenu({
    label,
    actions,
}: {
    label: string;
    actions: { label: string; href: string }[];
}) {
    return (
        <Menu.Root>
            <Menu.Trigger
                className='collection-menu-trigger'
                aria-label={label}
            >
                <span aria-hidden='true'>⋯</span>
            </Menu.Trigger>
            <Menu.Portal>
                <Menu.Positioner
                    className='collection-menu-positioner'
                    side='bottom'
                    align='end'
                    sideOffset={6}
                >
                    <Menu.Popup className='collection-menu'>
                        {actions.map((action) => (
                            <Menu.LinkItem
                                key={action.href}
                                className='collection-menu-item'
                                href={action.href}
                                target='_blank'
                                rel='noopener noreferrer'
                                closeOnClick
                            >
                                {action.label}
                            </Menu.LinkItem>
                        ))}
                    </Menu.Popup>
                </Menu.Positioner>
            </Menu.Portal>
        </Menu.Root>
    );
}
