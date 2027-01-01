'use client';

import { Popover } from '@base-ui/react/popover';
import { Button } from '@/components/atoms/button';
import { PopoverPanel } from '@/components/atoms/popover-panel';

export function PopoverPanelExample({ grows = false }: { grows?: boolean }) {
    const name = grows ? 'Growing popover' : 'Fading popover';
    return (
        <Popover.Root>
            <Popover.Trigger render={<Button variant='outline' />}>
                {name}
            </Popover.Trigger>
            <PopoverPanel grows={grows} className='w-72'>
                <Popover.Title className='m-0'>{name}</Popover.Title>
                <p className='muted'>It stays inside the window.</p>
            </PopoverPanel>
        </Popover.Root>
    );
}
