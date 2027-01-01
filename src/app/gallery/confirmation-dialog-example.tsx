'use client';

import { MissingImage } from '@/components/atoms/missing-image';
import { Button } from '@/components/atoms/button';
import {
    ConfirmationDialog,
    useConfirmation,
} from '@/components/organisms/confirmation-dialog';
import type { Confirmation } from '@/library/collection-confirmations';

const removal = {
    title: 'Remove from Library',
    note: 'Kept: the Album’s details and your Edition corrections.',
    cancel: 'Cancel',
};
const examples: { label: string; confirmation: Confirmation }[] = [
    {
        label: 'Remove Copies',
        confirmation: {
            ...removal,
            rows: [
                'Standard edition · 1 Copy: Vinyl/LP',
                'Expanded edition (+1 track) · 2 Copies: CD, Digital',
            ],
            confirm: 'Remove 3 Copies',
        },
    },
    {
        label: 'Remove many Copies',
        confirmation: {
            ...removal,
            rows: Array.from(
                { length: 40 },
                (_, index) =>
                    `Expanded edition (+1 track) · ${1985 + index} · United Kingdom · CD`,
            ),
            confirm: 'Remove 40 Copies',
        },
    },
    {
        label: 'Discard edits',
        confirmation: {
            title: 'Discard unsaved changes',
            rows: [
                'Standard edition: added, Vinyl/LP',
                'Expanded edition (+1 track): removed',
            ],
            note: 'These choices have not been saved.',
            cancel: 'Keep editing',
            confirm: 'Discard changes',
        },
    },
];

/** Buttons that ask each example's question; the answers do nothing. */
export function ConfirmationDialogExample() {
    const { ask, dialog } = useConfirmation();
    return (
        <>
            {examples.map(({ label, confirmation }) => (
                <Button
                    key={label}
                    variant='outline'
                    onClick={() => void ask(confirmation)}
                >
                    {label}
                </Button>
            ))}
            <ConfirmationDialog
                {...dialog}
                subject='Nights of the Dead, Legacy of the Beast: Live in Mexico City'
                cover={
                    <div className='size-16 shrink-0'>
                        <MissingImage kind='album' />
                    </div>
                }
            />
        </>
    );
}
