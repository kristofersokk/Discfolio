'use client';

import { Dialog } from '@base-ui/react/dialog';
import { Menu } from '@base-ui/react/menu';
import { Tabs } from '@base-ui/react/tabs';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
    ComponentProps,
    FormEvent,
    ReactNode,
    SetStateAction,
} from 'react';
import type { Album } from '../../../catalog/musicbrainz';
import {
    editionNameSchema,
    editionSelectionsChangeSchema,
    editionSelectionsResponseSchema,
    catalogReleasePageSchema,
    formatLabels,
    normalizeEditionName,
    ownedFormats,
    type EditionSelection,
    type CatalogRelease,
    type NamedEdition,
    type OwnedFormat,
} from '../../../library/schemas';
import { requestCollectionCountRefresh } from '../../collection-counts';
import { readLibraryResponse } from '../../library-response';
import { AlbumArtwork } from '../../album-artwork';
import {
    metadataValuesWithFallback,
    type MetadataValues,
} from '../../../library/metadata';
import { MetadataDialog } from '../../catalog-source-menu';
import {
    discogsAlbumUrl,
    DisplayedDiscogsFieldAttribution,
    DisplayedDiscogsValue,
} from '../../discogs-attribution';
import { ArtistCredits } from '../../artist-credits';
import { notifyError, useToasts } from '../../toasts';
import { compareReleases } from '../../../library/release-order';
import {
    albumRefreshMenuActions,
    editionReleases,
    musicBrainzUrl,
} from '../../catalog-actions';

type List = 'library' | 'wishlist';

function ActionMenu({
    label,
    disabled,
    triggerRef,
    finalFocus,
    children,
}: {
    label: string;
    disabled: boolean;
    triggerRef: ComponentProps<typeof Menu.Trigger>['ref'];
    finalFocus: ComponentProps<typeof Menu.Popup>['finalFocus'];
    children: ReactNode;
}) {
    return (
        <Menu.Root>
            <Menu.Trigger
                ref={triggerRef}
                className='collection-menu-trigger'
                aria-label={label}
                disabled={disabled}
            >
                <span aria-hidden='true'>⋯</span>
            </Menu.Trigger>
            <Menu.Portal>
                <Menu.Positioner
                    className='collection-menu-positioner'
                    side='bottom'
                    align='end'
                    sideOffset={6}
                >
                    <Menu.Popup
                        className='collection-menu'
                        finalFocus={finalFocus}
                    >
                        {children}
                    </Menu.Popup>
                </Menu.Positioner>
            </Menu.Portal>
        </Menu.Root>
    );
}

