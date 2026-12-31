'use client';

import { AlertDialog } from '@base-ui/react/alert-dialog';
import { useCallback, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { Button } from '@/components/atoms/button';
import type { Confirmation } from '@/library/collection-confirmations';

/** Lets a list that is too long for the dialog be scrolled by keyboard. */
function focusIfScrolling(list: HTMLUListElement | null) {
    if (list && list.scrollHeight > list.clientHeight) list.tabIndex = 0;
}

/**
 * Asks before something is removed or discarded: it shows what it concerns,
 * a list of what would go, and what does not. "Cancel" has the focus first,
 * and Escape answers the same; a press outside the dialog answers nothing.
 * Inside another dialog's popup it opens over that dialog, which stays.
 */
function ConfirmationDialog({
    confirmation,
    subject,
    cover,
    onAnswer,
    finalFocus,
}: {
    /** What to ask; null while nothing is asked. */
    confirmation: Confirmation | null;
    /** What the question concerns, such as the Album's title. */
    subject: string;
    cover: ReactNode;
    onAnswer: (confirmed: boolean) => void;
    /** What gets the focus when the dialog closes. */
    finalFocus: RefObject<HTMLElement | null>;
}) {
    const cancel = useRef<HTMLButtonElement>(null);
    // The last question stays shown while the dialog fades out.
    const [shown, setShown] = useState(confirmation);
    if (confirmation && confirmation !== shown) setShown(confirmation);
    return (
        <AlertDialog.Root
            open={confirmation !== null}
            onOpenChange={(open) => {
                if (!open) onAnswer(false);
            }}
        >
            <AlertDialog.Portal>
                <AlertDialog.Backdrop
                    className='format-dialog-backdrop confirmation-dialog-backdrop'
                    // Also dims the dialog that this one opens over.
                    forceRender
                />
                <AlertDialog.Popup
                    className='format-dialog confirmation-dialog'
                    initialFocus={cancel}
                    finalFocus={finalFocus}
                >
                    <AlertDialog.Title>{shown?.title}</AlertDialog.Title>
                    <AlertDialog.Description
                        render={<div />}
                        className='mt-4 flex min-h-32 flex-col'
                    >
                        <div className='flex shrink-0 items-center gap-3'>
                            {cover}
                            <p className='m-0 min-w-0 wrap-anywhere'>
                                {subject}
                            </p>
                        </div>
                        <ul
                            ref={focusIfScrolling}
                            className='mt-4 mb-3 min-h-10 list-none divide-y divide-border overflow-y-auto rounded-md bg-background px-3 py-0'
                        >
                            {shown?.rows.map((row, index) => (
                                // Two Releases can have the same text.
                                <li key={index} className='py-2 wrap-anywhere'>
                                    {row}
                                </li>
                            ))}
                        </ul>
                        <p className='m-0 shrink-0 text-sm text-muted-foreground'>
                            {shown?.note}
                        </p>
                    </AlertDialog.Description>
                    <div className='mt-6 grid shrink-0 grid-cols-2 gap-3'>
                        <AlertDialog.Close
                            ref={cancel}
                            render={
                                <Button
                                    variant='filled'
                                    className='px-2'
                                    wrap
                                />
                            }
                        >
                            {shown?.cancel}
                        </AlertDialog.Close>
                        <Button
                            type='button'
                            variant='destructive'
                            className='px-2'
                            wrap
                            onClick={() => onAnswer(true)}
                        >
                            {shown?.confirm}
                        </Button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    );
}

/**
 * Asks a question in a `ConfirmationDialog`, which takes `dialog` as props.
 * `ask` resolves to the answer, at once to true when there is nothing to ask,
 * and the focus goes back to what had it.
 */
function useConfirmation() {
    const [question, setQuestion] = useState<{
        confirmation: Confirmation;
        answer: (confirmed: boolean) => void;
    } | null>(null);
    const finalFocus = useRef<HTMLElement>(null);
    const ask = useCallback(
        async (confirmation: Confirmation | null): Promise<boolean> => {
            if (!confirmation) return true;
            finalFocus.current =
                document.activeElement instanceof HTMLElement
                    ? document.activeElement
                    : null;
            const { promise, resolve } = Promise.withResolvers<boolean>();
            setQuestion({ confirmation, answer: resolve });
            return promise;
        },
        [],
    );
    return {
        ask,
        dialog: {
            confirmation: question?.confirmation ?? null,
            onAnswer(confirmed: boolean) {
                question?.answer(confirmed);
                setQuestion(null);
            },
            finalFocus,
        },
    };
}

export { ConfirmationDialog, useConfirmation };
