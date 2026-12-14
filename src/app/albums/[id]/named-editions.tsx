'use client';

import { useState } from 'react';
import type { Dispatch, FormEvent, SetStateAction } from 'react';
import {
    editionChangeSchema,
    formatLabels,
    namedEditionSchema,
    type NamedEdition,
    type OwnedFormat,
} from '../../../library/schemas';
import { readLibraryResponse } from '../../library-response';

type List = 'library' | 'wishlist';

function Formats({
    value,
    onChange,
}: {
    value: OwnedFormat[];
    onChange: (value: OwnedFormat[]) => void;
}) {
    return (
        <div className='format-options'>
            {(Object.keys(formatLabels) as OwnedFormat[]).map((format) => (
                <label key={format}>
                    <input
                        type='checkbox'
                        checked={value.includes(format)}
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
    return result.data;
}

export function NamedEditions({
    id,
    editions,
    setEditions,
    standardSaved,
    standardWished,
}: {
    id: string;
    editions: NamedEdition[];
    setEditions: Dispatch<SetStateAction<NamedEdition[]>>;
    standardSaved: boolean;
    standardWished: boolean;
}) {
    const [name, setName] = useState('');
    const [list, setList] = useState<List>('library');
    const [formats, setFormats] = useState<OwnedFormat[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    function update(edition: NamedEdition | null, editionId: string) {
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
        <section aria-label='Named editions' className='named-editions'>
            <h2>Named editions</h2>
            {editions.map((edition) => (
                <EditionEditor
                    key={edition.id}
                    albumId={id}
                    edition={edition}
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
                />
            ))}
            <form
                className='collection-form'
                aria-label='New edition'
                onSubmit={create}
            >
                <fieldset disabled={busy}>
                    <legend>Create a named edition</legend>
                    <div className='search-field'>
                        <label htmlFor='new-edition-name'>Edition name</label>
                        <input
                            id='new-edition-name'
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                            aria-invalid={Boolean(error)}
                            aria-describedby={
                                error ? 'new-edition-error' : undefined
                            }
                        />
                        <label htmlFor='new-edition-list'>Save to</label>
                        <select
                            id='new-edition-list'
                            value={list}
                            onChange={(event) => {
                                const next = event.target.value;
                                if (next === 'library' || next === 'wishlist')
                                    setList(next);
                            }}
                        >
                            <option value='library'>Library</option>
                            <option value='wishlist'>Wishlist</option>
                        </select>
                    </div>
                    <p className='muted'>
                        {list === 'library'
                            ? 'Choose owned formats.'
                            : 'Choose desired formats, or leave empty for any format.'}
                    </p>
                    <Formats value={formats} onChange={setFormats} />
                    <button className='button' type='submit'>
                        Create edition
                    </button>
                </fieldset>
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
        </section>
    );
}

function EditionEditor({
    albumId,
    edition,
    onUpdate,
    otherSaved,
}: {
    albumId: string;
    edition: NamedEdition;
    onUpdate: (edition: NamedEdition | null, id: string) => void;
    otherSaved: boolean;
}) {
    const [name, setName] = useState(edition.name);
    const [owned, setOwned] = useState<OwnedFormat[]>(
        edition.libraryFormats ?? [],
    );
    const [desired, setDesired] = useState<OwnedFormat[]>(
        edition.wishlistFormats ?? [],
    );
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    async function change(value: unknown, success: string): Promise<boolean> {
        setError('');
        setMessage('');
        setBusy(true);
        try {
            const result = await submitChange(albumId, value);
            onUpdate(result, edition.id);
            setMessage(success);
            return true;
        } catch (caught) {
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

    async function remove(list: List) {
        const otherMembership =
            list === 'library'
                ? edition.wishlistFormats !== null
                : edition.libraryFormats !== null;
        const finalEntry = !otherSaved && !otherMembership;
        if (
            finalEntry &&
            !window.confirm(
                'Remove this album? Its locally stored album metadata and corrections will be deleted.',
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
            if (list === 'library') setOwned([]);
            else setDesired([]);
        }
    }

    return (
        <section
            className='edition-editor'
            aria-label={`${edition.name} edition`}
        >
            <h2>{edition.name}</h2>
            <form
                className='collection-form'
                onSubmit={(event) => {
                    event.preventDefault();
                    void change(
                        { action: 'rename', id: edition.id, name },
                        'Edition renamed.',
                    );
                }}
            >
                <fieldset disabled={busy}>
                    <div className='search-field'>
                        <label htmlFor={`edition-name-${edition.id}`}>
                            Edition name
                        </label>
                        <input
                            id={`edition-name-${edition.id}`}
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                            aria-describedby={
                                error
                                    ? `edition-error-${edition.id}`
                                    : undefined
                            }
                        />
                    </div>
                    <button className='button secondary-button' type='submit'>
                        Rename edition
                    </button>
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
                            list: 'library',
                            formats: owned,
                        },
                        'Library updated.',
                    );
                }}
            >
                <fieldset disabled={busy}>
                    <legend>Owned formats</legend>
                    <Formats value={owned} onChange={setOwned} />
                    <div className='search-actions'>
                        <button className='button' type='submit'>
                            {edition.libraryFormats === null
                                ? 'Add to Library'
                                : 'Save Library changes'}
                        </button>
                        {edition.libraryFormats !== null && (
                            <button
                                className='button secondary-button'
                                type='button'
                                onClick={() => void remove('library')}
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
                <fieldset disabled={busy}>
                    <legend>Desired formats</legend>
                    <p className='muted'>
                        Leave unchecked if any format is acceptable.
                    </p>
                    <Formats value={desired} onChange={setDesired} />
                    <div className='search-actions'>
                        <button className='button' type='submit'>
                            {edition.wishlistFormats === null
                                ? 'Add to Wishlist'
                                : 'Save Wishlist changes'}
                        </button>
                        {edition.wishlistFormats !== null && (
                            <button
                                className='button secondary-button'
                                type='button'
                                onClick={() => void remove('wishlist')}
                            >
                                Remove from Wishlist
                            </button>
                        )}
                    </div>
                </fieldset>
            </form>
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
    );
}
