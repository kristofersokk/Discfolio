'use client';

import { Dialog } from '@base-ui/react/dialog';
import { Menu } from '@base-ui/react/menu';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { Album } from '@/catalog/musicbrainz';
import {
    unknownEditionName,
    editionSelectionsChangeSchema,
    editionSelectionsResponseSchema,
    catalogReleasePageSchema,
    formatLabels,
    ownedFormats,
    type EditionSelection,
    type CatalogRelease,
    type OwnedFormat,
} from '@/library/schemas';
import { requestCollectionCountRefresh } from '@/app/collection-counts';
import { readLibraryResponse } from '@/app/library-response';
import { AlbumArtwork } from '@/app/album-artwork';
import {
    FormatSelector,
    FormatSelectorPanel,
    formatFilterOptions,
    type FormatFilter,
} from '@/app/format-selector';
import { EditionFormatLine } from './edition-labels';
import {
    DeleteEditionMenuItem,
    EditionRenameMenuItems,
    RenameEditionDialog,
    useCorrections,
} from './edition-corrections';
import {
    metadataValuesWithFallback,
    type MetadataValues,
} from '@/library/metadata';
import { CatalogSourceMenu, MetadataDialog } from '@/app/catalog-source-menu';
import { ArtistCredits } from '@/app/artist-credits';
import { notifyError, useToasts } from '@/app/toasts';
import { compareReleases } from '@/library/release-order';
import {
    addReleaseChange,
    releaseCollectionState,
    removeReleaseAction,
    removeWishChange,
    type CollectionList,
} from '@/library/release-collection';
import {
    ReleaseCollectionContext,
    type ReleaseCollection,
} from './release-collection-context';
import {
    albumRefreshMenuActions,
    editionReleases,
    musicBrainzUrl,
} from '@/app/catalog-actions';

type List = CollectionList;

const releaseFormats = formatFilterOptions(true);
type Draft = {
    /** Null is the Unknown edition that saving creates for an Album without Editions. */
    editionId: string | null;
    name: string;
    selected: boolean;
    formats: OwnedFormat[];
    removeWish: boolean;
    removeWishReleaseIds: string[];
    releaseIds: string[];
    includeUnspecified: boolean;
    releaseFilter: FormatFilter;
    /**
     * The Release the dialog was opened for from its row, in its Edition's
     * row: the exact Releases are shown open, even for an Edition that has
     * no Edition-level selection.
     */
    exactRelease: string | null;
};

function selectionSnapshot(rows: Draft[]): string {
    return JSON.stringify(
        rows.map(
            ({ releaseFilter: _releaseFilter, ...selection }) => selection,
        ),
    );
}

function readSelections(value: unknown) {
    const result = editionSelectionsResponseSchema.safeParse(value);
    if (!result.success)
        throw new Error('Editions returned an invalid response. Please retry.');
    return result.data;
}

function makeDraft(list: List, editions: EditionSelection[]): Draft[] {
    const rows: { id: string | null; name: string }[] = editions.length
        ? editions
        : [{ id: null, name: unknownEditionName }];
    return rows.map(({ id, name }) => {
        const edition = editions.find((item) => item.id === id);
        const formats =
            list === 'library'
                ? edition?.libraryFormats
                : edition?.wishlistFormats;
        return {
            editionId: id,
            name,
            selected: formats != null,
            formats: formats ?? [],
            removeWish: false,
            removeWishReleaseIds: [],
            releaseIds: [],
            includeUnspecified: formats != null,
            releaseFilter: 'all',
            exactRelease: null,
        };
    });
}

