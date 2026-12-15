'use client';

import { Dialog } from '@base-ui/react/dialog';
import { useRef, useState } from 'react';
import type { Dispatch, FormEvent, RefObject, SetStateAction } from 'react';
import {
    editionChangeSchema,
    editionNameConflictMessage,
    editionNameSchema,
    formatLabels,
    namedEditionSchema,
    namedEditionsResponseSchema,
    type NamedEdition,
    type OwnedFormat,
} from '../../../library/schemas';
import { readLibraryResponse } from '../../library-response';
import { requestCollectionCountRefresh } from '../../collection-counts';
import { useListAnimation } from '../../list-animation';
import { FormatEvidence } from './format-evidence';
import { AlbumArtwork } from '../../album-artwork';

type List = 'library' | 'wishlist';

function Formats({
    value,
    onChange,
    errorId,
}: {
    value: OwnedFormat[];
    onChange: (value: OwnedFormat[]) => void;
    errorId?: string | undefined;
}) {
    return (
        <div className='format-options'>
            {(Object.keys(formatLabels) as OwnedFormat[]).map((format) => (
                <label key={format}>
                    <input
                        type='checkbox'
                        checked={value.includes(format)}
                        aria-invalid={errorId ? true : undefined}
                        aria-describedby={errorId}
                        onChange={(event) =>
                            onChange(
                                event.target.checked
                                    ? [...value, format]
                                    : value.filter((item) => item !== format),
                            )
                        }
                    />
                    {formatLabels[format]}
                </label>
            ))}
        </div>
    );
}

async function submitChange(
    albumId: string,
    value: unknown,
): Promise<NamedEdition | null> {
    const parsed = editionChangeSchema.safeParse(value);
    if (!parsed.success)
        throw new Error(
            parsed.error.issues[0]?.message ?? 'Invalid edition update.',
        );
    const response = await fetch(
        `/api/albums/${encodeURIComponent(albumId)}/editions`,
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(parsed.data),
        },
    );
    const result = namedEditionSchema
        .nullable()
        .safeParse(await readLibraryResponse(response, 'Editions'));
    if (!result.success)
        throw new Error('Editions returned an invalid response. Please retry.');
    if (
        parsed.data.action === 'remove' ||
        ((parsed.data.action === 'create' || parsed.data.action === 'save') &&
            result.data !== null)
    )
        requestCollectionCountRefresh();
    return result.data;
}

