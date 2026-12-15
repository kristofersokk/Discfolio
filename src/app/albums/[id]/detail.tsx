'use client';

import Link from 'next/link';
import { Dialog } from '@base-ui/react/dialog';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { z } from 'zod';
import type { Album } from '../../../catalog/musicbrainz';
import {
    formatLabels,
    libraryChangeSchema,
    namedEditionsResponseSchema,
    refreshCursorSchema,
    wishlistChangeSchema,
    type NamedEdition,
    type OwnedFormat,
    type RefreshCursor,
} from '../../../library/schemas';
import { AlbumArtwork } from '../../album-artwork';
import { ArtistCredits } from '../../artist-credits';
import { NamedEditions } from './named-editions';
import { FormatEvidence } from './format-evidence';
import { CatalogReleases } from './catalog-releases';
import { requestCollectionCountRefresh } from '../../collection-counts';
import { readAlbum, readCatalogResponse } from '../../catalog-response';
import {
    readLibraryResponse,
    readSavedAlbum,
    readWishedAlbum,
} from '../../library-response';

export function AlbumDetail({
    id,
    fromArtist,
}: {
    id: string;
    fromArtist: string | null;
}) {
    const [album, setAlbum] = useState<Album | null>(null);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [saved, setSaved] = useState(false);
    const [formats, setFormats] = useState<OwnedFormat[]>([]);
    const [savedFormats, setSavedFormats] = useState<OwnedFormat[]>([]);
    const [wished, setWished] = useState(false);
    const [removeWishOnSave, setRemoveWishOnSave] = useState(false);
    const [wishStatusUnknown, setWishStatusUnknown] = useState(false);
    const [editions, setEditions] = useState<NamedEdition[]>([]);
    const [userFormats, setUserFormats] = useState<OwnedFormat[]>([]);
    const [desiredFormats, setDesiredFormats] = useState<OwnedFormat[]>([]);
    const [savedDesiredFormats, setSavedDesiredFormats] = useState<
        OwnedFormat[]
    >([]);
    const [libraryOpen, setLibraryOpen] = useState(false);
    const [wishlistOpen, setWishlistOpen] = useState(false);
    const libraryTrigger = useRef<HTMLButtonElement>(null);
    const wishlistTrigger = useRef<HTMLButtonElement>(null);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const [saveError, setSaveError] = useState('');
    const [wishMessage, setWishMessage] = useState('');
    const [wishError, setWishError] = useState('');
    const [artworkRevision, setArtworkRevision] = useState(0);
    const [catalogRevision, setCatalogRevision] = useState(0);
    const [catalogComplete, setCatalogComplete] = useState(false);
    const [refreshMessage, setRefreshMessage] = useState('');
    const [refreshError, setRefreshError] = useState('');
    const [refreshing, setRefreshing] = useState(false);
    const refreshCursor = useRef<RefreshCursor | undefined>(undefined);
    const artworkChanged = useCallback(
        () => setArtworkRevision((value) => value + 1),
        [],
    );

    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            setError('');
            try {
                const [savedResponse, wishedResponse, editionsResponse] =
                    await Promise.all([
                        fetch(`/api/library/${encodeURIComponent(id)}`, {
                            signal: controller.signal,
                        }),
                        fetch(`/api/wishlist/${encodeURIComponent(id)}`, {
                            signal: controller.signal,
                        }),
                        fetch(
                            `/api/albums/${encodeURIComponent(id)}/editions`,
                            {
                                signal: controller.signal,
                            },
                        ),
                    ]);
                const savedAlbum = readSavedAlbum(
                    await readLibraryResponse(savedResponse),
                );
                const wishedAlbum = readWishedAlbum(
                    await readLibraryResponse(wishedResponse, 'Wishlist'),
                );
                const namedResult = namedEditionsResponseSchema.safeParse(
                    await readLibraryResponse(editionsResponse, 'Editions'),
                );
                if (!namedResult.success)
                    throw new Error(
                        'Editions returned an invalid response. Please retry.',
                    );
                if (controller.signal.aborted) return;
                setSaved(savedAlbum !== null);
                setFormats(savedAlbum?.formats ?? []);
                setSavedFormats(savedAlbum?.formats ?? []);
                setWished(wishedAlbum !== null);
                setWishStatusUnknown(false);
                setRemoveWishOnSave(false);
                setDesiredFormats(wishedAlbum?.formats ?? []);
                setSavedDesiredFormats(wishedAlbum?.formats ?? []);
                setEditions(namedResult.data.editions);
                setUserFormats(namedResult.data.userFormats);
                if (savedAlbum) {
                    setAlbum(savedAlbum);
                } else if (wishedAlbum) {
                    setAlbum(wishedAlbum);
                } else if (namedResult.data.album) {
                    setAlbum(namedResult.data.album);
                } else {
                    const response = await fetch(
                        `/api/albums/${encodeURIComponent(id)}`,
                        {
                            signal: controller.signal,
                        },
                    );
                    const result = readAlbum(
                        await readCatalogResponse(response),
                    );
                    if (!controller.signal.aborted) setAlbum(result);
                }
            } catch (caught) {
                if (!controller.signal.aborted) {
                    setError(
                        caught instanceof Error
                            ? caught.message
                            : 'The album could not be loaded. Please retry.',
                    );
                }
            }
        }
        void load();
        return () => controller.abort();
    }, [id, attempt]);

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setMessage('');
        setSaveError('');
        const removing = saved && formats.length === 0;
        if (
            removing &&
            !wished &&
            !editions.some(
                (edition) =>
                    edition.libraryFormats !== null ||
                    edition.wishlistFormats !== null,
            ) &&
            !window.confirm(
                'Remove this album from your Library? Its locally stored album metadata and corrections will be deleted, along with cached artwork.',
            )
        )
            return;
        const change = libraryChangeSchema.safeParse({
            mode: saved ? 'replace' : 'add',
            formats,
            confirmRemoval:
                removing &&
                !wished &&
                !editions.some(
                    (edition) =>
                        edition.libraryFormats !== null ||
                        edition.wishlistFormats !== null,
                ),
        });
        if (!change.success) {
            setSaveError(
                change.error.issues[0]?.message ?? 'Invalid Library update.',
            );
            return;
        }
        setSaving(true);
        let ownershipSaved = false;
        let removalUnconfirmed = false;
        try {
            const response = await fetch(
                `/api/library/${encodeURIComponent(id)}`,
                {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(change.data),
                },
            );
            const result = readSavedAlbum(await readLibraryResponse(response));
            if (!removing && !result)
                throw new Error(
                    'Library did not save ownership. Please retry.',
                );
            requestCollectionCountRefresh();
            setSaved(result !== null);
            setFormats(result?.formats ?? []);
            setSavedFormats(result?.formats ?? []);
            if (result) setAlbum((current) => current ?? result);
            else if (change.data.confirmRemoval) {
                setEditions([]);
                setUserFormats([]);
            }
            if (!result) setRemoveWishOnSave(false);
            ownershipSaved = result !== null;
            if (result && wished && removeWishOnSave && !wishStatusUnknown) {
                try {
                    const wishResponse = await fetch(
                        `/api/wishlist/${encodeURIComponent(id)}`,
                        {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ action: 'remove' }),
                        },
                    );
                    const wishResult = readWishedAlbum(
                        await readLibraryResponse(wishResponse, 'Wishlist'),
                    );
                    if (wishResult)
                        throw new Error('Wishlist removal was not confirmed.');
                    requestCollectionCountRefresh();
                } catch (removalError) {
                    let currentWish;
                    try {
                        currentWish = readWishedAlbum(
                            await readLibraryResponse(
                                await fetch(
                                    `/api/wishlist/${encodeURIComponent(id)}`,
                                ),
                                'Wishlist',
                            ),
                        );
                    } catch {
                        setWishStatusUnknown(true);
                        setRemoveWishOnSave(false);
                        removalUnconfirmed = true;
                        throw new Error(
                            'Reload the page before changing the Wishlist.',
                        );
                    }
                    setWished(currentWish !== null);
                    setDesiredFormats(currentWish?.formats ?? []);
                    setSavedDesiredFormats(currentWish?.formats ?? []);
                    if (currentWish) throw removalError;
                    requestCollectionCountRefresh();
                }
                setWished(false);
                setDesiredFormats([]);
                setSavedDesiredFormats([]);
                setRemoveWishOnSave(false);
                setWishMessage('Album removed from Wishlist.');
            }
            setMessage(
                result ? 'Library updated.' : 'Album removed from Library.',
            );
            setRemoveWishOnSave(false);
        } catch (caught) {
            setSaveError(
                `${removalUnconfirmed ? 'Library updated, but Wishlist state could not be confirmed. ' : ownershipSaved ? 'Library updated, but Wishlist removal failed. ' : ''}${
                    caught instanceof Error
                        ? caught.message
                        : 'Library update failed.'
                }`,
            );
        } finally {
            setSaving(false);
        }
    }

    async function saveWish(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        await updateWish(false);
    }

    async function refreshCatalog() {
        setRefreshing(true);
        setRefreshMessage('');
        setRefreshError('');
        const key = `discfolio-refresh:${id}`;
        let cursor = refreshCursor.current;
        try {
            try {
                const stored = sessionStorage.getItem(key);
                if (!cursor && stored) {
                    const parsed = refreshCursorSchema.safeParse(
                        JSON.parse(stored),
                    );
                    if (parsed.success) cursor = parsed.data;
                }
            } catch {}
            let result: { incomplete: boolean; next: RefreshCursor | null };
            do {
                setRefreshMessage(
                    cursor?.phase === 'releases'
                        ? `Refreshing catalog releases from ${cursor.offset}...`
                        : cursor?.phase === 'eligibility'
                          ? `Checking release eligibility from ${cursor.offset}...`
                          : cursor?.phase === 'artwork'
                            ? `Refreshing artwork: ${cursor.processed} sources checked...`
                            : cursor?.phase === 'album-artwork'
                              ? 'Refreshing album artwork...'
                              : 'Refreshing album metadata...',
                );
                const response = await fetch(
                    `/api/albums/${encodeURIComponent(id)}/refresh`,
                    {
                        method: 'POST',
                        ...(cursor
                            ? {
                                  headers: {
                                      'Content-Type': 'application/json',
                                  },
                                  body: JSON.stringify(cursor),
                              }
                            : {}),
                    },
                );
                if (response.status === 409 && cursor) {
                    cursor = undefined;
                    refreshCursor.current = undefined;
                    try {
                        sessionStorage.removeItem(key);
                    } catch {}
                }
                result = z
                    .object({
                        incomplete: z.boolean(),
                        next: refreshCursorSchema.nullable(),
                    })
                    .parse(
                        await readLibraryResponse(response, 'Catalog refresh'),
                    );
                cursor = result.next ?? undefined;
                refreshCursor.current = cursor;
                try {
                    if (cursor)
                        sessionStorage.setItem(key, JSON.stringify(cursor));
                    else sessionStorage.removeItem(key);
                } catch {}
            } while (cursor);
            const updated = namedEditionsResponseSchema.parse(
                await readLibraryResponse(
                    await fetch(
                        `/api/albums/${encodeURIComponent(id)}/editions`,
                    ),
                    'Editions',
                ),
            );
            if (updated.album) setAlbum(updated.album);
            setCatalogComplete(!result.incomplete);
            setCatalogRevision((value) => value + 1);
            artworkChanged();
            setRefreshMessage(
                result.incomplete
                    ? 'Catalog refresh is incomplete. Some information could not be updated; please retry.'
                    : 'Catalog metadata refreshed.',
            );
        } catch (caught) {
            if (cursor) {
                setCatalogComplete(false);
                setCatalogRevision((value) => value + 1);
                artworkChanged();
                try {
                    const updated = namedEditionsResponseSchema.parse(
                        await readLibraryResponse(
                            await fetch(
                                `/api/albums/${encodeURIComponent(id)}/editions`,
                            ),
                            'Editions',
                        ),
                    );
                    if (updated.album) setAlbum(updated.album);
                } catch {}
            }
            setRefreshError(
                `${cursor ? 'Catalog refresh is incomplete. Progress was saved; please retry. ' : ''}${
                    caught instanceof Error
                        ? caught.message
                        : 'Catalog refresh failed. Please retry.'
                }`,
            );
        } finally {
            setRefreshing(false);
        }
    }

    async function updateWish(remove: boolean) {
        setWishMessage('');
        setWishError('');
        if (
            remove &&
            !saved &&
            !editions.some(
                (edition) =>
                    edition.libraryFormats !== null ||
                    edition.wishlistFormats !== null,
            ) &&
            !window.confirm(
                'Remove this album from your Wishlist? Its locally stored album metadata and corrections will be deleted, along with cached artwork.',
            )
        )
            return;
        const change = wishlistChangeSchema.safeParse(
            remove
                ? {
                      action: 'remove',
                      confirmRemoval:
                          !saved &&
                          !editions.some(
                              (edition) =>
                                  edition.libraryFormats !== null ||
                                  edition.wishlistFormats !== null,
                          ),
                  }
                : { action: 'save', formats: desiredFormats },
        );
        if (!change.success) {
            setWishError(
                change.error.issues[0]?.message ?? 'Invalid Wishlist update.',
            );
            return;
        }
        setSaving(true);
        try {
            const response = await fetch(
                `/api/wishlist/${encodeURIComponent(id)}`,
                {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(change.data),
                },
            );
            const result = readWishedAlbum(
                await readLibraryResponse(response, 'Wishlist'),
            );
            requestCollectionCountRefresh();
            if (!remove && !result)
                throw new Error(
                    'Wishlist did not save the entry. Please retry.',
                );
            if (remove && result)
                throw new Error(
                    'Wishlist removal was not confirmed. Please retry.',
                );
            setWished(result !== null);
            setDesiredFormats(result?.formats ?? []);
            setSavedDesiredFormats(result?.formats ?? []);
            if (!result) setRemoveWishOnSave(false);
            if (result) setAlbum((current) => current ?? result);
            else if (
                change.data.action === 'remove' &&
                change.data.confirmRemoval
            ) {
                setEditions([]);
                setUserFormats([]);
            }
            setWishMessage(
                result ? 'Wishlist updated.' : 'Album removed from Wishlist.',
            );
        } catch (caught) {
            setWishError(
                caught instanceof Error
                    ? caught.message
                    : 'Wishlist update failed.',
            );
        } finally {
            setSaving(false);
        }
    }

    const hasSavedEntry =
        saved ||
        wished ||
        editions.some(
            (edition) =>
                edition.libraryFormats !== null ||
                edition.wishlistFormats !== null,
        );
    const formatsChanged = (draft: OwnedFormat[], persisted: OwnedFormat[]) =>
        draft.length !== persisted.length ||
        draft.some((format) => !persisted.includes(format));

    function changeLibraryOpen(
        open: boolean,
        details?: Dialog.Root.ChangeEventDetails,
    ) {
        if (!open) {
            if (saving) {
                details?.cancel();
                return;
            }
            if (
                (formatsChanged(formats, savedFormats) || removeWishOnSave) &&
                !window.confirm('Discard unsaved Library changes?')
            ) {
                details?.cancel();
                return;
            }
            setFormats(savedFormats);
            setRemoveWishOnSave(false);
        }
        setLibraryOpen(open);
    }

    function changeWishlistOpen(
        open: boolean,
        details?: Dialog.Root.ChangeEventDetails,
    ) {
        if (!open) {
            if (saving) {
                details?.cancel();
                return;
            }
            if (
                formatsChanged(desiredFormats, savedDesiredFormats) &&
                !window.confirm('Discard unsaved Wishlist changes?')
            ) {
                details?.cancel();
                return;
            }
            setDesiredFormats(savedDesiredFormats);
        }
        setWishlistOpen(open);
    }

    return (
        <section className='album-detail'>
            {fromArtist && (
                <>
                    <Link
                        className='back-link'
                        href={`/artists/${fromArtist}`}
                        scroll={false}
                    >
                        Back to artist
                    </Link>
                    {' · '}
                </>
            )}
            <Link className='back-link' href='/search'>
                Back to search
            </Link>
            {' · '}
            <Link className='back-link' href='/'>
                Library
            </Link>
            {' · '}
            <Link className='back-link' href='/wishlist'>
                Wishlist
            </Link>
            {album ? (
                <>
                    <AlbumArtwork
                        key={album.id}
                        id={album.id}
                        saved={hasSavedEntry}
                        edition={
                            saved || wished
                                ? 'standard'
                                : editions.find(
                                      (edition) =>
                                          edition.libraryFormats !== null ||
                                          edition.wishlistFormats !== null,
                                  )?.id
                        }
                        revision={artworkRevision}
                    />
                    <h1>{album.title}</h1>
                    <p className='muted'>
                        <ArtistCredits
                            credits={album.credits}
                            fallback={album.artist}
                        />
                        {album.year ? ` · ${album.year}` : ''}
                    </p>
                    <section
                        className='album-collection-status'
                        aria-label='Standard edition collection status'
                    >
                        <div>
                            <p>
                                {saved
                                    ? `In your Library: ${savedFormats.map((format) => formatLabels[format]).join(', ')}`
                                    : 'Not in your Library'}
                            </p>
                            <button
                                type='button'
                                ref={libraryTrigger}
                                className='button secondary-button'
                                aria-haspopup='dialog'
                                aria-expanded={libraryOpen}
                                disabled={saving}
                                onClick={() => changeLibraryOpen(true)}
                            >
                                {saved ? 'Edit Library' : 'Manage Library'}
                            </button>
                            {!libraryOpen && message && (
                                <p role='status'>{message}</p>
                            )}
                            {!libraryOpen && saveError && (
                                <p role='alert'>{saveError}</p>
                            )}
                        </div>
                        <div>
                            <p>
                                {wishStatusUnknown
                                    ? 'Wishlist status unknown. Reload to check.'
                                    : wished
                                      ? `In your Wishlist: ${savedDesiredFormats.length ? savedDesiredFormats.map((format) => formatLabels[format]).join(', ') : 'Any format'}`
                                      : 'Not in your Wishlist'}
                            </p>
                            <button
                                type='button'
                                ref={wishlistTrigger}
                                className='button secondary-button'
                                aria-haspopup='dialog'
                                aria-expanded={wishlistOpen}
                                disabled={saving}
                                onClick={() => changeWishlistOpen(true)}
                            >
                                {wished ? 'Edit Wishlist' : 'Manage Wishlist'}
                            </button>
                            {!wishlistOpen && wishMessage && (
                                <p role='status'>{wishMessage}</p>
                            )}
                            {!wishlistOpen && wishError && (
                                <p role='alert'>{wishError}</p>
                            )}
                            {wishStatusUnknown && (
                                <button
                                    type='button'
                                    className='button secondary-button'
                                    onClick={() => window.location.reload()}
                                >
                                    Reload page
                                </button>
                            )}
                        </div>
                    </section>
                    {hasSavedEntry && (
                        <div className='collection-form'>
                            <button
                                type='button'
                                className='button secondary-button'
                                disabled={saving || refreshing}
                                onClick={() => void refreshCatalog()}
                            >
                                Refresh catalog metadata
                            </button>
                            {refreshing && (
                                <p role='status'>
                                    Refreshing catalog metadata...
                                </p>
                            )}
                            {refreshMessage && (
                                <p role='status'>{refreshMessage}</p>
                            )}
                            {refreshError && <p role='alert'>{refreshError}</p>}
                        </div>
                    )}
                    <FormatEvidence
                        key={hasSavedEntry ? 'saved' : 'unsaved'}
                        albumId={id}
                        editionId={null}
                        formats={userFormats}
                        enabled={hasSavedEntry}
                        disabled={saving}
                        onBusyChange={setSaving}
                        onSaved={(result) => {
                            if (Array.isArray(result)) setUserFormats(result);
                        }}
                    />
                    <Dialog.Root
                        open={libraryOpen}
                        onOpenChange={changeLibraryOpen}
                    >
                        <Dialog.Portal>
                            <Dialog.Backdrop className='format-dialog-backdrop' />
                            <Dialog.Popup
                                className='format-dialog'
                                finalFocus={libraryTrigger}
                            >
                                <Dialog.Title>
                                    {saved ? 'Edit Library' : 'Add to Library'}
                                </Dialog.Title>
                                <form
                                    className='collection-form'
                                    onSubmit={save}
                                >
                                    <fieldset
                                        disabled={saving || wishStatusUnknown}
                                        aria-describedby={
                                            saveError
                                                ? 'library-error'
                                                : undefined
                                        }
                                    >
                                        <legend>Owned formats</legend>
                                        <p className='muted'>
                                            Digital means owned or downloaded
                                            music, not streaming access alone.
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
                                                        aria-describedby={
                                                            saveError
                                                                ? 'library-error'
                                                                : undefined
                                                        }
                                                        checked={formats.includes(
                                                            format,
                                                        )}
                                                        onChange={(event) =>
                                                            setFormats(
                                                                (current) =>
                                                                    event.target
                                                                        .checked
                                                                        ? [
                                                                              ...current,
                                                                              format,
                                                                          ]
                                                                        : current.filter(
                                                                              (
                                                                                  item,
                                                                              ) =>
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
                                        {wished &&
                                            !wishStatusUnknown &&
                                            (!saved || formats.length > 0) && (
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
                                        <button
                                            className='button'
                                            type='submit'
                                        >
                                            {saving
                                                ? 'Saving Library...'
                                                : saved
                                                  ? 'Save changes'
                                                  : 'Add to Library'}
                                        </button>
                                    </fieldset>
                                    {saveError && (
                                        <p
                                            id='library-error'
                                            className='search-status'
                                            role='alert'
                                        >
                                            {saveError}
                                        </p>
                                    )}
                                    {saving && (
                                        <p role='status'>Saving Library...</p>
                                    )}
                                    {message && (
                                        <p
                                            className='search-status'
                                            role='status'
                                        >
                                            {message}
                                        </p>
                                    )}
                                </form>
                                <Dialog.Close
                                    className='button secondary-button'
                                    aria-disabled={saving}
                                >
                                    Close
                                </Dialog.Close>
                            </Dialog.Popup>
                        </Dialog.Portal>
                    </Dialog.Root>
                    <Dialog.Root
                        open={wishlistOpen}
                        onOpenChange={changeWishlistOpen}
                    >
                        <Dialog.Portal>
                            <Dialog.Backdrop className='format-dialog-backdrop' />
                            <Dialog.Popup
                                className='format-dialog'
                                finalFocus={wishlistTrigger}
                            >
                                <Dialog.Title>
                                    {wished
                                        ? 'Edit Wishlist'
                                        : 'Add to Wishlist'}
                                </Dialog.Title>
                                <form
                                    className='collection-form'
                                    onSubmit={saveWish}
                                >
                                    {wishStatusUnknown && (
                                        <p role='alert'>
                                            Wishlist status is unknown. Reload
                                            the page before making changes.
                                        </p>
                                    )}
                                    <fieldset
                                        disabled={saving || wishStatusUnknown}
                                        aria-describedby={
                                            wishError
                                                ? 'wishlist-error'
                                                : undefined
                                        }
                                    >
                                        <legend>Desired formats</legend>
                                        <p className='muted'>
                                            Leave all formats unchecked if any
                                            format is acceptable. Selected
                                            formats indicate interest, not a
                                            fulfillment requirement.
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
                                                        aria-describedby={
                                                            wishError
                                                                ? 'wishlist-error'
                                                                : undefined
                                                        }
                                                        checked={desiredFormats.includes(
                                                            format,
                                                        )}
                                                        onChange={(event) =>
                                                            setDesiredFormats(
                                                                (current) =>
                                                                    event.target
                                                                        .checked
                                                                        ? [
                                                                              ...current,
                                                                              format,
                                                                          ]
                                                                        : current.filter(
                                                                              (
                                                                                  item,
                                                                              ) =>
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
                                        <div className='search-actions'>
                                            <button
                                                className='button'
                                                type='submit'
                                            >
                                                {saving
                                                    ? 'Saving Wishlist...'
                                                    : wished
                                                      ? 'Save Wishlist changes'
                                                      : 'Add to Wishlist'}
                                            </button>
                                            {wished && (
                                                <button
                                                    className='button secondary-button'
                                                    type='button'
                                                    onClick={() =>
                                                        void updateWish(true)
                                                    }
                                                >
                                                    Remove from Wishlist
                                                </button>
                                            )}
                                        </div>
                                    </fieldset>
                                    {wishError && (
                                        <p
                                            id='wishlist-error'
                                            className='search-status'
                                            role='alert'
                                        >
                                            {wishError}
                                        </p>
                                    )}
                                    {saving && (
                                        <p role='status'>Saving Wishlist...</p>
                                    )}
                                    {wishMessage && (
                                        <p
                                            className='search-status'
                                            role='status'
                                        >
                                            {wishMessage}
                                        </p>
                                    )}
                                </form>
                                <Dialog.Close
                                    className='button secondary-button'
                                    aria-disabled={saving}
                                >
                                    Close
                                </Dialog.Close>
                            </Dialog.Popup>
                        </Dialog.Portal>
                    </Dialog.Root>
                    <CatalogReleases
                        key={`${id}-${catalogRevision}`}
                        albumId={id}
                        editions={editions}
                        enabled={hasSavedEntry}
                        knownComplete={catalogComplete}
                        onChanged={artworkChanged}
                    />
                    <NamedEditions
                        id={id}
                        editions={editions}
                        setEditions={setEditions}
                        standardSaved={saved}
                        standardWished={wished}
                        onAlbumRemoved={() => setUserFormats([])}
                        artworkRevision={artworkRevision}
                    />
                </>
            ) : error ? (
                <div className='search-status' role='alert'>
                    <p>{error}</p>
                    <button
                        className='button secondary-button mt-4'
                        type='button'
                        onClick={() => setAttempt((value) => value + 1)}
                    >
                        Retry
                    </button>
                </div>
            ) : (
                <p className='search-status' role='status'>
                    Loading album...
                </p>
            )}
        </section>
    );
}
