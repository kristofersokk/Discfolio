'use client';

import { Popover } from '@base-ui/react/popover';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/atoms/button';
import { ChoiceChip } from '@/components/atoms/choice-chip';
import { WishlistIcon } from '@/components/atoms/collection-icons';
import { PopoverPanel } from '@/components/atoms/popover-panel';
import { Tooltip } from '@/components/atoms/tooltip';
import { CollectionAction } from '@/components/molecules/collection-action';
import {
    formatLabels,
    ownedFormats,
    type OwnedFormat,
} from '@/library/schemas';
import type { WishesBelow } from '@/library/wishes';

/** Saves or removes a wish, and resolves to why it failed, or to null. */
type WishChange<Value extends unknown[]> = (
    ...value: Value
) => Promise<string | null>;

type Wish = {
    /** What the wish is for, such as "Any edition of Ten" or "Deluxe edition". */
    target: string;
    /** The Formats of the wish, none for any, or null when there is no wish. */
    formats: readonly OwnedFormat[] | null;
    /** The wishes below this one, which the heart counts. */
    below: WishesBelow | null;
};

/**
 * The heart of an Album or Edition. It is on only for its own wish, and opens
 * a popover that adds the wish with its Formats, changes them or removes the
 * wish. A count on its corner tells of wishes below it, with a sentence that
 * the tooltip shows and assistive technology reads as its description.
 */
export function WishHeart({
    name,
    target,
    formats,
    below,
    disabled,
    iconOnly = false,
    onSave,
    onRemove,
    onRemovedWhileOpen,
}: Wish & {
    /** The accessible name (see `CollectionAction`). */
    name: string;
    disabled: boolean;
    /** Shows only the icon, as on an Edition card. */
    iconOnly?: boolean;
    onSave: WishChange<[formats: OwnedFormat[]]>;
    onRemove: WishChange<[]>;
    /** Called when the heart goes with its popover open, which had the focus. */
    onRemovedWhileOpen?: () => void;
}) {
    // Counts the openings, so that each starts from the saved wish.
    const [opening, setOpening] = useState(0);
    const [open, setOpen] = useState(false);
    const [pending, setPending] = useState<'save' | 'remove' | null>(null);
    const sentenceId = useId();

    const whenRemoved = useRef<(() => void) | undefined>(undefined);
    useEffect(() => {
        whenRemoved.current = open ? onRemovedWhileOpen : undefined;
    });
    useEffect(() => () => whenRemoved.current?.(), []);

    async function run(action: 'save' | 'remove', change: WishChange<[]>) {
        setPending(action);
        const failure = await change();
        setPending(null);
        if (failure === null) setOpen(false);
        return failure;
    }

    return (
        <Popover.Root
            open={open}
            onOpenChange={(next) => {
                // A change that is being saved is not a draft to discard.
                if (pending) return;
                if (next) setOpening((value) => value + 1);
                setOpen(next);
            }}
        >
            <span className='relative inline-flex max-w-full min-w-0'>
                <Tooltip
                    content={below?.sentence}
                    disabled={below === null || open}
                >
                    <Popover.Trigger
                        disabled={disabled}
                        render={
                            <CollectionAction
                                list='wishlist'
                                on={formats !== null}
                                name={name}
                                iconOnly={iconOnly}
                                size={iconOnly ? 'sm' : 'md'}
                                wrap={!iconOnly}
                                offVariant='filled'
                                title={iconOnly && !below ? name : undefined}
                                aria-describedby={
                                    below ? sentenceId : undefined
                                }
                            />
                        }
                    />
                </Tooltip>
                {below && (
                    <>
                        <span
                            data-slot='wish-count'
                            aria-hidden='true'
                            className='pointer-events-none absolute -top-2 -right-2 grid h-5 min-w-5 place-items-center rounded-full bg-tertiary px-1 text-xs text-tertiary-foreground'
                        >
                            {below.count}
                        </span>
                        <span id={sentenceId} className='sr-only'>
                            {below.sentence}
                        </span>
                    </>
                )}
            </span>
            <PopoverPanel
                data-slot='wish-popover'
                aria-busy={pending !== null}
                className='w-72'
            >
                <WishForm
                    key={opening}
                    target={target}
                    formats={formats}
                    below={below}
                    pending={pending}
                    onSave={(chosen) => run('save', () => onSave(chosen))}
                    onRemove={() => run('remove', onRemove)}
                />
            </PopoverPanel>
        </Popover.Root>
    );
}

/** The popover's content, for the wish as it was when the popover opened. */
function WishForm({
    pending,
    onSave,
    onRemove,
    ...opened
}: Wish & {
    pending: 'save' | 'remove' | null;
    onSave: WishChange<[formats: OwnedFormat[]]>;
    onRemove: WishChange<[]>;
}) {
    // It stays as it was while the popover closes after a change.
    const [{ target, formats, below }] = useState(opened);
    const [chosen, setChosen] = useState<readonly OwnedFormat[]>(formats ?? []);
    const [error, setError] = useState<string | null>(null);
    const exists = formats !== null;

    async function change(run: () => Promise<string | null>) {
        setError(null);
        setError(await run());
    }

    return (
        <>
            <Popover.Title className='m-0 flex items-center gap-2'>
                <WishlistIcon filled={exists} className='size-4 shrink-0' />
                {exists ? 'On your Wishlist' : 'Add to Wishlist'}
            </Popover.Title>
            <Popover.Description
                render={<div />}
                className='mt-1 text-sm text-muted-foreground'
            >
                <p className='m-0 wrap-anywhere'>{target}</p>
                {below && (
                    <p className='m-0 mt-2 flex gap-1.5'>
                        <WishlistIcon
                            filled
                            className='mt-[0.125rem] size-4 shrink-0 text-wishlist'
                        />
                        {below.sentence}
                    </p>
                )}
            </Popover.Description>
            <div
                role='group'
                aria-label='Formats'
                className='format-pills mt-4'
            >
                <ChoiceChip
                    pressed={!chosen.length}
                    disabled={pending !== null}
                    onPressedChange={() => setChosen([])}
                >
                    Any format
                </ChoiceChip>
                {ownedFormats.map((format) => (
                    <ChoiceChip
                        key={format}
                        pressed={chosen.includes(format)}
                        disabled={pending !== null}
                        onPressedChange={() =>
                            setChosen((current) =>
                                ownedFormats.filter(
                                    (other) =>
                                        current.includes(other) !==
                                        (other === format),
                                ),
                            )
                        }
                    >
                        {formatLabels[format]}
                    </ChoiceChip>
                ))}
            </div>
            {error && (
                <p role='alert' className='m-0 mt-4 text-sm wrap-anywhere'>
                    {error}
                </p>
            )}
            <div className='mt-4 flex items-center justify-between'>
                {exists && (
                    // The Spinner's room, half on each side of the label, is
                    // outside the popover's text edge.
                    <Button
                        type='button'
                        variant='link'
                        className='-ml-[0.825em] px-0'
                        pending={pending === 'remove'}
                        focusableWhenDisabled
                        disabled={pending !== null}
                        onClick={() => void change(onRemove)}
                    >
                        Remove
                    </Button>
                )}
                <Button
                    type='button'
                    className='ml-auto px-[calc(1rem-0.825em)]'
                    pending={pending === 'save'}
                    focusableWhenDisabled
                    disabled={pending !== null}
                    onClick={() => void change(() => onSave([...chosen]))}
                >
                    {exists ? 'Save' : 'Add'}
                </Button>
            </div>
        </>
    );
}