export function EditionSelections({
    album,
    catalogReleases,
    editionRevision,
    releaseRevision,
    onRefreshAlbumMetadata,
    refreshingAlbumMetadata,
    onRefreshReleases,
    refreshingReleases,
    children,
}: {
    album: Album;
    catalogReleases: CatalogRelease[];
    /** Changes when Release discovery or a refresh derived the Editions again. */
    editionRevision: number;
    releaseRevision: number;
    onRefreshAlbumMetadata: () => void;
    refreshingAlbumMetadata: boolean;
    onRefreshReleases: () => void;
    refreshingReleases: boolean;
    /** The Releases list, whose rows act on the exact Releases. */
    children?: ReactNode;
}) {
    const notify = useToasts();
    const [editions, setEditions] = useState<EditionSelection[]>([]);
    const [membership, setMembership] = useState({
        hasLibrary: false,
        hasWishlist: false,
    });
    const [loading, setLoading] = useState(true);
    const [showAlbumMetadata, setShowAlbumMetadata] = useState(false);
    const [showEditionMetadata, setShowEditionMetadata] = useState(false);
    const [editionMetadata, setEditionMetadata] = useState<{
        key: string;
        values: MetadataValues;
    }>({ key: '', values: {} });
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [list, setList] = useState<List | null>(null);
    const [scope, setScope] = useState<string | null | undefined>(undefined);
    const [draft, setDraftState] = useState<Draft[]>([]);
    const [initial, setInitial] = useState<Draft[]>([]);
    const [busy, setBusy] = useState(false);
    const [statusUnknown, setStatusUnknown] = useState(false);
    const [releases, setReleases] = useState<CatalogRelease[]>([]);
    const [savedReleases, setSavedReleases] = useState<Record<List, string[]>>({
        library: [],
        wishlist: [],
    });
    const [releaseCopyCounts, setReleaseCopyCounts] = useState<
        { releaseId: string; count: number }[]
    >([]);
    const [removedReleaseIds, setRemovedReleaseIds] = useState<string[]>([]);
    const [releaseError, setReleaseError] = useState('');
    const [releaseLoading, setReleaseLoading] = useState(false);
    const [releasesIncomplete, setReleasesIncomplete] = useState(false);
    const [rowPending, setRowPending] =
        useState<ReleaseCollection['pending']>(null);
    const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
    // The exact Release choice to focus once the dialog has loaded it.
    const exactReleaseChoice = useRef<HTMLInputElement | null>(null);
    const focusExactRelease = useRef(false);
    const dialogTrigger = useRef<HTMLElement | null>(null);
    const albumActionsTrigger = useRef<HTMLButtonElement>(null);
    const editionMenuTriggers = useRef(new Map<string, HTMLButtonElement>());
    const corrections = useCorrections();
    const [renaming, setRenaming] = useState<string | null>(null);
    const [renameErrors, setRenameErrors] = useState<Record<string, string>>(
        {},
    );
    const renamingEdition = corrections.editions.find(
        (edition) => edition.id === renaming,
    );
    const editionsHeading = useRef<HTMLHeadingElement>(null);
    const [deleteErrors, setDeleteErrors] = useState<Record<string, string>>(
        {},
    );
    const scopedDraft = draft
        .map((item, index) => ({ item, index }))
        .filter(({ item }) => scope === undefined || item.editionId === scope);
    const setDraft = setDraftState;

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
                    setSavedReleases({
                        library: data.libraryReleaseIds,
                        wishlist: data.wishlistReleaseIds,
                    });
                    setReleaseCopyCounts(data.libraryReleaseCopyCounts);
                    setMembership({
                        hasLibrary: data.hasLibrary,
                        hasWishlist: data.hasWishlist,
                    });
                }
            } catch (caught) {
                if (!controller.signal.aborted) {
                    const message = notifyError(
                        notify,
                        caught,
                        'Editions could not be loaded. Please retry.',
                    );
                    setError(message);
                }
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        })();
        return () => controller.abort();
    }, [album.id, attempt, editionRevision, notify]);

    useEffect(() => {
        if (!list) return;
        const controller = new AbortController();
        void (async () => {
            setReleaseLoading(true);
            setReleaseError('');
            try {
                let offset: number | null = 0;
                const found: CatalogRelease[] = [];
                let incomplete = false;
                do {
                    const response = await fetch(
                        `/api/albums/${encodeURIComponent(album.id)}/releases?offset=${offset}`,
                        { signal: controller.signal },
                    );
                    const page = catalogReleasePageSchema.parse(
                        await readLibraryResponse(response, 'Releases'),
                    );
                    found.push(...page.releases);
                    incomplete ||= page.incomplete;
                    offset = page.nextOffset;
                } while (offset !== null);
                if (!controller.signal.aborted) {
                    setReleases(found);
                    setReleasesIncomplete(incomplete);
                }
            } catch (caught) {
                if (!controller.signal.aborted) {
                    const message = notifyError(
                        notify,
                        caught,
                        'Releases could not be loaded.',
                    );
                    setReleaseError(message);
                }
            } finally {
                if (!controller.signal.aborted) setReleaseLoading(false);
            }
        })();
        return () => controller.abort();
    }, [album.id, list, releaseRevision, notify]);

    function open(
        next: List,
        edition?: string | null,
        trigger?: HTMLElement | null,
        exactRelease?: string,
    ) {
        dialogTrigger.current =
            trigger ??
            (document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null);
        setScope(edition);
        focusExactRelease.current = exactRelease !== undefined;
        const rows = makeDraft(next, editions).map((row) =>
            exactRelease !== undefined && row.editionId === edition
                ? { ...row, exactRelease }
                : row,
        );
        setDraft(rows);
        setRemovedReleaseIds([]);
        setInitial(rows);
        setError('');
        setList(next);
    }

    function applySelections(data: ReturnType<typeof readSelections>) {
        setEditions(data.editions);
        setSavedReleases({
            library: data.libraryReleaseIds,
            wishlist: data.wishlistReleaseIds,
        });
        setReleaseCopyCounts(data.libraryReleaseCopyCounts);
        setMembership({
            hasLibrary: data.hasLibrary,
            hasWishlist: data.hasWishlist,
        });
        requestCollectionCountRefresh();
    }

    const releaseSelections = {
        libraryReleaseIds: savedReleases.library,
        wishlistReleaseIds: savedReleases.wishlist,
        editions,
    };

    /** Saves a change a Release row made to one exact Release. */
    async function saveRowChange(
        next: List,
        releaseId: string,
        change: ReturnType<typeof removeWishChange>,
        done: string,
        failure: string,
    ) {
        setRowPending({ list: next, releaseId });
        setRowErrors(({ [releaseId]: _previous, ...rest }) => rest);
        try {
            const response = await fetch(
                `/api/albums/${encodeURIComponent(album.id)}/selections`,
                {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        ...change,
                        album: { ...album, credits: album.credits ?? [] },
                    }),
                },
            );
            applySelections(
                readSelections(await readLibraryResponse(response, 'Editions')),
            );
            notify(done);
        } catch (caught) {
            const message = notifyError(notify, caught, failure);
            setRowErrors((current) => ({ ...current, [releaseId]: message }));
        } finally {
            setRowPending(null);
        }
    }

    const listName = (next: List) =>
        next === 'library' ? 'Library' : 'Wishlist';

    const releaseCollection: ReleaseCollection = {
        available: !loading && !error && !statusUnknown && !rowPending,
        state: (releaseId) =>
            releaseCollectionState(releaseSelections, releaseId),
        pending: rowPending,
        errors: rowErrors,
        add(next, release) {
            const change = addReleaseChange(next, releaseSelections, release);
            if (!change) return;
            void saveRowChange(
                next,
                release.id,
                change,
                `${release.title} added to ${listName(next)}.`,
                `${release.title} could not be added to ${listName(next)}. Please retry.`,
            );
        },
        edit(next, release, trigger) {
            open(next, release.editionId, trigger, release.id);
        },
        remove(next, release, trigger) {
            if (removeReleaseAction(next, releaseSelections) === 'dialog') {
                open(next, release.editionId, trigger, release.id);
                return;
            }
            void saveRowChange(
                next,
                release.id,
                removeWishChange(releaseSelections, release.id),
                `${release.title} removed from ${listName(next)}.`,
                `${release.title} could not be removed from ${listName(next)}. Please retry.`,
            );
        },
    };

    // Focuses the Release the dialog was opened for once its choice shows.
    useEffect(() => {
        if (!focusExactRelease.current || !exactReleaseChoice.current) return;
        focusExactRelease.current = false;
        exactReleaseChoice.current.focus();
    });

    async function remove(next: List, edition?: Draft) {
        const label = next === 'library' ? 'Library' : 'Wishlist';
        const target = edition === undefined ? 'this Album' : edition.name;
        if (
            !window.confirm(
                `Remove ${target} from ${label}? This removes all entries and Copies in this scope. Removing the last collection entry may delete local collection metadata. Cached artwork will remain.`,
            )
        )
            return;
        setBusy(true);
        setError('');
        try {
            const response = await fetch(
                `/api/albums/${encodeURIComponent(album.id)}/selections`,
                {
                    method: 'DELETE',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        list: next,
                        editionId: edition?.editionId ?? undefined,
                        confirmRemoval: true,
                    }),
                },
            );
            const data = readSelections(
                await readLibraryResponse(response, 'Editions'),
            );
            setEditions(data.editions);
            setSavedReleases({
                library: data.libraryReleaseIds,
                wishlist: data.wishlistReleaseIds,
            });
            setReleaseCopyCounts(data.libraryReleaseCopyCounts);
            setMembership({
                hasLibrary: data.hasLibrary,
                hasWishlist: data.hasWishlist,
            });
            requestCollectionCountRefresh();
            notify(
                `${edition === undefined ? target : target[0]!.toUpperCase() + target.slice(1)} removed from ${label}.`,
            );
        } catch (caught) {
            const message = notifyError(
                notify,
                caught,
                'Removal failed. Please retry.',
            );
            setError(message);
        } finally {
            setBusy(false);
        }
    }

    function action(
        next: List,
        active: boolean,
        edition?: Draft,
        hero = false,
    ) {
        const label = next === 'library' ? 'Library' : 'Wishlist';
        const target = edition === undefined ? 'Album' : edition.name;
        return (
            <button
                type='button'
                className={`collection-icon-button${hero ? ' hero-collection-action' : ''}`}
                aria-label={`${active ? 'Remove' : 'Add'} ${target} ${active ? 'from' : 'to'} ${label}`}
                aria-pressed={active}
                title={
                    hero
                        ? undefined
                        : `${active ? 'Remove' : 'Add'} ${target} ${active ? 'from' : 'to'} ${label}`
                }
                disabled={loading || busy || !!error}
                onClick={() =>
                    active
                        ? void remove(next, edition)
                        : open(next, edition?.editionId)
                }
            >
                <svg
                    className={`collection-icon collection-icon-${next}`}
                    viewBox='0 0 24 24'
                    aria-hidden='true'
                    focusable='false'
                >
                    {next === 'library' ? (
                        <>
                            <circle
                                className='collection-icon-shape'
                                cx='12'
                                cy='12'
                                r='8.5'
                            />
                            <circle
                                className='collection-icon-center'
                                cx='12'
                                cy='12'
                                r='2'
                            />
                        </>
                    ) : (
                        <path
                            className='collection-icon-shape'
                            d='M20.8 4.7a5.4 5.4 0 0 0-7.6 0L12 5.9l-1.2-1.2a5.4 5.4 0 0 0-7.6 7.6l1.2 1.2L12 21l7.6-7.5 1.2-1.2a5.4 5.4 0 0 0 0-7.6Z'
                        />
                    )}
                </svg>
                {hero && (
                    <span className='collection-action-tooltip' aria-hidden>
                        {active ? 'Remove from' : 'Add to'} {label}
                    </span>
                )}
            </button>
        );
    }

    function closeDialogAndRestoreFocus() {
        const trigger = dialogTrigger.current;
        setList(null);
        if (trigger)
            requestAnimationFrame(() => {
                if (trigger.isConnected) trigger.focus();
            });
    }

    function close() {
        if (busy) return;
        if (
            (selectionSnapshot(draft) !== selectionSnapshot(initial) ||
                removedReleaseIds.length > 0) &&
            !window.confirm('Discard unsaved Edition changes?')
        )
            return;
        closeDialogAndRestoreFocus();
        if (!statusUnknown) setError('');
    }

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!list) return;
        const value = {
            list,
            album: { ...album, credits: album.credits ?? [] },
            removeReleaseIds: removedReleaseIds,
            selections: draft
                .filter((item) => {
                    // Shown only for its exact Releases: saves only those.
                    if (!item.selected) return item.releaseIds.length > 0;
                    const hasSavedRelease = releases.some(
                        (release) =>
                            savedReleases[list].includes(release.id) &&
                            release.editionId === item.editionId,
                    );
                    return !(
                        (list === 'library' ||
                            (removedReleaseIds.length > 0 &&
                                !item.includeUnspecified)) &&
                        hasSavedRelease &&
                        item.formats.length === 0 &&
                        item.releaseIds.length === 0 &&
                        item.removeWishReleaseIds.length === 0
                    );
                })
                .map(
                    ({
                        editionId,
                        selected,
                        formats,
                        removeWish,
                        releaseIds,
                        removeWishReleaseIds,
                        includeUnspecified,
                    }) => ({
                        editionId,
                        formats:
                            !selected ||
                            ((releaseIds.length ||
                                removeWishReleaseIds.length) &&
                                !includeUnspecified &&
                                formats.length === 0)
                                ? null
                                : formats,
                        removeWish:
                            selected && removeWish && formats.length > 0,
                        releaseIds: [
                            ...new Set([
                                ...releaseIds,
                                ...removeWishReleaseIds,
                            ]),
                        ],
                        removeWishReleaseIds,
                    }),
                ),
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
            const selected = draft.find(
                (item) => item.editionId === edition.id,
            );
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
                `Remove the deselected unspecified-release ${list === 'library' ? 'Copies' : 'Wishlist preferences'}? Removing the last collection entry may delete local collection metadata. Cached artwork will remain.`,
            )
        )
            return;
        if (
            removedReleaseIds.length > 0 &&
            !window.confirm(
                list === 'library'
                    ? 'Remove the selected Releases and all of their Copies? Removing the last collection entry may delete local collection metadata. Cached artwork will remain.'
                    : 'Remove the selected Releases from your Wishlist? Removing the last collection entry may delete local collection metadata. Cached artwork will remain.',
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
                        confirmRemoval:
                            removing || removedReleaseIds.length > 0,
                    }),
                },
            );
            const data = readSelections(
                await readLibraryResponse(response, 'Editions'),
            );
            setEditions(data.editions);
            setSavedReleases({
                library: data.libraryReleaseIds,
                wishlist: data.wishlistReleaseIds,
            });
            setReleaseCopyCounts(data.libraryReleaseCopyCounts);
            setMembership({
                hasLibrary: data.hasLibrary,
                hasWishlist: data.hasWishlist,
            });
            requestCollectionCountRefresh();
            closeDialogAndRestoreFocus();
            const message = `${list === 'library' ? 'Library' : 'Wishlist'} selections saved.`;
            notify(message);
        } catch (caught) {
            if (
                parsed.data.selections.some(
                    (selection) =>
                        selection.removeWish ||
                        selection.removeWishReleaseIds.length > 0,
                )
            ) {
                try {
                    const response = await fetch(
                        `/api/albums/${encodeURIComponent(album.id)}/selections`,
                    );
                    const current = readSelections(
                        await readLibraryResponse(response, 'Editions'),
                    );
                    setEditions(current.editions);
                    setSavedReleases({
                        library: current.libraryReleaseIds,
                        wishlist: current.wishlistReleaseIds,
                    });
                    setReleaseCopyCounts(current.libraryReleaseCopyCounts);
                    setMembership({
                        hasLibrary: current.hasLibrary,
                        hasWishlist: current.hasWishlist,
                    });
                    requestCollectionCountRefresh();
                    const actual = current.editions.filter(
                        (edition) => edition.libraryFormats !== null,
                    );
                    const confirmed =
                        actual.length === parsed.data.selections.length &&
                        parsed.data.removeReleaseIds.every(
                            (id) => !current.libraryReleaseIds.includes(id),
                        ) &&
                        parsed.data.selections.every((selection) => {
                            if (
                                selection.removeWishReleaseIds.some((id) =>
                                    current.wishlistReleaseIds.includes(id),
                                ) ||
                                selection.releaseIds.some(
                                    (id) =>
                                        !current.libraryReleaseIds.includes(id),
                                )
                            )
                                return false;
                            if (selection.formats === null) return true;
                            const edition = actual.find((item) =>
                                selection.editionId === null
                                    ? item.kind === 'unknown'
                                    : item.id === selection.editionId,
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
                        closeDialogAndRestoreFocus();
                        notify('Library selections saved.');
                        return;
                    }
                } catch {
                    setStatusUnknown(true);
                    const message =
                        'Wishlist state could not be confirmed. Reload the page before making changes.';
                    setError(message);
                    notify(message, 'error');
                    return;
                }
            }
            const message = notifyError(
                notify,
                caught,
                'Selections could not be saved. Please retry.',
            );
            setError(message);
        } finally {
            setBusy(false);
        }
    }

    return (
        <>
            <section className='album-hero' aria-label='Album details'>
                <AlbumArtwork
                    id={album.id}
                    transition
                    revision={releaseRevision}
                />
                <div className='album-hero-content'>
                    <h1>{album.title}</h1>
                    <p className='muted'>
                        <ArtistCredits
                            credits={album.credits}
                            fallback={album.artist}
                        />
                        {album.year ? ' · ' : ''}
                        {album.year}
                    </p>
                    <div className='album-hero-actions'>
                        {action(
                            'library',
                            membership.hasLibrary,
                            undefined,
                            true,
                        )}
                        {action(
                            'wishlist',
                            membership.hasWishlist,
                            undefined,
                            true,
                        )}
                        <CatalogSourceMenu
                            label='Album actions'
                            actions={[
                                {
                                    label: 'View Album in MusicBrainz',
                                    href: musicBrainzUrl(
                                        'release-group',
                                        album.id,
                                    ),
                                },
                            ]}
                            triggerRef={albumActionsTrigger}
                        >
                            <Menu.Item
                                className='collection-menu-item'
                                aria-haspopup='dialog'
                                onClick={() => setShowAlbumMetadata(true)}
                            >
                                View metadata
                            </Menu.Item>
                            <Menu.Item
                                className='collection-menu-item'
                                disabled={loading || !!error}
                                aria-haspopup='dialog'
                                aria-expanded={list === 'library'}
                                onClick={() =>
                                    open(
                                        'library',
                                        undefined,
                                        albumActionsTrigger.current,
                                    )
                                }
                            >
                                Manage Library
                            </Menu.Item>
                            <Menu.Item
                                className='collection-menu-item'
                                disabled={loading || !!error}
                                aria-haspopup='dialog'
                                aria-expanded={list === 'wishlist'}
                                onClick={() =>
                                    open(
                                        'wishlist',
                                        undefined,
                                        albumActionsTrigger.current,
                                    )
                                }
                            >
                                Manage Wishlist
                            </Menu.Item>
                            {albumRefreshMenuActions({
                                hasMembership:
                                    membership.hasLibrary ||
                                    membership.hasWishlist,
                                refreshingAlbum: refreshingAlbumMetadata,
                                refreshingReleases,
                            }).map((action) => (
                                <Menu.Item
                                    key={action.action}
                                    className='collection-menu-item'
                                    disabled={
                                        action.disabled || loading || !!error
                                    }
                                    onClick={
                                        action.action === 'metadata'
                                            ? onRefreshAlbumMetadata
                                            : onRefreshReleases
                                    }
                                >
                                    {action.label}
                                </Menu.Item>
                            ))}
                        </CatalogSourceMenu>
                    </div>
                </div>
            </section>
            <MetadataDialog
                title='Album metadata'
                values={metadataValuesWithFallback(
                    album.metadataValues,
                    album.metadataSources,
                    {
                        title: album.title,
                        artist: album.artist,
                        year: album.year,
                        credits: album.credits,
                    },
                )}
                open={showAlbumMetadata}
                onOpenChange={setShowAlbumMetadata}
                finalFocus={albumActionsTrigger}
                displayed={{
                    title: album.title,
                    ...(album.credits?.length
                        ? { credits: album.credits }
                        : { artist: album.artist }),
                    year: album.year,
                }}
            />
            <MetadataDialog
                title='Edition metadata'
                values={editionMetadata.values}
                open={showEditionMetadata}
                onOpenChange={setShowEditionMetadata}
                finalFocus={() =>
                    editionMenuTriggers.current.get(editionMetadata.key) ?? null
                }
            />
            <section
                className='collection-form'
                aria-label='Editions'
                aria-busy={loading || busy}
            >
                <div className='edition-section-heading'>
                    <h2 ref={editionsHeading} tabIndex={-1}>
                        Editions
                    </h2>
                </div>
                {renamingEdition && (
                    <RenameEditionDialog
                        edition={renamingEdition}
                        open
                        onOpenChange={(next) => {
                            if (!next) setRenaming(null);
                        }}
                        finalFocus={() =>
                            editionMenuTriggers.current.get(
                                renamingEdition.id,
                            ) ?? null
                        }
                    />
                )}
                <div className='edition-cards'>
                    {makeDraft('library', editions).map((item) => {
                        const key = item.editionId ?? 'unknown';
                        const associatedReleases = item.editionId
                            ? editionReleases(catalogReleases, item.editionId)
                            : [];
                        const releaseFormats = [
                            ...new Set(
                                catalogReleases
                                    .filter(
                                        (entry) =>
                                            entry.editionId === item.editionId,
                                    )
                                    .flatMap((entry) => entry.formats),
                            ),
                        ];
                        const selected = editions.find(
                            (entry) => entry.id === item.editionId,
                        );
                        const made = selected?.kind === 'collector';
                        const correctable = corrections.editions.find(
                            (entry) => entry.id === item.editionId,
                        );
                        const renamed =
                            !!selected &&
                            selected.name !== selected.derivedName;
                        // Delete is offered only while nothing uses it.
                        const deletable =
                            made &&
                            !!correctable &&
                            correctable.releaseIds.length === 0 &&
                            !selected?.libraryCount &&
                            !selected?.wishlistCount;
                        const cardErrors = item.editionId
                            ? [
                                  renameErrors[item.editionId],
                                  deleteErrors[item.editionId],
                              ].filter(Boolean)
                            : [];
                        return (
                            <article
                                key={key}
                                className='edition-editor edition-card'
                            >
                                <AlbumArtwork
                                    id={album.id}
                                    edition={item.editionId ?? undefined}
                                    revision={releaseRevision}
                                />
                                <div className='edition-card-text flex flex-col gap-1'>
                                    <h3>{item.name}</h3>
                                    {made && (
                                        <p className='m-0 text-sm text-muted-foreground'>
                                            Made by you
                                        </p>
                                    )}
                                    {renamed && (
                                        <p className='m-0 text-sm text-muted-foreground'>
                                            <span aria-hidden='true'>
                                                Renamed by you · derived
                                                name:{' '}
                                            </span>
                                            <span className='sr-only'>
                                                Renamed by you. Derived
                                                name:{' '}
                                            </span>
                                            {selected.derivedName}
                                        </p>
                                    )}
                                    <EditionFormatLine
                                        formats={selected?.formats ?? []}
                                    />
                                    {cardErrors.map((message) => (
                                        <p
                                            key={message}
                                            className='m-0'
                                            role='alert'
                                        >
                                            {message}
                                        </p>
                                    ))}
                                </div>
                                <div className='edition-actions'>
                                    {(['library', 'wishlist'] as const).map(
                                        (next) => {
                                            const active =
                                                next === 'library'
                                                    ? (selected?.libraryCount ??
                                                          0) > 0
                                                    : (selected?.wishlistCount ??
                                                          0) > 0;
                                            return (
                                                <span key={next}>
                                                    {action(next, active, item)}
                                                </span>
                                            );
                                        },
                                    )}
                                    <CatalogSourceMenu
                                        triggerRef={(
                                            element: HTMLButtonElement | null,
                                        ) => {
                                            if (element)
                                                editionMenuTriggers.current.set(
                                                    key,
                                                    element,
                                                );
                                            else
                                                editionMenuTriggers.current.delete(
                                                    key,
                                                );
                                        }}
                                        label={`${item.name} actions`}
                                        compact
                                        disabled={false}
                                        actions={associatedReleases.map(
                                            (associatedRelease) => ({
                                                label: `View ${associatedRelease.title} in MusicBrainz`,
                                                href: musicBrainzUrl(
                                                    'release',
                                                    associatedRelease.id,
                                                ),
                                            }),
                                        )}
                                    >
                                        <Menu.Item
                                            className='collection-menu-item'
                                            aria-haspopup='dialog'
                                            onClick={() => {
                                                setEditionMetadata({
                                                    key,
                                                    values: {
                                                        Name: made
                                                            ? {
                                                                  user: item.name,
                                                              }
                                                            : {
                                                                  'locally-inferred':
                                                                      selected?.derivedName ??
                                                                      item.name,
                                                                  ...(renamed
                                                                      ? {
                                                                            user: item.name,
                                                                        }
                                                                      : {}),
                                                              },
                                                        ...(releaseFormats.length
                                                            ? {
                                                                  'Associated Release formats':
                                                                      {
                                                                          'locally-inferred':
                                                                              releaseFormats,
                                                                      },
                                                              }
                                                            : {}),
                                                        ...(selected
                                                            ?.libraryFormats
                                                            ?.length
                                                            ? {
                                                                  'Library formats':
                                                                      {
                                                                          user: selected.libraryFormats,
                                                                      },
                                                              }
                                                            : {}),
                                                        ...(selected
                                                            ?.wishlistFormats
                                                            ?.length
                                                            ? {
                                                                  'Wishlist formats':
                                                                      {
                                                                          user: selected.wishlistFormats,
                                                                      },
                                                              }
                                                            : {}),
                                                    },
                                                });
                                                setShowEditionMetadata(true);
                                            }}
                                        >
                                            View metadata
                                        </Menu.Item>
                                        {correctable && (
                                            <EditionRenameMenuItems
                                                edition={correctable}
                                                onOpenDialog={() =>
                                                    setRenaming(correctable.id)
                                                }
                                                onError={(message) =>
                                                    setRenameErrors(
                                                        (current) => ({
                                                            ...current,
                                                            [correctable.id]:
                                                                message,
                                                        }),
                                                    )
                                                }
                                            />
                                        )}
                                        {correctable && deletable && (
                                            <DeleteEditionMenuItem
                                                edition={correctable}
                                                onDeleted={() =>
                                                    editionsHeading.current?.focus()
                                                }
                                                onError={(message) =>
                                                    setDeleteErrors(
                                                        (current) => ({
                                                            ...current,
                                                            [correctable.id]:
                                                                message,
                                                        }),
                                                    )
                                                }
                                            />
                                        )}
                                        <Menu.Item
                                            className='collection-menu-item'
                                            disabled={
                                                loading || busy || !!error
                                            }
                                            aria-haspopup='dialog'
                                            aria-label={`Edit ${item.name} Library selections and exact Releases`}
                                            onClick={() =>
                                                open(
                                                    'library',
                                                    item.editionId,
                                                    editionMenuTriggers.current.get(
                                                        key,
                                                    ),
                                                )
                                            }
                                        >
                                            Edit Library selections
                                        </Menu.Item>
                                        <Menu.Item
                                            className='collection-menu-item'
                                            disabled={
                                                loading || busy || !!error
                                            }
                                            aria-haspopup='dialog'
                                            aria-label={`Edit ${item.name} Wishlist selections and exact Releases`}
                                            onClick={() =>
                                                open(
                                                    'wishlist',
                                                    item.editionId,
                                                    editionMenuTriggers.current.get(
                                                        key,
                                                    ),
                                                )
                                            }
                                        >
                                            Edit Wishlist selections
                                        </Menu.Item>
                                    </CatalogSourceMenu>
                                </div>
                            </article>
                        );
                    })}
                </div>
            </section>
            <div className='sr-only' aria-live='polite'>
                <p>
                    {membership.hasLibrary
                        ? 'In your Library'
                        : 'Not in your Library'}
                </p>
                <p>
                    {membership.hasWishlist
                        ? 'In your Wishlist'
                        : 'Not in your Wishlist'}
                </p>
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
                        finalFocus={dialogTrigger}
                        aria-busy={busy}
                    >
                        <Dialog.Title>
                            {list === 'library' ? 'Library' : 'Wishlist'}{' '}
                            Editions
                        </Dialog.Title>
                        <Dialog.Description>
                            Select Editions and save your choices.
                        </Dialog.Description>
                        <form
                            className='collection-form'
                            aria-busy={busy}
                            onSubmit={save}
                        >
                            {list === 'library' && (
                                <p className='muted'>
                                    Digital means owned or downloaded music, not
                                    streaming access alone.
                                </p>
                            )}
                            {list === 'library' &&
                                releaseCopyCounts.some(
                                    (entry) => entry.count > 1,
                                ) && (
                                    <p>
                                        Multiple Copies of an exact Release are
                                        saved. Open Choose exact Releases to see
                                        the counts; ordinary edits preserve
                                        them.
                                    </p>
                                )}
                            {scopedDraft.map(({ item, index }) => (
                                <fieldset
                                    key={item.editionId ?? 'unknown'}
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
                                                        current.map((row, i) =>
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
                                            {item.name}
                                        </label>
                                    </legend>
                                    <EditionFormatLine
                                        formats={
                                            editions.find(
                                                (edition) =>
                                                    edition.id ===
                                                    item.editionId,
                                            )?.formats ?? []
                                        }
                                    />
                                    {list === 'library' &&
                                        (editions.find(
                                            (edition) =>
                                                edition.id === item.editionId,
                                        )?.libraryCopyCount ?? 0) > 1 && (
                                            <p>
                                                Multiple unspecified-release
                                                Copies are saved for this
                                                Edition.
                                            </p>
                                        )}
                                    {(item.selected ||
                                        item.exactRelease !== null) && (
                                        <>
                                            {item.selected && (
                                                <>
                                                    {list === 'library' &&
                                                        item.formats.length >
                                                            0 &&
                                                        editions.find(
                                                            (edition) =>
                                                                edition.id ===
                                                                item.editionId,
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
                                                                                current.map(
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
                                                                {item.name} from
                                                                Wishlist
                                                            </label>
                                                        )}
                                                    <p>
                                                        {list === 'library'
                                                            ? 'Unspecified Release: choose at least one owned format, or choose exact Releases below.'
                                                            : 'Unspecified Release: desired formats (leave empty for any format), or choose exact Releases below.'}
                                                    </p>
                                                    <div className='format-options'>
                                                        {ownedFormats.map(
                                                            (format) => (
                                                                <label
                                                                    key={format}
                                                                >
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
                                                                                    current.map(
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
                                                            ),
                                                        )}
                                                    </div>
                                                </>
                                            )}
                                            <details
                                                className='release-picker'
                                                open={
                                                    item.exactRelease !==
                                                        null || undefined
                                                }
                                            >
                                                <summary>
                                                    Choose exact Releases
                                                </summary>
                                                {releaseLoading && (
                                                    <p role='status'>
                                                        Loading Releases...
                                                    </p>
                                                )}
                                                {releaseError && (
                                                    <p role='alert'>
                                                        {releaseError} Close and
                                                        reopen to retry.
                                                    </p>
                                                )}
                                                {!releaseLoading &&
                                                    releasesIncomplete && (
                                                        <p role='status'>
                                                            Release discovery is
                                                            incomplete; more
                                                            choices may be
                                                            available.
                                                        </p>
                                                    )}
                                                <FormatSelector
                                                    className='release-picker-tabs'
                                                    options={releaseFormats}
                                                    value={item.releaseFilter}
                                                    onValueChange={(
                                                        releaseFilter,
                                                    ) =>
                                                        setDraft((current) =>
                                                            current.map(
                                                                (row, i) =>
                                                                    i === index
                                                                        ? {
                                                                              ...row,
                                                                              releaseFilter,
                                                                          }
                                                                        : row,
                                                            ),
                                                        )
                                                    }
                                                    label='Release formats'
                                                    look='segmented'
                                                >
                                                    {(formatSelector) => (
                                                        <>
                                                            {formatSelector}
                                                            <FormatSelectorPanel
                                                                className='segmented-tabs-panel release-picker-panel'
                                                                value={
                                                                    item.releaseFilter
                                                                }
                                                            >
                                                                {releases
                                                                    .filter(
                                                                        (
                                                                            release,
                                                                        ) =>
                                                                            release.editionId ===
                                                                            item.editionId,
                                                                    )
                                                                    .filter(
                                                                        (
                                                                            release,
                                                                        ) =>
                                                                            item.releaseFilter ===
                                                                                'all' ||
                                                                            (item.releaseFilter ===
                                                                            'unknown'
                                                                                ? release
                                                                                      .formats
                                                                                      .length ===
                                                                                  0
                                                                                : release.formats.some(
                                                                                      (
                                                                                          format,
                                                                                      ) =>
                                                                                          format ===
                                                                                          item.releaseFilter,
                                                                                  )),
                                                                    )
                                                                    .sort(
                                                                        compareReleases,
                                                                    )
                                                                    .map(
                                                                        (
                                                                            release,
                                                                        ) => (
                                                                            <div
                                                                                key={
                                                                                    release.id
                                                                                }
                                                                            >
                                                                                <label>
                                                                                    <input
                                                                                        type='checkbox'
                                                                                        ref={
                                                                                            release.id ===
                                                                                            item.exactRelease
                                                                                                ? exactReleaseChoice
                                                                                                : undefined
                                                                                        }
                                                                                        checked={
                                                                                            item.releaseIds.includes(
                                                                                                release.id,
                                                                                            ) ||
                                                                                            (savedReleases[
                                                                                                list ??
                                                                                                    'library'
                                                                                            ].includes(
                                                                                                release.id,
                                                                                            ) &&
                                                                                                !removedReleaseIds.includes(
                                                                                                    release.id,
                                                                                                ))
                                                                                        }
                                                                                        onChange={(
                                                                                            event,
                                                                                        ) => {
                                                                                            const checked =
                                                                                                event
                                                                                                    .target
                                                                                                    .checked;
                                                                                            if (
                                                                                                savedReleases[
                                                                                                    list ??
                                                                                                        'library'
                                                                                                ].includes(
                                                                                                    release.id,
                                                                                                )
                                                                                            ) {
                                                                                                setRemovedReleaseIds(
                                                                                                    (
                                                                                                        current,
                                                                                                    ) =>
                                                                                                        checked
                                                                                                            ? current.filter(
                                                                                                                  (
                                                                                                                      id,
                                                                                                                  ) =>
                                                                                                                      id !==
                                                                                                                      release.id,
                                                                                                              )
                                                                                                            : [
                                                                                                                  ...current,
                                                                                                                  release.id,
                                                                                                              ],
                                                                                                );
                                                                                                if (
                                                                                                    !checked
                                                                                                )
                                                                                                    setDraft(
                                                                                                        (
                                                                                                            current,
                                                                                                        ) =>
                                                                                                            current.map(
                                                                                                                (
                                                                                                                    row,
                                                                                                                ) => ({
                                                                                                                    ...row,
                                                                                                                    removeWishReleaseIds:
                                                                                                                        row.removeWishReleaseIds.filter(
                                                                                                                            (
                                                                                                                                id,
                                                                                                                            ) =>
                                                                                                                                id !==
                                                                                                                                release.id,
                                                                                                                        ),
                                                                                                                }),
                                                                                                            ),
                                                                                                    );
                                                                                                return;
                                                                                            }
                                                                                            setDraft(
                                                                                                (
                                                                                                    current,
                                                                                                ) =>
                                                                                                    current.map(
                                                                                                        (
                                                                                                            row,
                                                                                                            i,
                                                                                                        ) =>
                                                                                                            i ===
                                                                                                            index
                                                                                                                ? {
                                                                                                                      ...row,
                                                                                                                      releaseIds:
                                                                                                                          event
                                                                                                                              .target
                                                                                                                              .checked
                                                                                                                              ? [
                                                                                                                                    ...row.releaseIds,
                                                                                                                                    release.id,
                                                                                                                                ]
                                                                                                                              : row.releaseIds.filter(
                                                                                                                                    (
                                                                                                                                        id,
                                                                                                                                    ) =>
                                                                                                                                        id !==
                                                                                                                                        release.id,
                                                                                                                                ),
                                                                                                                      removeWishReleaseIds:
                                                                                                                          checked
                                                                                                                              ? row.removeWishReleaseIds
                                                                                                                              : row.removeWishReleaseIds.filter(
                                                                                                                                    (
                                                                                                                                        id,
                                                                                                                                    ) =>
                                                                                                                                        id !==
                                                                                                                                        release.id,
                                                                                                                                ),
                                                                                                                  }
                                                                                                                : row,
                                                                                                    ),
                                                                                            );
                                                                                        }}
                                                                                    />{' '}
                                                                                    {
                                                                                        release.title
                                                                                    }{' '}
                                                                                    —{' '}
                                                                                    {release.date ??
                                                                                        'Unknown date'}{' '}
                                                                                    —{' '}
                                                                                    {release
                                                                                        .formats
                                                                                        .length
                                                                                        ? release.formats
                                                                                              .map(
                                                                                                  (
                                                                                                      format,
                                                                                                  ) =>
                                                                                                      formatLabels[
                                                                                                          format
                                                                                                      ],
                                                                                              )
                                                                                              .join(
                                                                                                  ', ',
                                                                                              )
                                                                                        : 'Unknown format'}
                                                                                    {savedReleases[
                                                                                        list ??
                                                                                            'library'
                                                                                    ].includes(
                                                                                        release.id,
                                                                                    )
                                                                                        ? ' — already saved'
                                                                                        : ''}
                                                                                    {list ===
                                                                                        'library' &&
                                                                                        (releaseCopyCounts.find(
                                                                                            (
                                                                                                entry,
                                                                                            ) =>
                                                                                                entry.releaseId ===
                                                                                                release.id,
                                                                                        )
                                                                                            ?.count ??
                                                                                            0) >
                                                                                            1 &&
                                                                                        ` — ${releaseCopyCounts.find((entry) => entry.releaseId === release.id)?.count} Copies saved`}
                                                                                </label>
                                                                                {list ===
                                                                                    'library' &&
                                                                                    savedReleases.wishlist.includes(
                                                                                        release.id,
                                                                                    ) &&
                                                                                    !removedReleaseIds.includes(
                                                                                        release.id,
                                                                                    ) &&
                                                                                    (item.releaseIds.includes(
                                                                                        release.id,
                                                                                    ) ||
                                                                                        savedReleases.library.includes(
                                                                                            release.id,
                                                                                        )) && (
                                                                                        <label>
                                                                                            <input
                                                                                                type='checkbox'
                                                                                                checked={item.removeWishReleaseIds.includes(
                                                                                                    release.id,
                                                                                                )}
                                                                                                onChange={(
                                                                                                    event,
                                                                                                ) => {
                                                                                                    const checked =
                                                                                                        event
                                                                                                            .target
                                                                                                            .checked;
                                                                                                    setDraft(
                                                                                                        (
                                                                                                            current,
                                                                                                        ) =>
                                                                                                            current.map(
                                                                                                                (
                                                                                                                    row,
                                                                                                                    i,
                                                                                                                ) =>
                                                                                                                    i ===
                                                                                                                    index
                                                                                                                        ? {
                                                                                                                              ...row,
                                                                                                                              removeWishReleaseIds:
                                                                                                                                  checked
                                                                                                                                      ? [
                                                                                                                                            ...row.removeWishReleaseIds,
                                                                                                                                            release.id,
                                                                                                                                        ]
                                                                                                                                      : row.removeWishReleaseIds.filter(
                                                                                                                                            (
                                                                                                                                                id,
                                                                                                                                            ) =>
                                                                                                                                                id !==
                                                                                                                                                release.id,
                                                                                                                                        ),
                                                                                                                          }
                                                                                                                        : row,
                                                                                                            ),
                                                                                                    );
                                                                                                }}
                                                                                            />{' '}
                                                                                            Remove{' '}
                                                                                            {
                                                                                                release.title
                                                                                            }{' '}
                                                                                            from
                                                                                            Wishlist
                                                                                        </label>
                                                                                    )}
                                                                            </div>
                                                                        ),
                                                                    )}
                                                            </FormatSelectorPanel>
                                                        </>
                                                    )}
                                                </FormatSelector>
                                            </details>
                                            {item.selected &&
                                                item.releaseIds.length > 0 && (
                                                    <label>
                                                        <input
                                                            type='checkbox'
                                                            checked={
                                                                item.includeUnspecified
                                                            }
                                                            onChange={(event) =>
                                                                setDraft(
                                                                    (current) =>
                                                                        current.map(
                                                                            (
                                                                                row,
                                                                                i,
                                                                            ) =>
                                                                                i ===
                                                                                index
                                                                                    ? {
                                                                                          ...row,
                                                                                          includeUnspecified:
                                                                                              event
                                                                                                  .target
                                                                                                  .checked,
                                                                                      }
                                                                                    : row,
                                                                        ),
                                                                )
                                                            }
                                                        />{' '}
                                                        Also add an unspecified
                                                        Release
                                                    </label>
                                                )}
                                        </>
                                    )}
                                </fieldset>
                            ))}
                            {error && (
                                <p id='edition-selection-error' role='alert'>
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
                            {busy && <p role='status'>Saving selections...</p>}
                            <div className='dialog-actions'>
                                <button
                                    type='submit'
                                    className='button'
                                    disabled={busy || statusUnknown}
                                >
                                    {busy ? 'Saving…' : 'Save selections'}
                                </button>
                                <button
                                    type='button'
                                    className='button secondary-button'
                                    disabled={busy}
                                    onClick={close}
                                >
                                    Close
                                </button>
                            </div>
                        </form>
                    </Dialog.Popup>
                </Dialog.Portal>
            </Dialog.Root>
            <ReleaseCollectionContext.Provider value={releaseCollection}>
                {children}
            </ReleaseCollectionContext.Provider>
        </>
    );
}
