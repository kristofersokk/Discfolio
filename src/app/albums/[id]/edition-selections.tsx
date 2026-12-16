'use client';

import { Dialog } from '@base-ui/react/dialog';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { Album } from '../../../catalog/musicbrainz';
import {
    editionNameSchema,
    editionSelectionsChangeSchema,
    editionSelectionsResponseSchema,
    formatLabels,
    normalizeEditionName,
    type EditionSelection,
    type NamedEdition,
    type OwnedFormat,
    type CatalogRelease,
} from '../../../library/schemas';
import { requestCollectionCountRefresh } from '../../collection-counts';
import { readLibraryResponse } from '../../library-response';
import { AlbumArtwork } from '../../album-artwork';

type List = 'library' | 'wishlist';
type Draft = {
    name: string | null;
    selected: boolean;
    formats: OwnedFormat[];
    removeWish: boolean;
};

function readSelections(value: unknown) {
    const result = editionSelectionsResponseSchema.safeParse(value);
    if (!result.success)
        throw new Error('Editions returned an invalid response. Please retry.');
    return result.data;
}

function makeDraft(
    list: List,
    editions: EditionSelection[],
    catalog: NamedEdition[],
    suggestions: string[],
): Draft[] {
    const named = new Map<string, string>();
    for (const name of [
        ...editions.flatMap((edition) =>
            edition.name === null ? [] : [edition.name],
        ),
        ...catalog.map((edition) => edition.name),
        ...suggestions,
    ]) {
        const key = normalizeEditionName(name);
        if (!named.has(key)) named.set(key, name);
    }
    const names: (string | null)[] = [
        null,
        ...[...named.values()].sort((a, b) => a.localeCompare(b)),
    ];
    return names.map((name) => {
        const edition = editions.find((item) => item.name === name);
        const formats =
            list === 'library'
                ? edition?.libraryFormats
                : edition?.wishlistFormats;
        return {
            name,
            selected: formats != null,
            formats: formats ?? [],
            removeWish: false,
        };
    });
}

function addSuggestions(rows: Draft[], suggestions: string[]): Draft[] {
    const names = new Set(
        rows.flatMap((row) =>
            row.name ? [normalizeEditionName(row.name)] : [],
        ),
    );
    const added: Draft[] = [];
    for (const name of suggestions) {
        const key = normalizeEditionName(name);
        if (names.has(key)) continue;
        names.add(key);
        added.push({ name, selected: false, formats: [], removeWish: false });
    }
    if (!added.length) return rows;
    return [...rows, ...added].sort((a, b) =>
        a.name === null
            ? -1
            : b.name === null
              ? 1
              : a.name.localeCompare(b.name),
    );
}

