'use client';

import { useState } from 'react';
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
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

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
        <form className='collection-form' onSubmit={save}>
            <fieldset disabled={busy || disabled || !enabled}>
                <legend>Released-format evidence</legend>
                <p className='muted'>
                    Your evidence records formats known to have been released,
                    not current availability. Missing evidence means unknown.
                    These selections do not change owned or desired formats.
                </p>
                <div className='format-options'>
                    {(Object.keys(formatLabels) as OwnedFormat[]).map(
                        (format) => (
                            <label key={format}>
                                <input
                                    type='checkbox'
                                    checked={selected.includes(format)}
                                    onChange={(event) =>
                                        setSelected((current) =>
                                            event.target.checked
                                                ? [...current, format]
                                                : current.filter(
                                                      (item) => item !== format,
                                                  ),
                                        )
                                    }
                                />{' '}
                                {formatLabels[format]}
                            </label>
                        ),
                    )}
                </div>
                <button className='button secondary-button' type='submit'>
                    Save evidence
                </button>
                {error && (
                    <p className='search-status' role='alert'>
                        {error}
                    </p>
                )}
                {message && (
                    <p className='search-status' role='status'>
                        {message}
                    </p>
                )}
            </fieldset>
            {!enabled && (
                <p className='muted'>
                    Save this album to Library or Wishlist before recording
                    evidence.
                </p>
            )}
        </form>
    );
}
