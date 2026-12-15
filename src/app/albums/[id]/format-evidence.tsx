'use client';

import { Dialog } from '@base-ui/react/dialog';
import { useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { z } from 'zod';
import {
    editionChangeSchema,
    formatLabels,
    namedEditionSchema,
    ownedFormatSchema,
    type NamedEdition,
    type OwnedFormat,
} from '../../../library/schemas';
import { readLibraryResponse } from '../../library-response';

export function FormatEvidence({
    albumId,
    editionId,
    formats,
    enabled,
    disabled,
    onBusyChange,
    onSaved,
}: {
    albumId: string;
    editionId: string | null;
    formats: OwnedFormat[];
    enabled: boolean;
    disabled: boolean;
    onBusyChange: (busy: boolean) => void;
    onSaved: (result: NamedEdition | OwnedFormat[]) => void;
}) {
    const [selected, setSelected] = useState(formats);
    const [savedFormats, setSavedFormats] = useState(formats);
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const errorId = useId();
    const triggerRef = useRef<HTMLButtonElement>(null);
    const firstFormatRef = useRef<HTMLInputElement>(null);

    function formatsChanged(
        draft: OwnedFormat[],
        persisted: OwnedFormat[],
    ): boolean {
        return (
            draft.length !== persisted.length ||
            draft.some((format) => !persisted.includes(format))
        );
    }

    function changeOpen(
        nextOpen: boolean,
        details?: Dialog.Root.ChangeEventDetails,
    ) {
        if (!nextOpen) {
            if (busy) {
                details?.cancel();
                return;
            }
            if (
                formatsChanged(selected, savedFormats) &&
                !window.confirm('Discard unsaved released-Format evidence?')
            ) {
                details?.cancel();
                return;
            }
            setSelected(savedFormats);
            setError('');
            setMessage('');
        }
        setOpen(nextOpen);
    }

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError('');
        setMessage('');
        const change = editionChangeSchema.safeParse({
            action: 'evidence',
            id: editionId,
            formats: selected,
        });
        if (!change.success) {
            setError(
                change.error.issues[0]?.message ?? 'Invalid format evidence.',
            );
            return;
        }
        setBusy(true);
        onBusyChange(true);
        try {
            const response = await fetch(
                `/api/albums/${encodeURIComponent(albumId)}/editions`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(change.data),
                },
            );
            const body = await readLibraryResponse(response, 'Editions');
            const parsed =
                editionId === null
                    ? z.array(ownedFormatSchema).safeParse(body)
                    : namedEditionSchema.safeParse(body);
            if (!parsed.success)
                throw new Error(
                    'Editions returned an invalid response. Please retry.',
                );
            const updatedFormats = Array.isArray(parsed.data)
                ? parsed.data
                : parsed.data.userFormats;
            setSelected(updatedFormats);
            setSavedFormats(updatedFormats);
            onSaved(parsed.data);
            setMessage('Format evidence saved.');
        } catch (caught) {
            setError(
                caught instanceof Error
                    ? caught.message
                    : 'Format evidence could not be saved.',
            );
        } finally {
            setBusy(false);
            onBusyChange(false);
        }
    }

    return (
        <div className='collection-form'>
            <p className='muted'>
                Known released formats:{' '}
                {formats.length
                    ? formats.map((format) => formatLabels[format]).join(', ')
                    : 'Unknown'}
            </p>
            <Dialog.Root open={open} onOpenChange={changeOpen}>
                <button
                    ref={triggerRef}
                    className='button secondary-button'
                    type='button'
                    aria-label='Edit released-format evidence'
                    aria-haspopup='dialog'
                    aria-expanded={open}
                    disabled={disabled}
                    onClick={() => {
                        setSelected(savedFormats);
                        setError('');
                        setMessage('');
                        setOpen(true);
                    }}
                >
                    Edit released-format evidence
                </button>
                <Dialog.Portal>
                    <Dialog.Backdrop className='format-dialog-backdrop' />
                    <Dialog.Popup
                        className='format-dialog'
                        initialFocus={firstFormatRef}
                        finalFocus={triggerRef}
                    >
                        <Dialog.Title>Released-format evidence</Dialog.Title>
                        <Dialog.Description className='muted'>
                            These formats are known to have been released, not
                            current availability. Missing evidence means
                            unknown. These selections do not change owned or
                            desired formats.
                        </Dialog.Description>
                        <form className='collection-form' onSubmit={save}>
                            <fieldset
                                disabled={busy || disabled || !enabled}
                                aria-describedby={error ? errorId : undefined}
                            >
                                <legend>Released-format evidence</legend>
                                <div className='format-options'>
                                    {(
                                        Object.keys(
                                            formatLabels,
                                        ) as OwnedFormat[]
                                    ).map((format, index) => (
                                        <label key={format}>
                                            <input
                                                ref={
                                                    index === 0
                                                        ? firstFormatRef
                                                        : undefined
                                                }
                                                type='checkbox'
                                                checked={selected.includes(
                                                    format,
                                                )}
                                                aria-describedby={
                                                    error ? errorId : undefined
                                                }
                                                onChange={(event) =>
                                                    setSelected((current) =>
                                                        event.target.checked
                                                            ? [
                                                                  ...current,
                                                                  format,
                                                              ]
                                                            : current.filter(
                                                                  (item) =>
                                                                      item !==
                                                                      format,
                                                              ),
                                                    )
                                                }
                                            />{' '}
                                            {formatLabels[format]}
                                        </label>
                                    ))}
                                </div>
                                <button
                                    className='button'
                                    type='submit'
                                    disabled={disabled || !enabled}
                                >
                                    {busy
                                        ? 'Saving evidence...'
                                        : 'Save evidence'}
                                </button>
                            </fieldset>
                            {!enabled && (
                                <p className='muted'>
                                    Save this album to Library or Wishlist
                                    before recording evidence.
                                </p>
                            )}
                            {error && (
                                <p
                                    id={errorId}
                                    className='search-status'
                                    role='alert'
                                >
                                    {error}
                                </p>
                            )}
                            {busy && (
                                <p className='search-status' role='status'>
                                    Saving evidence...
                                </p>
                            )}
                            {message && (
                                <p className='search-status' role='status'>
                                    {message}
                                </p>
                            )}
                        </form>
                        <Dialog.Close
                            className='button secondary-button'
                            aria-disabled={busy}
                        >
                            Close
                        </Dialog.Close>
                    </Dialog.Popup>
                </Dialog.Portal>
            </Dialog.Root>
        </div>
    );
}