export function EditionSelections({
    album,
    catalog,
    releases,
    onMembershipChange,
}: {
    album: Album;
    catalog: NamedEdition[];
    releases: CatalogRelease[];
    onMembershipChange: (hasMembership: boolean) => void;
}) {
    const [editions, setEditions] = useState<EditionSelection[]>([]);
    const [membership, setMembership] = useState({
        hasLibrary: false,
        hasWishlist: false,
    });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [list, setList] = useState<List | null>(null);
    const [draft, setDraft] = useState<Draft[]>([]);
    const [initial, setInitial] = useState<Draft[]>([]);
    const [name, setName] = useState('');
    const [busy, setBusy] = useState(false);
    const [statusUnknown, setStatusUnknown] = useState(false);
    const [message, setMessage] = useState('');
    const libraryTrigger = useRef<HTMLButtonElement>(null);
    const wishlistTrigger = useRef<HTMLButtonElement>(null);
    const [lastList, setLastList] = useState<List>('library');
    const suggestions = useMemo(
        () =>
            releases.flatMap((release) => {
                if (release.uncertain || release.standard || release.editionId)
                    return [];
                const prefix = `${album.title} (`;
                if (
                    !release.title.startsWith(prefix) ||
                    !release.title.endsWith(')')
                )
                    return [];
                const name = release.title.slice(prefix.length, -1).trim();
                return /^(?!standard\b).+\bedition$/iu.test(name) &&
                    editionNameSchema.safeParse(name).success
                    ? [name]
                    : [];
            }),
        [album.title, releases],
    );

    const visibleDraft = addSuggestions(draft, suggestions);

    useEffect(() => {
        const controller = new AbortController();
        void (async () => {
            try {
                const response = await fetch(
                    `/api/albums/${encodeURIComponent(album.id)}/selections`,
                    { signal: controller.signal },
                );
                const data = readSelections(
                    await readLibraryResponse(response, 'Editions'),
                );
                if (!controller.signal.aborted) {
                    setEditions(data.editions);
                    setMembership({
                        hasLibrary: data.hasLibrary,
                        hasWishlist: data.hasWishlist,
                    });
                    onMembershipChange(data.hasLibrary || data.hasWishlist);
                }
            } catch (caught) {
                if (!controller.signal.aborted)
                    setError(
                        caught instanceof Error
                            ? caught.message
                            : 'Editions could not be loaded. Please retry.',
                    );
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        })();
        return () => controller.abort();
    }, [album.id, onMembershipChange, attempt]);

    function open(next: List) {
        setLastList(next);
        const rows = makeDraft(next, editions, catalog, suggestions);
        setDraft(rows);
        setInitial(rows);
        setName('');
        setError('');
        setMessage('');
        setList(next);
    }

    function close() {
        if (busy) return;
        if (
            (JSON.stringify(visibleDraft) !==
                JSON.stringify(addSuggestions(initial, suggestions)) ||
                name.trim()) &&
            !window.confirm('Discard unsaved Edition changes?')
        )
            return;
        setList(null);
        if (!statusUnknown) setError('');
    }

    function addEdition() {
        const parsed = editionNameSchema.safeParse(name);
        if (!parsed.success) {
            setError(
                parsed.error.issues[0]?.message ?? 'Enter an Edition name.',
            );
            return;
        }
        if (
            visibleDraft.some(
                (item) =>
                    item.name &&
                    normalizeEditionName(item.name) ===
                        normalizeEditionName(parsed.data),
            )
        ) {
            setError('An Edition with this name already exists.');
            return;
        }
        setDraft((current) =>
            [
                ...current,
                {
                    name: parsed.data,
                    selected: true,
                    formats: [],
                    removeWish: false,
                },
            ].sort((a, b) =>
                a.name === null
                    ? -1
                    : b.name === null
                      ? 1
                      : a.name.localeCompare(b.name),
            ),
        );
        setName('');
        setError('');
    }

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!list) return;
        if (name.trim()) {
            setError('Add the named Edition before saving your selections.');
            return;
        }
        const value = {
            list,
            album: { ...album, credits: album.credits ?? [] },
            selections: draft
                .filter((item) => item.selected)
                .map(({ name: editionName, formats, removeWish }) => ({
                    name: editionName,
                    formats,
                    removeWish,
                })),
        };
        const parsed = editionSelectionsChangeSchema.safeParse(value);
        if (!parsed.success) {
            setError(
                parsed.error.issues[0]?.message ??
                    'Invalid Edition selections.',
            );
            return;
        }
        const removing = editions.some((edition) => {
            const existing =
                list === 'library'
                    ? edition.libraryFormats
                    : edition.wishlistFormats;
            const selected = draft.find((item) => item.name === edition.name);
            return (
                existing !== null &&
                (!selected?.selected ||
                    (list === 'library' &&
                        existing.some(
                            (format) => !selected.formats.includes(format),
                        )))
            );
        });
        if (
            removing &&
            !window.confirm(
                `Remove the deselected unspecified-release ${list === 'library' ? 'Copies' : 'Wishlist preferences'}?`,
            )
        )
            return;
        setBusy(true);
        setError('');
        try {
            const response = await fetch(
                `/api/albums/${encodeURIComponent(album.id)}/selections`,
                {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        ...parsed.data,
                        confirmRemoval: removing,
                    }),
                },
            );
            const data = readSelections(
                await readLibraryResponse(response, 'Editions'),
            );
            setEditions(data.editions);
            setMembership({
                hasLibrary: data.hasLibrary,
                hasWishlist: data.hasWishlist,
            });
            onMembershipChange(data.hasLibrary || data.hasWishlist);
            requestCollectionCountRefresh();
            setList(null);
            setMessage(
                `${list === 'library' ? 'Library' : 'Wishlist'} selections saved.`,
            );
        } catch (caught) {
            if (
                parsed.data.selections.some((selection) => selection.removeWish)
            ) {
                try {
                    const response = await fetch(
                        `/api/albums/${encodeURIComponent(album.id)}/selections`,
                    );
                    const current = readSelections(
                        await readLibraryResponse(response, 'Editions'),
                    );
                    setEditions(current.editions);
                    setMembership({
                        hasLibrary: current.hasLibrary,
                        hasWishlist: current.hasWishlist,
                    });
                    onMembershipChange(
                        current.hasLibrary || current.hasWishlist,
                    );
                    requestCollectionCountRefresh();
                    const actual = current.editions.filter(
                        (edition) => edition.libraryFormats !== null,
                    );
                    const confirmed =
                        actual.length === parsed.data.selections.length &&
                        parsed.data.selections.every((selection) => {
                            const edition = actual.find((item) =>
                                selection.name === null
                                    ? item.name === null
                                    : item.name !== null &&
                                      normalizeEditionName(item.name) ===
                                          normalizeEditionName(selection.name),
                            );
                            return (
                                edition?.libraryFormats?.length ===
                                    selection.formats.length &&
                                selection.formats.every((format) =>
                                    edition.libraryFormats?.includes(format),
                                ) &&
                                (!selection.removeWish ||
                                    edition.wishlistFormats === null)
                            );
                        });
                    if (confirmed) {
                        setList(null);
                        setMessage('Library selections saved.');
                        return;
                    }
                } catch {
                    setStatusUnknown(true);
                    setError(
                        'Wishlist state could not be confirmed. Reload the page before making changes.',
                    );
                    return;
                }
            }
            setError(
                caught instanceof Error
                    ? caught.message
                    : 'Selections could not be saved. Please retry.',
            );
        } finally {
            setBusy(false);
        }
    }

    return (
        <>
            <section className='collection-form' aria-label='Editions'>
                <h2>Editions</h2>
                <div className='edition-cards'>
                    {makeDraft('library', editions, catalog, suggestions).map(
                        (item) => {
                            const catalogEdition = catalog.find(
                                (entry) => entry.name === item.name,
                            );
                            const release = releases.find((entry) =>
                                item.name === null
                                    ? entry.standard
                                    : !entry.uncertain &&
                                      !entry.editionId &&
                                      entry.title ===
                                          `${album.title} (${item.name})`,
                            );
                            return (
                                <article
                                    key={item.name ?? 'standard'}
                                    className='edition-editor'
                                >
                                    <AlbumArtwork
                                        id={album.id}
                                        saved={Boolean(catalogEdition)}
                                        edition={catalogEdition?.id}
                                        release={release?.id}
                                    />
                                    <h3>{item.name ?? 'Standard'}</h3>
                                </article>
                            );
                        },
                    )}
                </div>
            </section>
            <section
                className='album-collection-status'
                aria-label='Edition collection selections'
            >
                <div>
                    <p>
                        {membership.hasLibrary
                            ? 'In your Library'
                            : 'Not in your Library'}
                    </p>
                    <button
                        ref={libraryTrigger}
                        type='button'
                        className='button secondary-button'
                        aria-haspopup='dialog'
                        aria-expanded={list === 'library'}
                        disabled={loading || !!error}
                        onClick={() => open('library')}
                    >
                        Manage Library
                    </button>
                </div>
                <div>
                    <p>
                        {membership.hasWishlist
                            ? 'In your Wishlist'
                            : 'Not in your Wishlist'}
                    </p>
                    <button
                        ref={wishlistTrigger}
                        type='button'
                        className='button secondary-button'
                        aria-haspopup='dialog'
                        aria-expanded={list === 'wishlist'}
                        disabled={loading || !!error}
                        onClick={() => open('wishlist')}
                    >
                        Manage Wishlist
                    </button>
                </div>
                {loading && <p role='status'>Loading Editions...</p>}
                {!list && error && (
                    <div role='alert'>
                        <p>{error}</p>
                        <button
                            type='button'
                            className='button secondary-button'
                            onClick={() => {
                                if (statusUnknown) {
                                    window.location.reload();
                                    return;
                                }
                                setLoading(true);
                                setError('');
                                setAttempt((value) => value + 1);
                            }}
                        >
                            {statusUnknown ? 'Reload page' : 'Retry'}
                        </button>
                    </div>
                )}
                {message && <p role='status'>{message}</p>}
                <Dialog.Root
                    open={list !== null}
                    onOpenChange={(openValue) => {
                        if (!openValue) close();
                    }}
                >
                    <Dialog.Portal>
                        <Dialog.Backdrop className='format-dialog-backdrop' />
                        <Dialog.Popup
                            className='format-dialog'
                            finalFocus={
                                lastList === 'library'
                                    ? libraryTrigger
                                    : wishlistTrigger
                            }
                        >
                            <Dialog.Title>
                                {list === 'library' ? 'Library' : 'Wishlist'}{' '}
                                Editions
                            </Dialog.Title>
                            <Dialog.Description>
                                Select Editions and save your choices.
                            </Dialog.Description>
                            <form className='collection-form' onSubmit={save}>
                                {list === 'library' && (
                                    <p className='muted'>
                                        Digital means owned or downloaded music,
                                        not streaming access alone.
                                    </p>
                                )}
                                {visibleDraft.map((item, index) => (
                                    <fieldset
                                        key={item.name ?? 'standard'}
                                        disabled={busy || statusUnknown}
                                        aria-describedby={
                                            error
                                                ? 'edition-selection-error'
                                                : undefined
                                        }
                                    >
                                        <legend>
                                            <label>
                                                <input
                                                    type='checkbox'
                                                    checked={item.selected}
                                                    onChange={(event) =>
                                                        setDraft((current) =>
                                                            addSuggestions(
                                                                current,
                                                                suggestions,
                                                            ).map((row, i) =>
                                                                i === index
                                                                    ? {
                                                                          ...row,
                                                                          selected:
                                                                              event
                                                                                  .target
                                                                                  .checked,
                                                                      }
                                                                    : row,
                                                            ),
                                                        )
                                                    }
                                                />{' '}
                                                {item.name ?? 'Standard'}
                                            </label>
                                        </legend>
                                        {list === 'library' &&
                                            (editions.find(
                                                (edition) =>
                                                    edition.name === item.name,
                                            )?.libraryCopyCount ?? 0) > 1 && (
                                                <p>
                                                    Multiple unspecified-release
                                                    Copies are saved for this
                                                    Edition.
                                                </p>
                                            )}
                                        {item.selected && (
                                            <>
                                                {list === 'library' &&
                                                    editions.find(
                                                        (edition) =>
                                                            edition.name ===
                                                            item.name,
                                                    )?.wishlistFormats !=
                                                        null && (
                                                        <label>
                                                            <input
                                                                type='checkbox'
                                                                checked={
                                                                    item.removeWish
                                                                }
                                                                onChange={(
                                                                    event,
                                                                ) =>
                                                                    setDraft(
                                                                        (
                                                                            current,
                                                                        ) =>
                                                                            addSuggestions(
                                                                                current,
                                                                                suggestions,
                                                                            ).map(
                                                                                (
                                                                                    row,
                                                                                    i,
                                                                                ) =>
                                                                                    i ===
                                                                                    index
                                                                                        ? {
                                                                                              ...row,
                                                                                              removeWish:
                                                                                                  event
                                                                                                      .target
                                                                                                      .checked,
                                                                                          }
                                                                                        : row,
                                                                            ),
                                                                    )
                                                                }
                                                            />{' '}
                                                            Remove{' '}
                                                            {item.name ??
                                                                'Standard'}{' '}
                                                            from Wishlist
                                                        </label>
                                                    )}
                                                <p>
                                                    {list === 'library'
                                                        ? 'Owned formats (choose at least one)'
                                                        : 'Desired formats (leave empty for any format)'}
                                                </p>
                                                <div className='format-options'>
                                                    {(
                                                        Object.keys(
                                                            formatLabels,
                                                        ) as OwnedFormat[]
                                                    ).map((format) => (
                                                        <label key={format}>
                                                            <input
                                                                type='checkbox'
                                                                checked={item.formats.includes(
                                                                    format,
                                                                )}
                                                                onChange={(
                                                                    event,
                                                                ) =>
                                                                    setDraft(
                                                                        (
                                                                            current,
                                                                        ) =>
                                                                            addSuggestions(
                                                                                current,
                                                                                suggestions,
                                                                            ).map(
                                                                                (
                                                                                    row,
                                                                                    i,
                                                                                ) =>
                                                                                    i ===
                                                                                    index
                                                                                        ? {
                                                                                              ...row,
                                                                                              formats:
                                                                                                  event
                                                                                                      .target
                                                                                                      .checked
                                                                                                      ? [
                                                                                                            ...row.formats,
                                                                                                            format,
                                                                                                        ]
                                                                                                      : row.formats.filter(
                                                                                                            (
                                                                                                                value,
                                                                                                            ) =>
                                                                                                                value !==
                                                                                                                format,
                                                                                                        ),
                                                                                          }
                                                                                        : row,
                                                                            ),
                                                                    )
                                                                }
                                                            />{' '}
                                                            {
                                                                formatLabels[
                                                                    format
                                                                ]
                                                            }
                                                        </label>
                                                    ))}
                                                </div>
                                            </>
                                        )}
                                    </fieldset>
                                ))}
                                <label>
                                    New Edition name{' '}
                                    <input
                                        value={name}
                                        maxLength={200}
                                        disabled={busy || statusUnknown}
                                        onChange={(event) =>
                                            setName(event.target.value)
                                        }
                                    />
                                </label>
                                <button
                                    type='button'
                                    className='button secondary-button'
                                    disabled={busy || statusUnknown}
                                    onClick={addEdition}
                                >
                                    Add named Edition
                                </button>
                                {error && (
                                    <p
                                        id='edition-selection-error'
                                        role='alert'
                                    >
                                        {error}
                                    </p>
                                )}
                                {statusUnknown && (
                                    <button
                                        type='button'
                                        className='button secondary-button'
                                        onClick={() => window.location.reload()}
                                    >
                                        Reload page
                                    </button>
                                )}
                                {busy && (
                                    <p role='status'>Saving selections...</p>
                                )}
                                <button
                                    type='submit'
                                    className='button'
                                    disabled={busy || statusUnknown}
                                >
                                    {busy ? 'Saving...' : 'Save selections'}
                                </button>
                                <button
                                    type='button'
                                    className='button secondary-button'
                                    disabled={busy}
                                    onClick={close}
                                >
                                    Close
                                </button>
                            </form>
                        </Dialog.Popup>
                    </Dialog.Portal>
                </Dialog.Root>
            </section>
        </>
    );
}
