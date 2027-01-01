'use client';

import { Dialog } from '@base-ui/react/dialog';
import { Menu } from '@base-ui/react/menu';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { z } from 'zod';
import { CollectionAction } from '@/components/molecules/collection-action';
import type { Album } from '@/catalog/musicbrainz';
import {
    unknownEditionName,
    editionSelectionsChangeSchema,
    editionSelectionsResponseSchema,
    fulfilledWishRemovalResponseSchema,
    catalogReleasePageSchema,
    formatLabels,
    ownedFormats,
    changedSince,
    type CollectionEntry,
    type EditionSelection,
    type CatalogRelease,
    type OwnedFormat,
    type WishTarget,
} from '@/library/schemas';
import { outdatedMessages, type OutdatedCode } from '@/library/store';
import { requestCollectionCountRefresh } from '@/app/collection-counts';
import { outdatedCode, readLibraryResponse } from '@/app/library-response';
import { AlbumArtwork } from '@/app/album-artwork';
import { ReadableError, readableMessage } from '@/app/readable-error';
import { focusAfterRetry, retryAreaProps } from '@/app/retry-focus';
import {
    FormatSelector,
    FormatSelectorPanel,
    formatFilterOptions,
    type FormatFilter,
} from '@/components/molecules/format-selector';
import { Button } from '@/components/atoms/button';
import {
    ConfirmationDialog,
    useConfirmation,
} from '@/components/organisms/confirmation-dialog';
import { Skeleton } from '@/components/atoms/skeleton';
import {
    EditionCardSkeletons,
    ReleasePickerSkeleton,
} from './release-list-skeleton';
import { EditionFormatLine } from './edition-labels';
import { WishHeart } from './wish-heart';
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
import {
    CatalogSourceMenu,
    MetadataDialog,
    RefreshMenuItem,
} from '@/app/catalog-source-menu';
import { ArtistCredits } from '@/components/molecules/artist-credits';
import { notifyError, useToasts } from '@/app/toasts';
import {
    discardConfirmation,
    draftRemovalConfirmation,
    scopedRemovalConfirmation,
} from '@/library/collection-confirmations';
import {
    anyEditionLabel,
    wishesBelowAlbum,
    wishesBelowEdition,
} from '@/library/wishes';
import { compareReleases } from '@/library/release-order';
import { releaseBadge, releaseDateLabels } from '@/library/release-groups';
import { ReleaseArtwork } from './release-artwork';
import {
    ReleaseDetailChips,
    ReleaseDetailsLine,
    ReleaseDisambiguation,
} from './release-detail-chips';
import {
    collectionListLabels,
    releaseCollectionState,
    type CollectionList,
} from '@/library/release-collection';
import {
    ReleaseCollectionContext,
    type ReleaseCollection,
    type RowRelease,
} from './release-collection-context';
import { FulfilledWishes } from './fulfilled-wishes';
import { MovedReleasesGroup, ReleaseElsewhereStrip } from './moved-release';
import {
    albumRefreshMenuActions,
    editionReleases,
    musicBrainzUrl,
} from '@/app/catalog-actions';

const releaseFormats = formatFilterOptions(true);
const wishNames = new Intl.ListFormat('en-GB');
type Draft = {
    /** Null is the Unknown edition that saving creates for an Album without Editions. */
    editionId: string | null;
    name: string;
    selected: boolean;
    /** Whether the Edition had an Edition-level selection when the draft started. */
    saved: boolean;
    formats: OwnedFormat[];
    removeWish: boolean;
    removeWishReleaseIds: string[];
    releaseIds: string[];
    includeUnspecified: boolean;
    releaseFilter: FormatFilter;
    /**
     * The Release the dialog was opened for from its row, or that was moved
     * here in the dialog, in its Edition's row: the exact Releases are shown
     * open, even for an Edition that has no Edition-level selection.
     */
    exactRelease: string | null;
};

/**
 * The row after a Release of its Edition was moved here. An Edition that was
 * switched on only to reach its exact Releases is switched off again, with
 * those still open, so that saving adds nothing for the whole Edition. Where
 * they were open without the switch, it was switched on for the Edition itself.
 */
function rowAfterMove(row: Draft, releaseId: string): Draft {
    const others = (ids: string[]) => ids.filter((id) => id !== releaseId);
    // Choices about this Release were made before it was here.
    const kept = {
        ...row,
        releaseIds: others(row.releaseIds),
        removeWishReleaseIds: others(row.removeWishReleaseIds),
    };
    if (
        !row.selected ||
        row.saved ||
        row.exactRelease !== null ||
        row.formats.length > 0 ||
        row.includeUnspecified
    )
        return kept;
    return {
        ...kept,
        selected: false,
        removeWish: false,
        exactRelease: releaseId,
    };
}

/** The Copies that a change added and the wishes that they fulfil. */
type Fulfilled = NonNullable<ReturnType<typeof readSelections>['fulfilled']>;

function readAnswer<T>(schema: z.ZodType<T>, value: unknown): T {
    const result = schema.safeParse(value);
    if (!result.success)
        throw new ReadableError(
            'Editions returned an invalid response. Please retry.',
        );
    return result.data;
}
const readSelections = (value: unknown) =>
    readAnswer(editionSelectionsResponseSchema, value);