const releaseTabs: [string, string][] = [
    ['all', 'All'],
    ...Object.entries(formatLabels),
    ['unknown', 'Unknown'],
];
type Draft = {
    name: string | null;
    selected: boolean;
    formats: OwnedFormat[];
    removeWish: boolean;
    removeWishReleaseIds: string[];
    releaseIds: string[];
    includeUnspecified: boolean;
    releaseFilter: string;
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
            removeWishReleaseIds: [],
            releaseIds: [],
            includeUnspecified: formats != null,
            releaseFilter: 'all',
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
        added.push({
            name,
            selected: false,
            formats: [],
            removeWish: false,
            removeWishReleaseIds: [],
            releaseIds: [],
            includeUnspecified: false,
            releaseFilter: 'all',
        });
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
    catalogReleases,
    releaseRevision,
    onRefreshAlbumMetadata,
    refreshingAlbumMetadata,
    onRefreshReleases,
    refreshingReleases,
}: {
    album: Album;
    catalog: NamedEdition[];
    catalogReleases: CatalogRelease[];
    releaseRevision: number;
    onRefreshAlbumMetadata: () => void;
    refreshingAlbumMetadata: boolean;
    onRefreshReleases: () => void;
    refreshingReleases: boolean;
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
    }>({ key: 'standard', values: {} });
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [list, setList] = useState<List | null>(null);
    const [scope, setScope] = useState<string | null | undefined>(undefined);
    const [draft, setDraftState] = useState<Draft[]>([]);
    const [initial, setInitial] = useState<Draft[]>([]);
    const [name, setName] = useState('');
    const [errorField, setErrorField] = useState<'name' | null>(null);
    const [busy, setBusy] = useState(false);
    const [statusUnknown, setStatusUnknown] = useState(false);
    const [releases, setReleases] = useState<CatalogRelease[]>([]);
    const [savedReleases, setSavedReleases] = useState({
        library: [] as string[],
        wishlist: [] as string[],
    });
    const [releaseCopyCounts, setReleaseCopyCounts] = useState<
        { releaseId: string; count: number }[]
    >([]);
    const [removedReleaseIds, setRemovedReleaseIds] = useState<string[]>([]);
    const [releaseError, setReleaseError] = useState('');
    const [releaseLoading, setReleaseLoading] = useState(false);
    const [releasesIncomplete, setReleasesIncomplete] = useState(false);
    const nameInput = useRef<HTMLInputElement>(null);
    const dialogTrigger = useRef<HTMLElement | null>(null);
    const albumActionsTrigger = useRef<HTMLButtonElement>(null);
    const addEditionTrigger = useRef<HTMLButtonElement>(null);
    const editionMenuTriggers = useRef(new Map<string, HTMLButtonElement>());
    const suggestions = useMemo(
        () =>
            catalogReleases.flatMap((release) => {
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
        [album.title, catalogReleases],
    );
    const visibleDraft = addSuggestions(draft, suggestions);
    const scopedDraft = visibleDraft
        .map((item, index) => ({ item, index }))
        .filter(({ item }) => scope === undefined || item.name === scope);
    function setDraft(update: SetStateAction<Draft[]>) {
        setDraftState((current) =>
            typeof update === 'function'
                ? update(addSuggestions(current, suggestions))
                : update,
        );
    }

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
    }, [album.id, attempt, notify]);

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
    ) {
        dialogTrigger.current =
            trigger ??
            (document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null);
        setScope(edition);
        const rows = makeDraft(next, editions, catalog, suggestions);
        setDraft(rows);
        setRemovedReleaseIds([]);
        setInitial(rows);
        setName('');
        setError('');
        setErrorField(null);
        setList(next);
    }

    async function remove(next: List, edition?: string | null) {
        const label = next === 'library' ? 'Library' : 'Wishlist';
        const target =
            edition === undefined
                ? 'this Album'
                : `${edition ?? 'Standard'} Edition`;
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
                        edition,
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
            notify(`${target} removed from ${label}.`);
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
        edition?: string | null,
        hero = false,
    ) {
        const label = next === 'library' ? 'Library' : 'Wishlist';
        const target =
            edition === undefined
                ? 'Album'
                : `${edition ?? 'Standard'} Edition`;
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
                    active ? void remove(next, edition) : open(next, edition)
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
            (selectionSnapshot(visibleDraft) !==
                selectionSnapshot(addSuggestions(initial, suggestions)) ||
                name.trim() ||
                removedReleaseIds.length > 0) &&
            !window.confirm('Discard unsaved Edition changes?')
        )
            return;
        closeDialogAndRestoreFocus();
        if (!statusUnknown) {
            setError('');
            setErrorField(null);
        }
    }

    function addEdition() {
        const parsed = editionNameSchema.safeParse(name);
        if (!parsed.success) {
            setErrorField('name');
            setError(
                parsed.error.issues[0]?.message ?? 'Enter an Edition name.',
            );
            nameInput.current?.focus();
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
            setErrorField('name');
            setError('An Edition with this name already exists.');
            nameInput.current?.focus();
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
                    removeWishReleaseIds: [],
                    releaseIds: [],
                    includeUnspecified: false,
                    releaseFilter: 'all',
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
        setErrorField(null);
    }

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!list) return;
        if (name.trim()) {
            setErrorField('name');
            setError('Add the named Edition before saving your selections.');
            return;
        }
        const value = {
            list,
            album: { ...album, credits: album.credits ?? [] },
            removeReleaseIds: removedReleaseIds,
            selections: draft
                .filter((item) => {
                    if (!item.selected) return false;
                    const hasSavedRelease = releases.some(
                        (release) =>
                            savedReleases[list].includes(release.id) &&
                            ((!release.standard && !release.editionId) ||
                                (item.name === null
                                    ? release.standard
                                    : catalog.some(
                                          (edition) =>
                                              edition.id ===
                                                  release.editionId &&
                                              normalizeEditionName(
                                                  edition.name,
                                              ) ===
                                                  normalizeEditionName(
                                                      item.name ?? '',
                                                  ),
                                      ))),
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
                        name: editionName,
                        formats,
                        removeWish,
                        releaseIds,
                        removeWishReleaseIds,
                        includeUnspecified,
                    }) => ({
                        name: editionName,
                        formats:
                            (releaseIds.length ||
                                removeWishReleaseIds.length) &&
                            !includeUnspecified &&
                            formats.length === 0
                                ? null
                                : formats,
                        removeWish: removeWish && formats.length > 0,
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
            setErrorField(name.trim() ? 'name' : null);
            setError(
                parsed.error.issues[0]?.message ??
                    'Invalid Edition selections.',
            );
            if (name.trim()) nameInput.current?.focus();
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
                    <h1>
                        {album.title}{' '}
                        <DisplayedDiscogsFieldAttribution
                            sources={album.metadataSources}
                            field='title'
                            url={discogsAlbumUrl(album.sourceIds?.discogs)}
                        />
                    </h1>
                    <p className='muted'>
                        <DisplayedDiscogsValue
                            sources={album.metadataSources}
                            field={album.credits?.length ? 'credits' : 'artist'}
                            url={discogsAlbumUrl(album.sourceIds?.discogs)}
                        >
                            <ArtistCredits
                                credits={album.credits}
                                fallback={album.artist}
                            />
                        </DisplayedDiscogsValue>
                        {album.year ? ' · ' : ''}
                        {album.year && (
                            <DisplayedDiscogsValue
                                sources={album.metadataSources}
                                field='year'
                                url={discogsAlbumUrl(album.sourceIds?.discogs)}
                            >
                                {album.year}
                            </DisplayedDiscogsValue>
                        )}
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
                        <ActionMenu
                            triggerRef={albumActionsTrigger}
                            label='Album actions'
                            disabled={false}
                            finalFocus={albumActionsTrigger}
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
                            <Menu.LinkItem
                                className='collection-menu-item'
                                href={musicBrainzUrl('release-group', album.id)}
                                target='_blank'
                                rel='noopener noreferrer'
                                closeOnClick
                            >
                                View Album in MusicBrainz
                            </Menu.LinkItem>
                        </ActionMenu>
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
                discogsUrl={discogsAlbumUrl(album.sourceIds?.discogs)}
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
                    <h2>Editions</h2>
                    <button
                        ref={addEditionTrigger}
                        type='button'
                        className='button secondary-button'
                        disabled={loading || !!error || statusUnknown}
                        onClick={() =>
                            open(
                                'library',
                                undefined,
                                addEditionTrigger.current,
                            )
                        }
                    >
                        Add edition
                    </button>
                </div>
                <div className='edition-cards'>
                    {makeDraft('library', editions, catalog, suggestions).map(
                        (item) => {
                            const catalogEdition = catalog.find(
                                (entry) => entry.name === item.name,
                            );
                            const associatedReleases = editionReleases(
                                catalogReleases,
                                {
                                    editionId: catalogEdition?.id ?? null,
                                    standard: item.name === null,
                                },
                            );
                            const release = catalogReleases.find((entry) =>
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
                                    className='edition-editor edition-card'
                                >
                                    <AlbumArtwork
                                        id={album.id}
                                        edition={catalogEdition?.id}
                                        release={release?.id}
                                        revision={releaseRevision}
                                    />
                                    <h3>{item.name ?? 'Standard'}</h3>
                                    <div className='edition-actions'>
                                        {(['library', 'wishlist'] as const).map(
                                            (next) => {
                                                const selected = editions.find(
                                                    (entry) =>
                                                        entry.name ===
                                                        item.name,
                                                );
                                                const active =
                                                    next === 'library'
                                                        ? (selected?.libraryCount ??
                                                              0) > 0
                                                        : (selected?.wishlistCount ??
                                                              0) > 0;
                                                return (
                                                    <span key={next}>
                                                        {action(
                                                            next,
                                                            active,
                                                            item.name,
                                                        )}
                                                    </span>
                                                );
                                            },
                                        )}
                                        <ActionMenu
                                            triggerRef={(
                                                element: HTMLButtonElement | null,
                                            ) => {
                                                const key =
                                                    item.name ?? 'standard';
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
                                            label={`${item.name ?? 'Standard'} Edition actions`}
                                            disabled={false}
                                            finalFocus={() =>
                                                editionMenuTriggers.current.get(
                                                    item.name ?? 'standard',
                                                ) ?? null
                                            }
                                        >
                                            <Menu.Item
                                                className='collection-menu-item'
                                                aria-haspopup='dialog'
                                                onClick={() => {
                                                    const selected =
                                                        editions.find(
                                                            (entry) =>
                                                                entry.name ===
                                                                item.name,
                                                        );
                                                    setEditionMetadata({
                                                        key:
                                                            item.name ??
                                                            'standard',
                                                        values: {
                                                            Name:
                                                                item.name ===
                                                                    null ||
                                                                (!catalogEdition &&
                                                                    !selected)
                                                                    ? {
                                                                          'locally-inferred':
                                                                              item.name ??
                                                                              'Standard',
                                                                      }
                                                                    : {
                                                                          unknown:
                                                                              item.name,
                                                                      },
                                                            ...(catalogEdition
                                                                ?.catalogFormats
                                                                .length
                                                                ? {
                                                                      'Associated Release formats':
                                                                          {
                                                                              'locally-inferred':
                                                                                  catalogEdition.catalogFormats,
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
                                                    setShowEditionMetadata(
                                                        true,
                                                    );
                                                }}
                                            >
                                                View metadata
                                            </Menu.Item>
                                            <Menu.Item
                                                className='collection-menu-item'
                                                disabled={
                                                    loading || busy || !!error
                                                }
                                                aria-haspopup='dialog'
                                                onClick={() =>
                                                    open(
                                                        'library',
                                                        item.name,
                                                        editionMenuTriggers.current.get(
                                                            item.name ??
                                                                'standard',
                                                        ),
                                                    )
                                                }
                                            >
                                                Edit {item.name ?? 'Standard'}{' '}
                                                Library selections and exact
                                                Releases
                                            </Menu.Item>
                                            <Menu.Item
                                                className='collection-menu-item'
                                                disabled={
                                                    loading || busy || !!error
                                                }
                                                aria-haspopup='dialog'
                                                onClick={() =>
                                                    open(
                                                        'wishlist',
                                                        item.name,
                                                        editionMenuTriggers.current.get(
                                                            item.name ??
                                                                'standard',
                                                        ),
                                                    )
                                                }
                                            >
                                                Edit {item.name ?? 'Standard'}{' '}
                                                Wishlist selections and exact
                                                Releases
                                            </Menu.Item>
                                            {associatedReleases.map(
                                                (associatedRelease) => (
                                                    <Menu.LinkItem
                                                        key={
                                                            associatedRelease.id
                                                        }
                                                        className='collection-menu-item'
                                                        href={musicBrainzUrl(
                                                            'release',
                                                            associatedRelease.id,
                                                        )}
                                                        target='_blank'
                                                        rel='noopener noreferrer'
                                                        closeOnClick
                                                    >
                                                        View{' '}
                                                        {
                                                            associatedRelease.title
                                                        }{' '}
                                                        in MusicBrainz
                                                    </Menu.LinkItem>
                                                ),
                                            )}
                                        </ActionMenu>
                                    </div>
                                </article>
                            );
                        },
                    )}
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
                            setErrorField(null);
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
                                                item.formats.length > 0 &&
                                                editions.find(
                                                    (edition) =>
                                                        edition.name ===
                                                        item.name,
                                                )?.wishlistFormats != null && (
                                                    <label>
                                                        <input
                                                            type='checkbox'
                                                            checked={
                                                                item.removeWish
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
                                                    ? 'Unspecified Release: choose at least one owned format, or choose exact Releases below.'
                                                    : 'Unspecified Release: desired formats (leave empty for any format), or choose exact Releases below.'}
                                            </p>
                                            <div className='format-options'>
                                                {ownedFormats.map((format) => (
                                                    <label key={format}>
                                                        <input
                                                            type='checkbox'
                                                            checked={item.formats.includes(
                                                                format,
                                                            )}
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
                                                        {formatLabels[format]}
                                                    </label>
                                                ))}
                                            </div>
                                            <details className='release-picker'>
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
                                                <Tabs.Root
                                                    className='segmented-tabs release-picker-tabs'
                                                    value={item.releaseFilter}
                                                    onValueChange={(value) => {
                                                        const releaseFilter =
                                                            releaseTabs.find(
                                                                ([candidate]) =>
                                                                    candidate ===
                                                                    value,
                                                            )?.[0];
                                                        if (
                                                            releaseFilter ===
                                                            undefined
                                                        )
                                                            return;
                                                        setDraft((current) =>
                                                            current.map(
                                                                (row, i) =>
                                                                    i === index
                                                                        ? {
                                                                              ...row,
                                                                              releaseFilter:
                                                                                  releaseFilter,
                                                                          }
                                                                        : row,
                                                            ),
                                                        );
                                                    }}
                                                >
                                                    <Tabs.List
                                                        className='segmented-tabs-list'
                                                        aria-label='Release formats'
                                                        activateOnFocus
                                                    >
                                                        {releaseTabs.map(
                                                            ([
                                                                value,
                                                                label,
                                                            ]) => (
                                                                <Tabs.Tab
                                                                    className='segmented-tabs-tab'
                                                                    key={value}
                                                                    value={
                                                                        value
                                                                    }
                                                                >
                                                                    {label}
                                                                </Tabs.Tab>
                                                            ),
                                                        )}
                                                    </Tabs.List>
                                                    <Tabs.Panel
                                                        className='segmented-tabs-panel release-picker-panel'
                                                        value={
                                                            item.releaseFilter
                                                        }
                                                    >
                                                        {releases
                                                            .filter(
                                                                (release) => {
                                                                    const named =
                                                                        catalog.find(
                                                                            (
                                                                                edition,
                                                                            ) =>
                                                                                item.name !==
                                                                                    null &&
                                                                                normalizeEditionName(
                                                                                    edition.name,
                                                                                ) ===
                                                                                    normalizeEditionName(
                                                                                        item.name,
                                                                                    ),
                                                                        );
                                                                    return (
                                                                        (scope ===
                                                                            undefined &&
                                                                            !release.standard &&
                                                                            !release.editionId) ||
                                                                        (item.name ===
                                                                        null
                                                                            ? release.standard
                                                                            : release.editionId ===
                                                                              named?.id)
                                                                    );
                                                                },
                                                            )
                                                            .filter(
                                                                (release) =>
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
                                                            .map((release) => (
                                                                <div
                                                                    key={
                                                                        release.id
                                                                    }
                                                                >
                                                                    <label>
                                                                        <input
                                                                            type='checkbox'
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
                                                                        {!release.standard &&
                                                                        !release.editionId
                                                                            ? ' — Unclassified'
                                                                            : ''}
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
                                                            ))}
                                                    </Tabs.Panel>
                                                </Tabs.Root>
                                            </details>
                                            {item.releaseIds.length > 0 && (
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
                            {scope === undefined && (
                                <>
                                    <div className='search-field'>
                                        <label htmlFor='edition-selection-name'>
                                            New Edition name
                                        </label>
                                        <input
                                            ref={nameInput}
                                            id='edition-selection-name'
                                            className='dialog-text-input'
                                            value={name}
                                            maxLength={200}
                                            disabled={busy || statusUnknown}
                                            aria-invalid={
                                                errorField === 'name' ||
                                                undefined
                                            }
                                            aria-describedby={
                                                errorField === 'name'
                                                    ? 'edition-selection-error'
                                                    : undefined
                                            }
                                            onChange={(event) => {
                                                setName(event.target.value);
                                                if (errorField === 'name') {
                                                    setError('');
                                                    setErrorField(null);
                                                }
                                            }}
                                        />
                                    </div>
                                    <div className='dialog-actions'>
                                        <button
                                            type='button'
                                            className='button secondary-button'
                                            disabled={busy || statusUnknown}
                                            onClick={addEdition}
                                        >
                                            Add named Edition
                                        </button>
                                    </div>
                                </>
                            )}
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
                            </div>
                        </form>
                    </Dialog.Popup>
                </Dialog.Portal>
            </Dialog.Root>
        </>
    );
}