export function NamedEditions({
    id,
    editions,
    setEditions,
    standardSaved,
    standardWished,
    onAlbumRemoved,
    artworkRevision,
}: {
    id: string;
    editions: NamedEdition[];
    setEditions: Dispatch<SetStateAction<NamedEdition[]>>;
    standardSaved: boolean;
    standardWished: boolean;
    onAlbumRemoved: () => void;
    artworkRevision: number;
}) {
    const [createOpen, setCreateOpen] = useState(false);
    const createTrigger = useRef<HTMLButtonElement>(null);
    const createNameInput = useRef<HTMLInputElement>(null);
    const [name, setName] = useState('');
    const [list, setList] = useState<List>('library');
    const [formats, setFormats] = useState<OwnedFormat[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [errorField, setErrorField] = useState<'name' | 'formats' | null>(
        null,
    );
    const [message, setMessage] = useState('');
    const editionsRef = useListAnimation<HTMLElement>();

    function changeCreateOpen(
        open: boolean,
        details?: Dialog.Root.ChangeEventDetails,
    ) {
        if (!open) {
            if (busy) {
                details?.cancel();
                return;
            }
            if (
                (name !== '' || formats.length > 0) &&
                !window.confirm('Discard unsaved Edition changes?')
            ) {
                details?.cancel();
                return;
            }
            setName('');
            setList('library');
            setFormats([]);
            setError('');
            setErrorField(null);
            setMessage('');
        }
        setCreateOpen(open);
    }

    function update(edition: NamedEdition | null, editionId: string) {
        if (edition === null) onAlbumRemoved();
        setEditions((current) =>
            edition === null
                ? []
                : [
                      ...current.filter((item) => item.id !== editionId),
                      edition,
                  ].sort((a, b) => a.name.localeCompare(b.name)),
        );
    }

    async function create(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError('');
        setErrorField(null);
        setMessage('');
        setBusy(true);
        try {
            const result = await submitChange(id, {
                action: 'create',
                name,
                list,
                formats,
            });
            if (!result)
                throw new Error('Edition was not created. Please retry.');
            update(result, result.id);
            setName('');
            setFormats([]);
            setMessage('Edition created.');
        } catch (caught) {
            if (
                !editionNameSchema.safeParse(name).success ||
                (caught instanceof Error &&
                    caught.message === editionNameConflictMessage)
            )
                setErrorField('name');
            else if (list === 'library' && formats.length === 0)
                setErrorField('formats');
            setError(
                caught instanceof Error
                    ? caught.message
                    : 'Edition creation failed.',
            );
        } finally {
            setBusy(false);
        }
    }

    return (
        <section
            ref={editionsRef}
            aria-label='Named editions'
            className='named-editions'
        >
            <h2>Named editions</h2>
            <Dialog.Root open={createOpen} onOpenChange={changeCreateOpen}>
                <Dialog.Trigger
                    ref={createTrigger}
                    className='button'
                    type='button'
                >
                    Create named edition
                </Dialog.Trigger>
                <Dialog.Portal>
                    <Dialog.Backdrop className='format-dialog-backdrop' />
                    <Dialog.Popup
                        className='format-dialog'
                        initialFocus={createNameInput}
                        finalFocus={createTrigger}
                    >
                        <Dialog.Title>Create named edition</Dialog.Title>
                        <form
                            className='collection-form'
                            aria-label='New edition'
                            onSubmit={create}
                        >
                            <fieldset
                                disabled={busy}
                                aria-describedby={
                                    error ? 'new-edition-error' : undefined
                                }
                            >
                                <legend>Create a named edition</legend>
                                <div className='search-field'>
                                    <label htmlFor='new-edition-name'>
                                        Edition name
                                    </label>
                                    <input
                                        ref={createNameInput}
                                        id='new-edition-name'
                                        value={name}
                                        onChange={(event) =>
                                            setName(event.target.value)
                                        }
                                        aria-invalid={
                                            errorField === 'name' || undefined
                                        }
                                        aria-describedby={
                                            errorField === 'name'
                                                ? 'new-edition-error'
                                                : undefined
                                        }
                                    />
                                    <label htmlFor='new-edition-list'>
                                        Save to
                                    </label>
                                    <select
                                        id='new-edition-list'
                                        value={list}
                                        onChange={(event) => {
                                            const next = event.target.value;
                                            if (
                                                next === 'library' ||
                                                next === 'wishlist'
                                            )
                                                setList(next);
                                        }}
                                    >
                                        <option value='library'>Library</option>
                                        <option value='wishlist'>
                                            Wishlist
                                        </option>
                                    </select>
                                </div>
                                <p className='muted'>
                                    {list === 'library'
                                        ? 'Choose owned formats.'
                                        : 'Choose desired formats, or leave empty for any format.'}
                                </p>
                                <Formats
                                    value={formats}
                                    onChange={setFormats}
                                    errorId={
                                        errorField === 'formats'
                                            ? 'new-edition-error'
                                            : undefined
                                    }
                                />
                                <button
                                    className='button'
                                    type='submit'
                                    aria-disabled={busy}
                                >
                                    {busy
                                        ? 'Creating edition…'
                                        : 'Create edition'}
                                </button>
                            </fieldset>
                            {busy && <p role='status'>Creating edition…</p>}
                            {error && (
                                <p
                                    id='new-edition-error'
                                    role='alert'
                                    className='search-status'
                                >
                                    {error}
                                </p>
                            )}
                            {message && (
                                <p role='status' className='search-status'>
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
            {editions.map((edition) => (
                <EditionEditor
                    key={edition.id}
                    albumId={id}
                    edition={edition}
                    artworkRevision={artworkRevision}
                    onUpdate={update}
                    otherSaved={
                        standardSaved ||
                        standardWished ||
                        editions.some(
                            (other) =>
                                other.id !== edition.id &&
                                (other.libraryFormats !== null ||
                                    other.wishlistFormats !== null),
                        )
                    }
                    focusFallback={createTrigger}
                />
            ))}
        </section>
    );
}

function EditionEditor({
    albumId,
    edition,
    onUpdate,
    otherSaved,
    artworkRevision,
    focusFallback,
}: {
    albumId: string;
    edition: NamedEdition;
    onUpdate: (edition: NamedEdition | null, id: string) => void;
    otherSaved: boolean;
    artworkRevision: number;
    focusFallback: RefObject<HTMLButtonElement | null>;
}) {
    const [open, setOpen] = useState(false);
    const trigger = useRef<HTMLButtonElement>(null);
    const nameInput = useRef<HTMLInputElement>(null);
    const [name, setName] = useState(edition.name);
    const [owned, setOwned] = useState<OwnedFormat[]>(
        edition.libraryFormats ?? [],
    );
    const [desired, setDesired] = useState<OwnedFormat[]>(
        edition.wishlistFormats ?? [],
    );
    const [removeWishOnSave, setRemoveWishOnSave] = useState(false);
    const [wishStatusUnknown, setWishStatusUnknown] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [errorField, setErrorField] = useState<'name' | 'formats' | null>(
        null,
    );
    const [message, setMessage] = useState('');

    function formatsChanged(draft: OwnedFormat[], saved: OwnedFormat[] | null) {
        const current = saved ?? [];
        return (
            draft.length !== current.length ||
            draft.some((format) => !current.includes(format))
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
            const dirty =
                name !== edition.name ||
                formatsChanged(owned, edition.libraryFormats) ||
                formatsChanged(desired, edition.wishlistFormats) ||
                removeWishOnSave;
            if (dirty && !window.confirm('Discard unsaved Edition changes?')) {
                details?.cancel();
                return;
            }
            setName(edition.name);
            setOwned(edition.libraryFormats ?? []);
            setDesired(edition.wishlistFormats ?? []);
            setRemoveWishOnSave(false);
            setError('');
            setErrorField(null);
            setMessage('');
        }
        setOpen(nextOpen);
    }

    async function change(
        value: unknown,
        success: string,
        field: 'name' | 'formats' | null = null,
    ): Promise<boolean> {
        setError('');
        setErrorField(null);
        setMessage('');
        setBusy(true);
        try {
            const result = await submitChange(albumId, value);
            onUpdate(result, edition.id);
            setMessage(success);
            return true;
        } catch (caught) {
            setErrorField(
                caught instanceof Error &&
                    caught.message === editionNameConflictMessage
                    ? 'name'
                    : field,
            );
            setError(
                caught instanceof Error
                    ? caught.message
                    : 'Edition update failed.',
            );
            return false;
        } finally {
            setBusy(false);
        }
    }

    async function remove(list: List, emptyLibrarySubmission = false) {
        const hasUnsavedChanges =
            name !== edition.name ||
            (!emptyLibrarySubmission &&
                formatsChanged(owned, edition.libraryFormats)) ||
            formatsChanged(desired, edition.wishlistFormats) ||
            removeWishOnSave;
        if (
            hasUnsavedChanges &&
            !window.confirm('Discard unsaved Edition changes?')
        )
            return;
        if (hasUnsavedChanges) {
            setName(edition.name);
            setOwned(edition.libraryFormats ?? []);
            setDesired(edition.wishlistFormats ?? []);
            setRemoveWishOnSave(false);
        }
        const otherMembership =
            list === 'library'
                ? edition.wishlistFormats !== null
                : edition.libraryFormats !== null;
        const finalEntry = !otherSaved && !otherMembership;
        if (
            finalEntry &&
            !window.confirm(
                'Remove this album? Its locally stored album metadata and corrections will be deleted, along with cached artwork.',
            )
        )
            return;
        if (
            await change(
                {
                    action: 'remove',
                    id: edition.id,
                    list,
                    confirmRemoval: finalEntry,
                },
                'Edition removed from list.',
            )
        ) {
            if (finalEntry) setOpen(false);
            if (list === 'library') {
                setOwned([]);
                setRemoveWishOnSave(false);
            } else {
                setDesired([]);
                setRemoveWishOnSave(false);
            }
        }
    }

    async function saveOwned() {
        setError('');
        setErrorField(null);
        setMessage('');
        setBusy(true);
        let ownershipSaved = false;
        let removalUnconfirmed = false;
        try {
            const result = await submitChange(albumId, {
                action: 'save',
                id: edition.id,
                list: 'library',
                formats: owned,
            });
            if (!result || result.libraryFormats === null)
                throw new Error(
                    'Library did not save ownership. Please retry.',
                );
            onUpdate(result, edition.id);
            ownershipSaved = true;
            if (
                edition.wishlistFormats !== null &&
                removeWishOnSave &&
                !wishStatusUnknown
            ) {
                try {
                    const updated = await submitChange(albumId, {
                        action: 'remove',
                        id: edition.id,
                        list: 'wishlist',
                    });
                    if (!updated || updated.wishlistFormats !== null)
                        throw new Error('Wishlist removal was not confirmed.');
                    onUpdate(updated, edition.id);
                } catch (removalError) {
                    let current: NamedEdition | undefined;
                    try {
                        const response = await fetch(
                            `/api/albums/${encodeURIComponent(albumId)}/editions`,
                        );
                        const result = namedEditionsResponseSchema.parse(
                            await readLibraryResponse(response, 'Editions'),
                        );
                        current = result.editions.find(
                            (item) => item.id === edition.id,
                        );
                        if (!current) throw new Error('Edition not found.');
                    } catch {
                        setWishStatusUnknown(true);
                        setRemoveWishOnSave(false);
                        removalUnconfirmed = true;
                        throw new Error(
                            'Reload the page before changing the Wishlist.',
                        );
                    }
                    onUpdate(current, edition.id);
                    setDesired(current.wishlistFormats ?? []);
                    if (current.wishlistFormats !== null) throw removalError;
                    requestCollectionCountRefresh();
                }
                setDesired([]);
                setRemoveWishOnSave(false);
                setMessage('Library updated. Edition removed from Wishlist.');
            } else {
                setMessage('Library updated.');
            }
        } catch (caught) {
            if (owned.length === 0) setErrorField('formats');
            setError(
                `${removalUnconfirmed ? 'Library updated, but Wishlist state could not be confirmed. ' : ownershipSaved ? 'Library updated, but Wishlist removal failed. ' : ''}${
                    caught instanceof Error
                        ? caught.message
                        : 'Edition update failed.'
                }`,
            );
        } finally {
            setBusy(false);
        }
    }

    return (
        <section
            className='edition-editor'
            aria-label={`${edition.name} edition`}
        >
            <div className='named-edition-summary'>
                <AlbumArtwork
                    id={albumId}
                    saved
                    edition={edition.id}
                    revision={artworkRevision}
                />
                <div>
                    <h3>{edition.name}</h3>
                    <p>
                        Library:{' '}
                        {edition.libraryFormats === null
                            ? 'Not saved'
                            : edition.libraryFormats
                                  .map((format) => formatLabels[format])
                                  .join(', ')}
                    </p>
                    <p>
                        Wishlist:{' '}
                        {edition.wishlistFormats === null
                            ? 'Not wanted'
                            : edition.wishlistFormats.length === 0
                              ? 'Any format'
                              : edition.wishlistFormats
                                    .map((format) => formatLabels[format])
                                    .join(', ')}
                    </p>
                </div>
            </div>
            <FormatEvidence
                albumId={albumId}
                editionId={edition.id}
                formats={edition.userFormats}
                enabled
                disabled={busy}
                onBusyChange={setBusy}
                onSaved={(result) => {
                    if (!Array.isArray(result)) onUpdate(result, edition.id);
                }}
            />
            <Dialog.Root open={open} onOpenChange={changeOpen}>
                <Dialog.Trigger
                    ref={trigger}
                    className='button secondary-button'
                    type='button'
                >
                    Edit edition
                </Dialog.Trigger>
                <Dialog.Portal>
                    <Dialog.Backdrop className='format-dialog-backdrop' />
                    <Dialog.Popup
                        className='format-dialog'
                        initialFocus={nameInput}
                        finalFocus={() =>
                            trigger.current ?? focusFallback.current
                        }
                    >
                        <Dialog.Title>Edit {edition.name} edition</Dialog.Title>
                        <section
                            className='edition-editor-dialog'
                            aria-label={`${edition.name} edition settings`}
                        >
                            <form
                                className='collection-form'
                                onSubmit={(event) => {
                                    event.preventDefault();
                                    void change(
                                        {
                                            action: 'rename',
                                            id: edition.id,
                                            name,
                                        },
                                        'Edition renamed.',
                                        editionNameSchema.safeParse(name)
                                            .success
                                            ? null
                                            : 'name',
                                    );
                                }}
                            >
                                <fieldset
                                    disabled={busy || wishStatusUnknown}
                                    aria-describedby={
                                        error
                                            ? `edition-error-${edition.id}`
                                            : undefined
                                    }
                                >
                                    <div className='search-field'>
                                        <label
                                            htmlFor={`edition-name-${edition.id}`}
                                        >
                                            Edition name
                                        </label>
                                        <input
                                            ref={nameInput}
                                            id={`edition-name-${edition.id}`}
                                            value={name}
                                            onChange={(event) =>
                                                setName(event.target.value)
                                            }
                                            aria-invalid={
                                                errorField === 'name' ||
                                                undefined
                                            }
                                            aria-describedby={
                                                errorField === 'name'
                                                    ? `edition-error-${edition.id}`
                                                    : undefined
                                            }
                                        />
                                    </div>
                                    <button
                                        className='button secondary-button'
                                        type='submit'
                                    >
                                        {busy
                                            ? 'Saving edition…'
                                            : 'Rename edition'}
                                    </button>
                                </fieldset>
                            </form>
                            <form
                                className='collection-form'
                                onSubmit={(event) => {
                                    event.preventDefault();
                                    if (
                                        edition.libraryFormats !== null &&
                                        owned.length === 0
                                    ) {
                                        void remove('library', true);
                                        return;
                                    }
                                    void saveOwned();
                                }}
                            >
                                <fieldset
                                    disabled={busy || wishStatusUnknown}
                                    aria-describedby={
                                        error
                                            ? `edition-error-${edition.id}`
                                            : undefined
                                    }
                                >
                                    <legend>Owned formats</legend>
                                    <Formats
                                        value={owned}
                                        onChange={setOwned}
                                        errorId={
                                            error
                                                ? `edition-error-${edition.id}`
                                                : undefined
                                        }
                                    />
                                    {edition.wishlistFormats !== null &&
                                        !wishStatusUnknown &&
                                        (edition.libraryFormats === null ||
                                            owned.length > 0) && (
                                            <div className='format-options'>
                                                <label>
                                                    <input
                                                        type='checkbox'
                                                        checked={
                                                            removeWishOnSave
                                                        }
                                                        onChange={(event) =>
                                                            setRemoveWishOnSave(
                                                                event.target
                                                                    .checked,
                                                            )
                                                        }
                                                    />
                                                    Remove from Wishlist
                                                </label>
                                            </div>
                                        )}
                                    <div className='search-actions'>
                                        <button
                                            className='button'
                                            type='submit'
                                        >
                                            {busy
                                                ? 'Saving Library…'
                                                : edition.libraryFormats ===
                                                    null
                                                  ? 'Add to Library'
                                                  : 'Save Library changes'}
                                        </button>
                                        {edition.libraryFormats !== null && (
                                            <button
                                                className='button secondary-button'
                                                type='button'
                                                onClick={() =>
                                                    void remove('library')
                                                }
                                            >
                                                Remove from Library
                                            </button>
                                        )}
                                    </div>
                                </fieldset>
                            </form>
                            <form
                                className='collection-form'
                                onSubmit={(event) => {
                                    event.preventDefault();
                                    void change(
                                        {
                                            action: 'save',
                                            id: edition.id,
                                            list: 'wishlist',
                                            formats: desired,
                                        },
                                        'Wishlist updated.',
                                    );
                                }}
                            >
                                <fieldset
                                    disabled={busy || wishStatusUnknown}
                                    aria-describedby={
                                        error
                                            ? `edition-error-${edition.id}`
                                            : undefined
                                    }
                                >
                                    <legend>Desired formats</legend>
                                    <p className='muted'>
                                        Leave unchecked if any format is
                                        acceptable.
                                    </p>
                                    <Formats
                                        value={desired}
                                        onChange={setDesired}
                                    />
                                    <div className='search-actions'>
                                        <button
                                            className='button'
                                            type='submit'
                                        >
                                            {busy
                                                ? 'Saving Wishlist…'
                                                : edition.wishlistFormats ===
                                                    null
                                                  ? 'Add to Wishlist'
                                                  : 'Save Wishlist changes'}
                                        </button>
                                        {edition.wishlistFormats !== null && (
                                            <button
                                                className='button secondary-button'
                                                type='button'
                                                onClick={() =>
                                                    void remove('wishlist')
                                                }
                                            >
                                                Remove from Wishlist
                                            </button>
                                        )}
                                    </div>
                                </fieldset>
                            </form>
                            {busy && (
                                <p role='status'>Saving Edition changes…</p>
                            )}
                            {error && (
                                <p
                                    id={`edition-error-${edition.id}`}
                                    role='alert'
                                    className='search-status'
                                >
                                    {error}
                                </p>
                            )}
                            {message && (
                                <p role='status' className='search-status'>
                                    {message}
                                </p>
                            )}
                        </section>
                        <Dialog.Close
                            className='button secondary-button'
                            aria-disabled={busy}
                        >
                            Close
                        </Dialog.Close>
                    </Dialog.Popup>
                </Dialog.Portal>
            </Dialog.Root>
        </section>
    );
}