function makeDraft(editions: EditionSelection[]): Draft[] {
    const rows: { id: string | null; name: string }[] = editions.length
        ? editions
        : [{ id: null, name: unknownEditionName }];
    return rows.map(({ id, name }) => {
        const edition = editions.find((item) => item.id === id);
        const formats = edition?.libraryFormats;
        return {
            editionId: id,
            name,
            selected: formats != null,
            saved: formats != null,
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
    ownPath,
    catalogReleases,
    editionRevision,
    onEditionsOutdated,
    releaseRevision,
    onRefreshAlbumMetadata,
    refreshingAlbumMetadata,
    onRefreshReleases,
    refreshingReleases,
    children,
}: {
    album: Album;
    /** The path of this Album page, its way back included. */
    ownPath: string;
    catalogReleases: CatalogRelease[];
    /** Changes when Release discovery or a refresh derived the Editions again. */
    editionRevision: number;
    /** Called when the server says that the shown Editions are not current. */
    onEditionsOutdated: () => void;
    releaseRevision: number;
    onRefreshAlbumMetadata: () => void;
    refreshingAlbumMetadata: boolean;
    onRefreshReleases: () => void;
    refreshingReleases: boolean;
    /** The Releases list, whose rows act on the exact Releases. */
    children?: ReactNode;
}) {
    const notify = useToasts();
    const router = useRouter();
    const { ask, dialog: question } = useConfirmation();
    const [editions, setEditions] = useState<EditionSelection[]>([]);
    const [membership, setMembership] = useState({
        hasLibrary: false,
        hasWishlist: false,
    });
    const [albumWishFormats, setAlbumWishFormats] = useState<
        OwnedFormat[] | null
    >(null);
    const [loading, setLoading] = useState(true);
    const [showAlbumMetadata, setShowAlbumMetadata] = useState(false);
    const [showEditionMetadata, setShowEditionMetadata] = useState(false);
    const [editionMetadata, setEditionMetadata] = useState<{
        key: string;
        values: MetadataValues;
    }>({ key: '', values: {} });
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    /** Says that a change was refused because the page was outdated. */
    const [outdatedError, setOutdatedError] = useState('');
    const [dialogOpen, setDialogOpen] = useState(false);
    const [scope, setScope] = useState<string | null | undefined>(undefined);
    const [draft, setDraftState] = useState<Draft[]>([]);
    const [initial, setInitial] = useState<Draft[]>([]);
    // The Editions the draft was made from; `editions` can change under it.
    const [draftEditions, setDraftEditions] = useState<EditionSelection[]>([]);
    // The Album's Copies and wishes, and those the draft was made from, which
    // include what this page itself changed since.
    const [entries, setEntries] = useState<CollectionEntry[]>([]);
    const draftEntries = useRef<CollectionEntry[]>([]);
    // Counts the drafts, so that a late answer can tell whether its own is open.
    const draftNumber = useRef(0);
    const [busy, setBusy] = useState(false);
    // The Edition whose removal from the Library is running (`null`: the Album).
    const [removing, setRemoving] = useState<{
        editionId: string | null;
    } | null>(null);
    const [statusUnknown, setStatusUnknown] = useState(false);
    const [releases, setReleases] = useState<CatalogRelease[]>([]);
    const [savedReleases, setSavedReleases] = useState<
        Record<CollectionList, string[]>
    >({
        library: [],
        wishlist: [],
    });
    const [releaseCopyCounts, setReleaseCopyCounts] = useState<
        { releaseId: string; count: number }[]
    >([]);
    const [removedReleaseIds, setRemovedReleaseIds] = useState<string[]>([]);
    const [releaseError, setReleaseError] = useState('');
    const [releaseLoading, setReleaseLoading] = useState(false);
    const [releaseAttempt, setReleaseAttempt] = useState(0);
    const [openPickers, setOpenPickers] = useState<Record<number, boolean>>({});
    const [releasesIncomplete, setReleasesIncomplete] = useState(false);
    const [rowPending, setRowPending] =
        useState<ReleaseCollection['pending']>(null);
    // Several hearts can wait for each other.
    const [wishesSaving, setWishesSaving] = useState(0);
    const savingWish = wishesSaving > 0;
    const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
    const [releasesElsewhere, setReleasesElsewhere] = useState<
        ReturnType<typeof readSelections>['releasesElsewhere']
    >([]);
    // The Release whose entries are being moved here from another Album.
    const [moving, setMoving] = useState<string | null>(null);
    const [moveErrors, setMoveErrors] = useState<Record<string, string>>({});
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
    const statusArea = useRef<HTMLDivElement>(null);
    const [deleteErrors, setDeleteErrors] = useState<Record<string, string>>(
        {},
    );
    // Withdraws the offers to remove fulfilled wishes that are still shown.
    const offers = useRef(new Set<() => void>());
    // Settles once the last change is saved and shown (see `inTurn`).
    const lastChange = useRef<Promise<unknown>>(Promise.resolve());
    const scopedDraft = draft
        .map((item, index) => ({ item, index }))
        .filter(({ item }) => scope === undefined || item.editionId === scope);
    const setDraft = setDraftState;

    useEffect(() => {
        const controller = new AbortController();
        void inTurn(async () => {
            try {
                const response = await fetch(
                    `/api/albums/${encodeURIComponent(album.id)}/selections`,
                    { signal: controller.signal },
                );
                const data = readSelections(
                    await readLibraryResponse(response, 'Editions'),
                );
                if (!controller.signal.aborted) applySelections(data, false);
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
        });
        return () => controller.abort();
    }, [album.id, attempt, editionRevision, notify]);

    useEffect(() => {
        if (!dialogOpen) return;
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
    }, [album.id, dialogOpen, releaseRevision, releaseAttempt, notify]);

    // Another page would not show what an offer's button changes here.
    useEffect(() => {
        const shown = offers.current;
        return () => {
            for (const withdraw of shown) withdraw();
        };
    }, []);

    /** Opens the Library dialog, for one Edition or for all of them. */
    function open(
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
        const rows = makeDraft(editions).map((row) =>
            exactRelease !== undefined && row.editionId === edition
                ? { ...row, exactRelease }
                : row,
        );
        startDraft(rows, { editions, entries });
        setError('');
        setOutdatedError('');
        setDialogOpen(true);
    }

    function startDraft(
        rows: Draft[],
        madeFrom: { editions: EditionSelection[]; entries: CollectionEntry[] },
    ) {
        draftNumber.current += 1;
        setDraft(rows);
        setInitial(rows);
        setDraftEditions(madeFrom.editions);
        draftEntries.current = madeFrom.entries;
        setRemovedReleaseIds([]);
    }

    /**
     * Replaces an outdated draft with the current Editions and their saved
     * selections, and asks to choose again. The unsaved choices are dropped:
     * which Edition they are meant for now would be a guess. All Editions are
     * shown, as the one the dialog was opened for may be gone.
     */
    async function restartDraft(code: OutdatedCode) {
        const current = await showCurrentEditions();
        if (current) {
            startDraft(makeDraft(current.editions), current);
            setScope(undefined);
            setOpenPickers({});
            setReleaseAttempt((value) => value + 1);
        }
        const message = outdatedMessage(code, current !== null);
        setError(message);
        notify(message, 'error');
    }

    const outdatedMessage = (code: OutdatedCode, currentShown: boolean) =>
        `${outdatedMessages[code]} ${
            currentShown
                ? 'Check the current ones and choose again.'
                : 'The current ones could not be loaded. Please retry.'
        }`;

    /** Loads and shows the current Editions, or resolves to null. */
    async function showCurrentEditions() {
        try {
            const response = await fetch(
                `/api/albums/${encodeURIComponent(album.id)}/selections`,
            );
            const current = readSelections(
                await readLibraryResponse(response, 'Editions'),
            );
            applySelections(current);
            return current;
        } catch {
            return null;
        }
    }

    /**
     * After a change outside the dialog was refused, shows the current Editions
     * with the reason above them, if they could be loaded.
     */
    async function showWhatChanged(code: OutdatedCode) {
        onEditionsOutdated();
        const current = await showCurrentEditions();
        const message = outdatedMessage(code, current !== null);
        notify(message, 'error');
        if (current) setOutdatedError(message);
        return { current, message };
    }

    /**
     * Shows the saved selections; after a change, the navigation counts are
     * refreshed too. `own` tells which entries the change of this page was
     * about: an open draft takes them over, and stays outdated by any others.
     */
    function applySelections(
        data: ReturnType<typeof readSelections>,
        changed = true,
        own?: (entry: CollectionEntry) => boolean,
    ) {
        setEditions(data.editions);
        setEntries(data.entries);
        if (own)
            draftEntries.current = [
                ...draftEntries.current.filter((entry) => !own(entry)),
                ...data.entries.filter(own),
            ];
        setSavedReleases({
            library: data.libraryReleaseIds,
            wishlist: data.wishlistReleaseIds,
        });
        setReleasesElsewhere(data.releasesElsewhere);
        setReleaseCopyCounts(data.libraryReleaseCopyCounts);
        setMembership({
            hasLibrary: data.hasLibrary,
            hasWishlist: data.hasWishlist,
        });
        setAlbumWishFormats(data.albumWishFormats);
        if (changed) requestCollectionCountRefresh();
    }

    const releaseSelections = {
        libraryReleaseIds: savedReleases.library,
        wishlistReleaseIds: savedReleases.wishlist,
        releasesElsewhere,
        editions,
    };
    /** Why the Release cannot be chosen in the dialog, or null: another Album holds it. */
    const choiceBlocked = (releaseId: string) =>
        releaseCollectionState(releaseSelections, releaseId).blocked.library;

    /** The date each Release shows: its year, or month and year when Releases of its Edition share the year. */
    const releaseDates = new Map<string, string>();
    for (const edition of new Set(releases.map((r) => r.editionId)))
        for (const [id, label] of releaseDateLabels(
            releases.filter((release) => release.editionId === edition),
        ))
            releaseDates.set(id, label);
    const copyCount = (releaseId: string) =>
        releaseCopyCounts.find((entry) => entry.releaseId === releaseId)
            ?.count ?? 0;

    /**
     * Runs a change, or loads the selections, once the changes before it are
     * saved and shown: answers that overlap could show the older selections
     * last. The control that started a change shows at once that it is pending.
     */
    function inTurn<T>(change: () => Promise<T>): Promise<T> {
        const turn = lastChange.current.then(change);
        lastChange.current = turn.catch(() => {});
        return turn;
    }

    /**
     * Sends a change that a Release row made to one exact Release. It names
     * only that Release, so the server keeps every other selection as saved.
     */
    async function saveRowChange(
        list: CollectionList,
        releaseId: string,
        send: () => Promise<Response>,
        done: string,
        failure: string,
    ) {
        setRowPending({ list, releaseId });
        setRowErrors(({ [releaseId]: _previous, ...rest }) => rest);
        setMoveErrors(({ [releaseId]: _previous, ...rest }) => rest);
        await inTurn(async () => {
            try {
                const data = readSelections(
                    await readLibraryResponse(await send(), 'Editions'),
                );
                applySelections(
                    data,
                    true,
                    (entry) => entry.releaseId === releaseId,
                );
                notifySaved(done, data.fulfilled);
            } catch (caught) {
                const message = notifyError(notify, caught, failure);
                setRowErrors((current) => ({
                    ...current,
                    [releaseId]: message,
                }));
            } finally {
                setRowPending(null);
            }
        });
    }

    /**
     * Moves the Release's Copies and wish here from the Albums that listed it
     * before. It is saved at once, also in the dialog, whose other unsaved
     * choices stay: the move changes no Edition of this Album. The dialog can be
     * closed meanwhile, and a draft started since is left alone.
     */
    async function moveEntriesHere(release: RowRelease) {
        const request = async (init?: RequestInit) =>
            readSelections(
                await readLibraryResponse(
                    await fetch(
                        `/api/albums/${encodeURIComponent(album.id)}/selections`,
                        init,
                    ),
                    'Editions',
                ),
            );
        const movedIn = draftNumber.current;
        setMoving(release.id);
        setMoveErrors(({ [release.id]: _previous, ...rest }) => rest);
        const own = (entry: CollectionEntry) => entry.releaseId === release.id;
        await inTurn(async () => {
            try {
                try {
                    applySelections(
                        await request({
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ releaseId: release.id }),
                        }),
                        true,
                        own,
                    );
                } catch (caught) {
                    // The answer to a finished move may be lost, and the entry may
                    // be gone, so what is saved now is shown.
                    const current = await request().catch(() => null);
                    if (!current) throw caught;
                    applySelections(current, true, own);
                    const state = releaseCollectionState(current, release.id);
                    if (state.elsewhere || !(state.library || state.wishlist))
                        throw caught;
                }
                if (draftNumber.current === movedIn) {
                    setRemovedReleaseIds((ids) =>
                        ids.filter((id) => id !== release.id),
                    );
                    setDraft((current) =>
                        current.map((row) =>
                            row.editionId === release.editionId
                                ? rowAfterMove(row, release.id)
                                : row,
                        ),
                    );
                }
                notify(`${release.title} moved to this Album.`);
            } catch (caught) {
                const message = notifyError(
                    notify,
                    caught,
                    `${release.title} could not be moved to this Album. Please retry.`,
                );
                setMoveErrors((current) => ({
                    ...current,
                    [release.id]: message,
                }));
            } finally {
                setMoving(null);
            }
        });
    }

    /** What saves the Album with its first entry. */
    const albumDetails = { ...album, credits: album.credits ?? [] };

    const wishPath = `/api/albums/${encodeURIComponent(album.id)}/wish`;
    const sendWish = (
        method: 'PUT' | 'DELETE',
        body: {
            target: WishTarget;
            formats?: OwnedFormat[];
            album?: typeof albumDetails;
        },
    ) =>
        fetch(wishPath, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });
    const releaseTarget = ({ id }: RowRelease): WishTarget => ({
        type: 'release',
        releaseId: id,
    });

    const releaseCollection: ReleaseCollection = {
        available:
            !loading &&
            !error &&
            !statusUnknown &&
            !rowPending &&
            !moving &&
            !savingWish,
        // A dialog's error does not stop a move.
        canMove:
            !loading &&
            !busy &&
            !statusUnknown &&
            !rowPending &&
            !moving &&
            !savingWish,
        moving,
        moveErrors,
        move: (release) => void moveEntriesHere(release),
        ownPath,
        state: (releaseId) =>
            releaseCollectionState(releaseSelections, releaseId),
        pending: rowPending,
        errors: rowErrors,
        add(list, release) {
            if (release.editionId === null) return;
            void saveRowChange(
                list,
                release.id,
                () =>
                    list === 'library'
                        ? fetch(
                              `/api/albums/${encodeURIComponent(album.id)}/selections`,
                              {
                                  method: 'PATCH',
                                  headers: {
                                      'Content-Type': 'application/json',
                                  },
                                  body: JSON.stringify({
                                      list,
                                      action: 'add',
                                      releaseId: release.id,
                                      album: albumDetails,
                                  }),
                              },
                          )
                        : sendWish('PUT', {
                              target: releaseTarget(release),
                              album: albumDetails,
                          }),
                `${release.title} added to ${collectionListLabels[list]}.`,
                `${release.title} could not be added to ${collectionListLabels[list]}. Please retry.`,
            );
        },
        editLibrary(release, trigger) {
            open(release.editionId, trigger, release.id);
        },
        removeWish(release) {
            void saveRowChange(
                'wishlist',
                release.id,
                () => sendWish('DELETE', { target: releaseTarget(release) }),
                `${release.title} removed from Wishlist.`,
                `${release.title} could not be removed from Wishlist. Please retry.`,
            );
        },
    };

    // Focuses the Release the dialog was opened for once its choice shows.
    useEffect(() => {
        if (!focusExactRelease.current || !exactReleaseChoice.current) return;
        focusExactRelease.current = false;
        exactReleaseChoice.current.focus();
    });

    /**
     * Saves the wish of an Album's or Edition's heart, or removes it when
     * `formats` is null, and resolves to why that failed, or to null. When the
     * Edition is no longer what the page shows, the current Editions are shown
     * with the reason above them, and the popover closes too.
     */
    async function changeWish(
        target: WishTarget,
        label: string,
        formats: OwnedFormat[] | null,
    ): Promise<string | null> {
        setWishesSaving((count) => count + 1);
        setOutdatedError('');
        return inTurn(async () => {
            try {
                const response = await (formats
                    ? sendWish('PUT', { target, formats, album: albumDetails })
                    : sendWish('DELETE', { target }));
                const code = await outdatedCode(response);
                if (code) {
                    const { current, message } = await showWhatChanged(code);
                    // Without them, the popover stays to try again.
                    return current ? null : message;
                }
                applySelections(
                    readSelections(
                        await readLibraryResponse(response, 'Editions'),
                    ),
                );
                notify(
                    formats
                        ? `${label} saved on Wishlist.`
                        : `${label} removed from Wishlist.`,
                );
                return null;
            } catch (caught) {
                return notifyError(
                    notify,
                    caught,
                    `${label} could not be ${formats ? 'saved on' : 'removed from'} Wishlist. Please retry.`,
                );
            } finally {
                setWishesSaving((count) => count - 1);
            }
        });
    }

    /** Says that a change is saved, and offers to remove the wishes it fulfils. */
    function notifySaved(message: string, fulfilled: Fulfilled | null) {
        if (!fulfilled) {
            notify(message);
            return;
        }
        offers.current.add(
            notify(message, 'success', {
                details: <FulfilledWishes wishes={fulfilled.wishes} />,
                action: 'Remove from Wishlist',
                run: () => removeFulfilledWishes(fulfilled),
            }),
        );
    }

    /**
     * Removes the wishes that the new Copies still fulfil, and resolves to why
     * that failed, or to null. A wish that was changed since stays.
     */
    async function removeFulfilledWishes({
        copyIds,
        wishes,
    }: Fulfilled): Promise<string | null> {
        setWishesSaving((count) => count + 1);
        setOutdatedError('');
        return inTurn(async () => {
            try {
                const response = await fetch(wishPath, {
                    method: 'DELETE',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        fulfilled: {
                            copyIds,
                            wishIds: wishes.map(({ id }) => id),
                        },
                    }),
                });
                const data = readAnswer(
                    fulfilledWishRemovalResponseSchema,
                    await readLibraryResponse(response, 'Editions'),
                );
                applySelections(data, true, ({ id }) =>
                    wishes.some((wish) => wish.id === id),
                );
                const names = (kept: boolean) =>
                    wishes
                        .filter(
                            ({ id }) => data.keptWishIds.includes(id) === kept,
                        )
                        .map(
                            ({ editionName }) =>
                                editionName ??
                                `${anyEditionLabel} of ${album.title}`,
                        );
                const removed = names(false);
                const kept = names(true);
                if (removed.length)
                    notify(
                        `${wishNames.format(removed)} removed from Wishlist.`,
                    );
                if (kept.length)
                    notify(
                        `${wishNames.format(kept)} kept on Wishlist, as no new Copy fulfils ${kept.length === 1 ? 'it' : 'them'} now.`,
                    );
                return null;
            } catch (caught) {
                // Without an answer, they may be removed all the same.
                return readableMessage(
                    caught,
                    'Removal from Wishlist failed. Please retry.',
                );
            } finally {
                setWishesSaving((count) => count - 1);
            }
        });
    }

    async function remove(edition?: Draft) {
        const target = edition === undefined ? 'this Album' : edition.name;
        const removal = scopedRemovalConfirmation(
            edition === undefined
                ? editions
                : editions.filter(({ id }) => id === edition.editionId),
        );
        if (!(await ask(removal))) return;
        setBusy(true);
        setRemoving({ editionId: edition?.editionId ?? null });
        setError('');
        setOutdatedError('');
        // The card of an Edition that nothing uses any more is gone.
        const focusIfGone = (shown: readonly EditionSelection[]) => {
            if (
                edition?.editionId &&
                !shown.some(({ id }) => id === edition.editionId)
            )
                editionsHeading.current?.focus();
        };
        await inTurn(async () => {
            try {
                const response = await fetch(
                    `/api/albums/${encodeURIComponent(album.id)}/selections`,
                    {
                        method: 'DELETE',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            list: 'library',
                            editionId: edition?.editionId ?? undefined,
                            confirmedCopyIds: removal.copyIds,
                        }),
                    },
                );
                const code = await outdatedCode(response);
                if (code) {
                    const { current, message } = await showWhatChanged(code);
                    if (current) focusIfGone(current.editions);
                    else setError(message);
                    return;
                }
                const data = readSelections(
                    await readLibraryResponse(response, 'Editions'),
                );
                applySelections(data);
                focusIfGone(data.editions);
                notify(
                    `${edition === undefined ? target : target[0]!.toUpperCase() + target.slice(1)} removed from Library.`,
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
                setRemoving(null);
            }
        });
    }

    // A button that cannot work yet is not shown: a Skeleton keeps its place.
    const heroActionSkeleton = (
        <span className='album-hero-skeleton-action'>
            <Skeleton />
        </span>
    );

    function albumHeart() {
        if (loading) return heroActionSkeleton;
        const target = `${anyEditionLabel} of ${album.title}`;
        const change = (formats: OwnedFormat[] | null) =>
            changeWish({ type: 'album' }, target, formats);
        return (
            <WishHeart
                name={
                    albumWishFormats
                        ? 'On Wishlist: change or remove Album wish'
                        : 'Add Album to Wishlist'
                }
                target={target}
                formats={albumWishFormats}
                below={wishesBelowAlbum({
                    albumWishFormats,
                    wishlistReleaseIds: savedReleases.wishlist,
                    editions,
                })}
                disabled={busy || !!error}
                onSave={change}
                onRemove={() => change(null)}
            />
        );
    }

    /** The heart of an Edition's card, without `edition` while none is stored. */
    function editionHeart(name: string, edition: EditionSelection | undefined) {
        const formats = edition?.wishlistFormats ?? null;
        const change = (next: OwnedFormat[] | null) =>
            changeWish(
                {
                    type: 'edition',
                    editionId: edition?.id ?? null,
                    kind: edition?.kind ?? 'unknown',
                },
                name,
                next,
            );
        return (
            <WishHeart
                name={
                    formats
                        ? `On Wishlist: change or remove ${name} wish`
                        : `Add ${name} to Wishlist`
                }
                target={name}
                formats={formats}
                below={edition ? wishesBelowEdition(edition) : null}
                iconOnly
                disabled={loading || busy || !!error}
                onSave={change}
                onRemove={() => change(null)}
                // The card of an Edition that nothing uses any more is gone.
                onRemovedWhileOpen={() => editionsHeading.current?.focus()}
            />
        );
    }

    /** The Library action of the Album, or of an Edition's card. */
    function libraryAction(active: boolean, edition?: Draft) {
        const hero = edition === undefined;
        const target = hero ? 'Album' : edition.name;
        const name = active
            ? `Remove ${target} from Library`
            : `Add ${target} to Library`;
        if (loading && hero) return heroActionSkeleton;
        return (
            <CollectionAction
                list='library'
                on={active}
                // The hero shows "In Library" when on, so its name starts with
                // that label (Label in Name). The names say what a press does,
                // so the actions are not toggles.
                name={hero && active ? `In Library: remove ${target}` : name}
                iconOnly={!hero}
                size={hero ? 'md' : 'sm'}
                wrap={hero}
                offVariant='filled'
                title={hero ? undefined : name}
                pending={
                    removing !== null &&
                    removing.editionId === (edition?.editionId ?? null)
                }
                disabled={loading || busy || savingWish || !!error}
                // A failed removal's error disables the actions until a Retry.
                focusIfDisabled={() => statusArea.current}
                onClick={() =>
                    active ? void remove(edition) : open(edition?.editionId)
                }
            />
        );
    }

    function closeDialogAndRestoreFocus() {
        const trigger = dialogTrigger.current;
        setDialogOpen(false);
        if (trigger)
            requestAnimationFrame(() => {
                // Removing the last entry can remove the trigger's card, and a
                // new width can hide a Release row's button.
                if (trigger.checkVisibility()) trigger.focus();
                else editionsHeading.current?.focus();
            });
    }

    /** The question before the unsaved choices are dropped, null without any. */
    const unsavedChoices = () =>
        dialogOpen
            ? discardConfirmation({
                  initial,
                  draft,
                  removedReleaseIds,
                  releases,
                  releaseDates,
              })
            : null;

    async function close() {
        if (busy || !(await ask(unsavedChoices()))) return;
        closeDialogAndRestoreFocus();
        if (!statusUnknown) setError('');
    }

    /** Follows a link in the dialog only once its choices may be dropped. */
    function leave(event: { preventDefault: () => void }, href: string) {
        const unsaved = unsavedChoices();
        if (!busy && !unsaved) return;
        event.preventDefault();
        if (!busy)
            void ask(unsaved).then((confirmed) => {
                if (confirmed) router.push(href);
            });
    }

    /** What the draft was made from, as a save sends it. */
    const madeFrom = () => ({
        editions: draftEditions.map(({ id, kind }) => ({ id, kind })),
        entryIds: draftEntries.current.map(({ id }) => id),
    });

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (moving) return;
        // Known without asking the server, and before a question about removing
        // what only seems deselected.
        const known = changedSince(madeFrom(), {
            editions,
            entryIds: entries.map(({ id }) => id),
        });
        if (known) {
            setBusy(true);
            setError('');
            await inTurn(() => restartDraft(known));
            setBusy(false);
            return;
        }
        const value = {
            list: 'library',
            madeFrom: madeFrom(),
            album: albumDetails,
            removeReleaseIds: removedReleaseIds,
            selections: draft
                .filter((item) => {
                    // Shown only for its exact Releases: saves only those.
                    if (!item.selected)
                        return (
                            item.releaseIds.length > 0 ||
                            item.removeWishReleaseIds.length > 0
                        );
                    const hasSavedRelease = releases.some(
                        (release) =>
                            savedReleases.library.includes(release.id) &&
                            release.editionId === item.editionId,
                    );
                    return !(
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
                        releaseIds,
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
        const removal = draftRemovalConfirmation({
            editions,
            draft,
            removedReleaseIds,
            releases,
            releaseDates,
        });
        if (!(await ask(removal))) return;
        setBusy(true);
        setError('');
        await inTurn(async () => {
            try {
                const response = await fetch(
                    `/api/albums/${encodeURIComponent(album.id)}/selections`,
                    {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            ...parsed.data,
                            madeFrom: madeFrom(),
                            confirmedCopyIds: removal?.copyIds ?? [],
                        }),
                    },
                );
                const code = await outdatedCode(response);
                if (code) {
                    await restartDraft(code);
                    return;
                }
                const data = readSelections(
                    await readLibraryResponse(response, 'Editions'),
                );
                applySelections(data);
                closeDialogAndRestoreFocus();
                notifySaved('Library selections saved.', data.fulfilled);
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
                        applySelections(current);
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
                                            !current.libraryReleaseIds.includes(
                                                id,
                                            ),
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
                                        edition.libraryFormats?.includes(
                                            format,
                                        ),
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
        });
    }

    // Inside the Library dialog while that is open, so that it stays below.
    const confirmationDialog = (overDialog: boolean) => (
        <ConfirmationDialog
            {...question}
            confirmation={
                overDialog === dialogOpen ? question.confirmation : null
            }
            subject={album.title}
            cover={
                <AlbumArtwork
                    id={album.id}
                    title={album.title}
                    revision={releaseRevision}
                />
            }
        />
    );

    /** Null for an Album without Editions, whose card is the Unknown edition's. */
    const unknownId =
        editions.find(({ kind }) => kind === 'unknown')?.id ?? null;

    return (
        <ReleaseCollectionContext.Provider value={releaseCollection}>
            <section className='album-hero' aria-label='Album details'>
                <AlbumArtwork
                    id={album.id}
                    title={album.title}
                    transition
                    revision={releaseRevision}
                />
                <div className='album-hero-content'>
                    <h1>{album.title}</h1>
                    <p className='muted' data-slot='album-artist'>
                        <ArtistCredits
                            credits={album.credits}
                            fallback={album.artist}
                            year={album.year}
                            ownPath={ownPath}
                        />
                    </p>
                    <div className='album-hero-actions'>
                        {libraryAction(membership.hasLibrary)}
                        {albumHeart()}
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
                                disabled={
                                    loading || busy || savingWish || !!error
                                }
                                aria-haspopup='dialog'
                                aria-expanded={dialogOpen}
                                onClick={() =>
                                    open(undefined, albumActionsTrigger.current)
                                }
                            >
                                Manage Library
                            </Menu.Item>
                            {albumRefreshMenuActions({
                                hasMembership:
                                    membership.hasLibrary ||
                                    membership.hasWishlist,
                                refreshingAlbum: refreshingAlbumMetadata,
                                refreshingReleases,
                            }).map((action) => (
                                <RefreshMenuItem
                                    key={action.action}
                                    label={action.label}
                                    refreshing={action.disabled}
                                    disabled={loading || !!error}
                                    onClick={
                                        action.action === 'metadata'
                                            ? onRefreshAlbumMetadata
                                            : onRefreshReleases
                                    }
                                />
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
                {outdatedError && (
                    <p role='alert' className='m-0 mt-1 mb-4'>
                        {outdatedError}
                    </p>
                )}
                <p className='sr-only' role='status'>
                    {loading
                        ? 'Loading Editions...'
                        : !error
                          ? 'Editions loaded.'
                          : ''}
                </p>
                {loading && <EditionCardSkeletons />}
                <div className='edition-cards' hidden={loading}>
                    {makeDraft(editions).map((item) => {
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
                                // The Unknown edition keeps its card, and the
                                // focus in it, when it is stored.
                                key={
                                    item.editionId === unknownId
                                        ? 'unknown'
                                        : key
                                }
                                className='edition-editor edition-card'
                            >
                                <AlbumArtwork
                                    id={album.id}
                                    title={item.name}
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
                                    <MovedReleasesGroup
                                        moved={selected?.movedReleases ?? []}
                                        ownPath={ownPath}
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
                                    {libraryAction(
                                        (selected?.libraryCount ?? 0) > 0,
                                        item,
                                    )}
                                    {editionHeart(item.name, selected)}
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
                                                loading ||
                                                busy ||
                                                savingWish ||
                                                !!error
                                            }
                                            aria-haspopup='dialog'
                                            aria-label={`Edit ${item.name} Library selections and exact Releases`}
                                            onClick={() =>
                                                open(
                                                    item.editionId,
                                                    editionMenuTriggers.current.get(
                                                        key,
                                                    ),
                                                )
                                            }
                                        >
                                            Edit Library selections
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
            <div
                ref={statusArea}
                {...retryAreaProps(
                    'Edition selections status',
                    Boolean(error) || attempt > 0,
                )}
            >
                {!dialogOpen && error && (
                    <div role='alert'>
                        <p>{error}</p>
                        <Button
                            type='button'
                            variant='outline'
                            onClick={(event) => {
                                if (statusUnknown) {
                                    window.location.reload();
                                    return;
                                }
                                focusAfterRetry(
                                    event.currentTarget,
                                    statusArea.current,
                                );
                                setLoading(true);
                                setError('');
                                setAttempt((value) => value + 1);
                            }}
                        >
                            {statusUnknown ? 'Reload page' : 'Retry'}
                        </Button>
                    </div>
                )}
            </div>
            <Dialog.Root
                open={dialogOpen}
                onOpenChange={(openValue) => {
                    if (!openValue) void close();
                }}
            >
                <Dialog.Portal>
                    <Dialog.Backdrop className='format-dialog-backdrop' />
                    <Dialog.Popup
                        className='format-dialog'
                        finalFocus={dialogTrigger}
                        aria-busy={busy}
                    >
                        <Dialog.Title>Library Editions</Dialog.Title>
                        <Dialog.Description className='sr-only'>
                            Select Editions and save your choices.
                        </Dialog.Description>
                        <form
                            className='collection-form'
                            aria-busy={busy}
                            onSubmit={save}
                        >
                            <p className='sr-only'>
                                Digital means owned or downloaded music, not
                                streaming access alone.
                            </p>
                            {releaseCopyCounts.some(
                                (entry) => entry.count > 1,
                            ) && (
                                <p>
                                    Multiple Copies of an exact Release are
                                    saved. Open Choose exact Releases to see the
                                    counts; ordinary edits preserve them.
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
                                        <label className='edition-switch'>
                                            <span>{item.name}</span>
                                            <input
                                                type='checkbox'
                                                role='switch'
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
                                            />
                                        </label>
                                    </legend>
                                    <div className='sr-only'>
                                        <EditionFormatLine
                                            formats={
                                                editions.find(
                                                    (edition) =>
                                                        edition.id ===
                                                        item.editionId,
                                                )?.formats ?? []
                                            }
                                        />
                                    </div>
                                    {(editions.find(
                                        (edition) =>
                                            edition.id === item.editionId,
                                    )?.libraryCopyCount ?? 0) > 1 && (
                                        <p>
                                            Multiple unspecified-release Copies
                                            are saved for this Edition.
                                        </p>
                                    )}
                                    {(item.selected ||
                                        item.exactRelease !== null) && (
                                        <>
                                            {item.selected && (
                                                <>
                                                    {item.formats.length > 0 &&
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
                                                    <p className='sr-only'>
                                                        Unspecified Release:
                                                        choose at least one
                                                        owned format, or choose
                                                        exact Releases below.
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
                                                aria-busy={
                                                    releaseLoading || undefined
                                                }
                                                open={
                                                    item.exactRelease !==
                                                        null || undefined
                                                }
                                                onToggle={(event) => {
                                                    const open =
                                                        event.currentTarget
                                                            .open;
                                                    setOpenPickers(
                                                        (current) => ({
                                                            ...current,
                                                            [index]: open,
                                                        }),
                                                    );
                                                }}
                                            >
                                                <summary>
                                                    Choose exact Releases
                                                </summary>
                                                <p
                                                    className='sr-only'
                                                    role='status'
                                                >
                                                    {releaseLoading
                                                        ? 'Loading Releases...'
                                                        : ''}
                                                </p>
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
                                                                {releaseLoading && (
                                                                    <ReleasePickerSkeleton />
                                                                )}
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
                                                                                <div className='release-pick'>
                                                                                    {(openPickers[
                                                                                        index
                                                                                    ] ??
                                                                                    item.exactRelease !==
                                                                                        null) ? (
                                                                                        <ReleaseArtwork
                                                                                            retryVariant='filled'
                                                                                            releaseId={
                                                                                                release.id
                                                                                            }
                                                                                            title={
                                                                                                release.title
                                                                                            }
                                                                                            revision={
                                                                                                releaseRevision
                                                                                            }
                                                                                        />
                                                                                    ) : (
                                                                                        <div />
                                                                                    )}
                                                                                    <div className='release-pick-text'>
                                                                                        <h3
                                                                                            id={`release-pick-${index}-${release.id}-title`}
                                                                                        >
                                                                                            {
                                                                                                release.title
                                                                                            }
                                                                                        </h3>
                                                                                        <ReleaseDisambiguation
                                                                                            disambiguation={releaseBadge(
                                                                                                release,
                                                                                                {
                                                                                                    name: item.name,
                                                                                                },
                                                                                            )}
                                                                                        />
                                                                                        <p
                                                                                            className='release-pick-status'
                                                                                            id={`release-pick-${index}-${release.id}-note`}
                                                                                        >
                                                                                            {savedReleases.library.includes(
                                                                                                release.id,
                                                                                            ) && (
                                                                                                <span>
                                                                                                    Already
                                                                                                    saved
                                                                                                </span>
                                                                                            )}

                                                                                            {copyCount(
                                                                                                release.id,
                                                                                            ) >
                                                                                                1 && (
                                                                                                <span>
                                                                                                    {copyCount(
                                                                                                        release.id,
                                                                                                    )}{' '}
                                                                                                    Copies
                                                                                                    saved
                                                                                                </span>
                                                                                            )}
                                                                                        </p>
                                                                                        <ReleaseDetailsLine
                                                                                            release={
                                                                                                release
                                                                                            }
                                                                                            date={releaseDates.get(
                                                                                                release.id,
                                                                                            )}
                                                                                            id={`release-pick-${index}-${release.id}-details`}
                                                                                        />
                                                                                        <span
                                                                                            className='sr-only'
                                                                                            id={`release-pick-${index}-${release.id}-formats`}
                                                                                        >
                                                                                            {release
                                                                                                .formats
                                                                                                .length >
                                                                                            0
                                                                                                ? `${release.formats.length > 1 ? 'Formats' : 'Format'}: ${release.formats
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
                                                                                                      )}`
                                                                                                : 'Unknown format'}
                                                                                        </span>
                                                                                    </div>
                                                                                    <input
                                                                                        aria-labelledby={`release-pick-${index}-${release.id}-title release-pick-${index}-${release.id}-formats release-pick-${index}-${release.id}-note release-pick-${index}-${release.id}-details`}
                                                                                        type='checkbox'
                                                                                        id={`release-pick-${index}-${release.id}-choice`}
                                                                                        disabled={
                                                                                            choiceBlocked(
                                                                                                release.id,
                                                                                            ) !==
                                                                                                null &&
                                                                                            !item.releaseIds.includes(
                                                                                                release.id,
                                                                                            )
                                                                                        }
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
                                                                                            (savedReleases.library.includes(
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
                                                                                                savedReleases.library.includes(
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
                                                                                    />
                                                                                    <ReleaseDetailChips
                                                                                        release={
                                                                                            release
                                                                                        }
                                                                                        hideUnknown
                                                                                    />
                                                                                    <div className='release-pick-elsewhere'>
                                                                                        <ReleaseElsewhereStrip
                                                                                            release={
                                                                                                release
                                                                                            }
                                                                                            buttonVariant='filled'
                                                                                            focusAfterMove={() => {
                                                                                                const choice =
                                                                                                    document.getElementById(
                                                                                                        `release-pick-${index}-${release.id}-choice`,
                                                                                                    );
                                                                                                return choice?.matches(
                                                                                                    ':disabled',
                                                                                                )
                                                                                                    ? choice
                                                                                                          .closest(
                                                                                                              'details',
                                                                                                          )
                                                                                                          ?.querySelector(
                                                                                                              'summary',
                                                                                                          )
                                                                                                    : choice;
                                                                                            }}
                                                                                            onNavigate={
                                                                                                leave
                                                                                            }
                                                                                        />
                                                                                    </div>
                                                                                </div>
                                                                                {savedReleases.wishlist.includes(
                                                                                    release.id,
                                                                                ) &&
                                                                                    !removedReleaseIds.includes(
                                                                                        release.id,
                                                                                    ) &&
                                                                                    savedReleases.library.includes(
                                                                                        release.id,
                                                                                    ) && (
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
                                <Button
                                    type='button'
                                    variant='filled'
                                    onClick={() => window.location.reload()}
                                >
                                    Reload page
                                </Button>
                            )}
                            {busy && (
                                <p className='sr-only' role='status'>
                                    Saving selections...
                                </p>
                            )}
                            <div className='dialog-actions'>
                                <Button
                                    type='submit'
                                    pending={busy}
                                    disabled={statusUnknown || moving !== null}
                                    // Keeps the focus after a save that could
                                    // not be confirmed.
                                    focusableWhenDisabled
                                >
                                    Save selections
                                </Button>
                                <Button
                                    type='button'
                                    variant='filled'
                                    disabled={busy}
                                    onClick={() => void close()}
                                >
                                    Close
                                </Button>
                            </div>
                        </form>
                        {confirmationDialog(true)}
                    </Dialog.Popup>
                </Dialog.Portal>
            </Dialog.Root>
            {confirmationDialog(false)}
            {children}
        </ReleaseCollectionContext.Provider>
    );
}
