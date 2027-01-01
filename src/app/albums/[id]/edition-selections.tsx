'use client';

import { Dialog } from '@base-ui/react/dialog';
import { Menu } from '@base-ui/react/menu';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { CollectionAction } from '@/components/molecules/collection-action';
import type { Album } from '@/catalog/musicbrainz';
import {
    editionSelectionsChangeSchema,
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
import type { OutdatedCode } from '@/library/store';
import { outdatedCode, readLibraryResponse } from '@/app/library-response';
import { AlbumArtwork } from '@/app/album-artwork';
import { readableMessage } from '@/app/readable-error';
import { focusAfterRetry, retryAreaProps } from '@/app/retry-focus';
import {
    FormatSelector,
    FormatSelectorPanel,
    formatFilterOptions,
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
    changeIsSaved,
    draftChange,
    makeDraft,
    toggled,
    type DraftRow,
} from './library-draft';
import {
    albumDetails,
    loadSelections,
    readFulfilledWishRemoval,
    readSelections,
    sendSelections,
    sendWish,
    type Fulfilled,
    type Selections,
} from './selection-requests';
import { useLibraryDraft } from './use-library-draft';
import { outdatedMessage, useOutdatedNotice } from './use-outdated-notice';
import { useSavedSelections } from './use-saved-selections';
import {
    albumRefreshMenuActions,
    editionReleases,
    musicBrainzUrl,
} from '@/app/catalog-actions';

const releaseFormats = formatFilterOptions(true);
const wishNames = new Intl.ListFormat('en-GB');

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
    const selections = useSavedSelections(album.id, editionRevision);
    const {
        saved,
        loading,
        error,
        setError,
        statusUnknown,
        setStatusUnknown,
        inTurn,
    } = selections;
    const { editions } = saved;
    const outdated = useOutdatedNotice({
        showCurrent: selections.showCurrent,
        onEditionsOutdated,
    });
    const draft = useLibraryDraft();
    const [showAlbumMetadata, setShowAlbumMetadata] = useState(false);
    const [showEditionMetadata, setShowEditionMetadata] = useState(false);
    const [editionMetadata, setEditionMetadata] = useState<{
        key: string;
        values: MetadataValues;
    }>({ key: '', values: {} });
    const [dialogOpen, setDialogOpen] = useState(false);
    const [scope, setScope] = useState<string | null | undefined>(undefined);
    const [busy, setBusy] = useState(false);
    // The Edition whose removal from the Library is running (`null`: the Album).
    const [removing, setRemoving] = useState<{
        editionId: string | null;
    } | null>(null);
    const [releases, setReleases] = useState<CatalogRelease[]>([]);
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
    const scopedDraft = draft.rows
        .map((item, index) => ({ item, index }))
        .filter(({ item }) => scope === undefined || item.editionId === scope);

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
        draft.start(rows, saved);
        setError('');
        outdated.clear();
        setDialogOpen(true);
    }

    /**
     * Replaces an outdated draft with the current Editions and their saved
     * selections, and asks to choose again. The unsaved choices are dropped:
     * which Edition they are meant for now would be a guess. All Editions are
     * shown, as the one the dialog was opened for may be gone.
     */
    async function restartDraft(code: OutdatedCode) {
        const current = await selections.showCurrent();
        if (current) {
            draft.start(makeDraft(current.editions), current);
            setScope(undefined);
            setOpenPickers({});
            setReleaseAttempt((value) => value + 1);
        }
        const message = outdatedMessage(code, current !== null);
        setError(message);
        notify(message, 'error');
    }

    /** Shows the answer to a change of the entries that `own` tells. */
    function showOwn(
        data: Selections,
        own: (entry: CollectionEntry) => boolean,
    ) {
        selections.show(data);
        draft.takeOver(data.entries, own);
    }

    /** Why the Release cannot be chosen in the dialog, or null: another Album holds it. */
    const choiceBlocked = (releaseId: string) =>
        releaseCollectionState(saved, releaseId).blocked.library;

    /** The date each Release shows: its year, or month and year when Releases of its Edition share the year. */
    const releaseDates = new Map<string, string>();
    for (const edition of new Set(releases.map((r) => r.editionId)))
        for (const [id, label] of releaseDateLabels(
            releases.filter((release) => release.editionId === edition),
        ))
            releaseDates.set(id, label);
    const copyCount = (releaseId: string) =>
        saved.libraryReleaseCopyCounts.find(
            (entry) => entry.releaseId === releaseId,
        )?.count ?? 0;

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
                const data = await readSelections(await send());
                showOwn(data, (entry) => entry.releaseId === releaseId);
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
        const fitDraft = draft.awaitMove(release);
        setMoving(release.id);
        setMoveErrors(({ [release.id]: _previous, ...rest }) => rest);
        const own = (entry: CollectionEntry) => entry.releaseId === release.id;
        await inTurn(async () => {
            try {
                try {
                    showOwn(
                        await readSelections(
                            await sendSelections(album.id, 'POST', {
                                releaseId: release.id,
                            }),
                        ),
                        own,
                    );
                } catch (caught) {
                    // The answer to a finished move may be lost, and the entry may
                    // be gone, so what is saved now is shown.
                    const current = await loadSelections(album.id).catch(
                        () => null,
                    );
                    if (!current) throw caught;
                    showOwn(current, own);
                    const state = releaseCollectionState(current, release.id);
                    if (state.elsewhere || !(state.library || state.wishlist))
                        throw caught;
                }
                fitDraft();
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
        state: (releaseId) => releaseCollectionState(saved, releaseId),
        pending: rowPending,
        errors: rowErrors,
        add(list, release) {
            if (release.editionId === null) return;
            void saveRowChange(
                list,
                release.id,
                () =>
                    list === 'library'
                        ? sendSelections(album.id, 'PATCH', {
                              list,
                              action: 'add',
                              releaseId: release.id,
                              album: albumDetails(album),
                          })
                        : sendWish(album.id, 'PUT', {
                              target: releaseTarget(release),
                              album: albumDetails(album),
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
                () =>
                    sendWish(album.id, 'DELETE', {
                        target: releaseTarget(release),
                    }),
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
        outdated.clear();
        return inTurn(async () => {
            try {
                const response = await (formats
                    ? sendWish(album.id, 'PUT', {
                          target,
                          formats,
                          album: albumDetails(album),
                      })
                    : sendWish(album.id, 'DELETE', { target }));
                const code = await outdatedCode(response);
                if (code) {
                    const { current, message } =
                        await outdated.showWhatChanged(code);
                    // Without them, the popover stays to try again.
                    return current ? null : message;
                }
                selections.show(await readSelections(response));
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
        outdated.clear();
        return inTurn(async () => {
            try {
                const data = await readFulfilledWishRemoval(
                    await sendWish(album.id, 'DELETE', {
                        fulfilled: {
                            copyIds,
                            wishIds: wishes.map(({ id }) => id),
                        },
                    }),
                );
                showOwn(data, ({ id }) =>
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

    async function remove(edition?: DraftRow) {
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
        outdated.clear();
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
                const response = await sendSelections(album.id, 'DELETE', {
                    list: 'library',
                    editionId: edition?.editionId ?? undefined,
                    confirmedCopyIds: removal.copyIds,
                });
                const code = await outdatedCode(response);
                if (code) {
                    const { current, message } =
                        await outdated.showWhatChanged(code);
                    if (current) focusIfGone(current.editions);
                    else setError(message);
                    return;
                }
                const data = await readSelections(response);
                selections.show(data);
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
                    saved.albumWishFormats
                        ? 'On Wishlist: change or remove Album wish'
                        : 'Add Album to Wishlist'
                }
                target={target}
                formats={saved.albumWishFormats}
                below={wishesBelowAlbum(saved)}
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
    function libraryAction(active: boolean, edition?: DraftRow) {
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
                  initial: draft.initial,
                  draft: draft.rows,
                  removedReleaseIds: draft.removedReleaseIds,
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

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (moving) return;
        // Known without asking the server, and before a question about removing
        // what only seems deselected.
        const known = changedSince(draft.madeFrom(), {
            editions,
            entryIds: saved.entries.map(({ id }) => id),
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
            madeFrom: draft.madeFrom(),
            album: albumDetails(album),
            ...draftChange({
                draft: draft.rows,
                removedReleaseIds: draft.removedReleaseIds,
                releases,
                libraryReleaseIds: saved.libraryReleaseIds,
            }),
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
            draft: draft.rows,
            removedReleaseIds: draft.removedReleaseIds,
            releases,
            releaseDates,
        });
        if (!(await ask(removal))) return;
        setBusy(true);
        setError('');
        await inTurn(async () => {
            try {
                const response = await sendSelections(album.id, 'PUT', {
                    ...parsed.data,
                    madeFrom: draft.madeFrom(),
                    confirmedCopyIds: removal?.copyIds ?? [],
                });
                const code = await outdatedCode(response);
                if (code) {
                    await restartDraft(code);
                    return;
                }
                const data = await readSelections(response);
                selections.show(data);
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
                        const current = await loadSelections(album.id);
                        selections.show(current);
                        if (changeIsSaved(parsed.data, current)) {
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
                        {libraryAction(saved.hasLibrary)}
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
                                    saved.hasLibrary || saved.hasWishlist,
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
                {outdated.message && (
                    <p role='alert' className='m-0 mt-1 mb-4'>
                        {outdated.message}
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
                    {saved.hasLibrary
                        ? 'In your Library'
                        : 'Not in your Library'}
                </p>
                <p>
                    {saved.hasWishlist
                        ? 'In your Wishlist'
                        : 'Not in your Wishlist'}
                </p>
            </div>
            <div
                ref={statusArea}
                {...retryAreaProps(
                    'Edition selections status',
                    Boolean(error) || selections.retried,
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
                                selections.retry();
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
                            {saved.libraryReleaseCopyCounts.some(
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
                                                    draft.changeRow(
                                                        index,
                                                        () => ({
                                                            selected:
                                                                event.target
                                                                    .checked,
                                                        }),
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
                                                                        draft.changeRow(
                                                                            index,
                                                                            () => ({
                                                                                removeWish:
                                                                                    event
                                                                                        .target
                                                                                        .checked,
                                                                            }),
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
                                                                            draft.changeRow(
                                                                                index,
                                                                                (
                                                                                    row,
                                                                                ) => ({
                                                                                    formats:
                                                                                        toggled(
                                                                                            row.formats,
                                                                                            format,
                                                                                            event
                                                                                                .target
                                                                                                .checked,
                                                                                        ),
                                                                                }),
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
                                                        draft.changeRow(
                                                            index,
                                                            () => ({
                                                                releaseFilter,
                                                            }),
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
                                                                                            {saved.libraryReleaseIds.includes(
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
                                                                                            (saved.libraryReleaseIds.includes(
                                                                                                release.id,
                                                                                            ) &&
                                                                                                !draft.removedReleaseIds.includes(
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
                                                                                                saved.libraryReleaseIds.includes(
                                                                                                    release.id,
                                                                                                )
                                                                                            ) {
                                                                                                draft.keepRelease(
                                                                                                    release.id,
                                                                                                    checked,
                                                                                                );
                                                                                                return;
                                                                                            }
                                                                                            draft.changeRow(
                                                                                                index,
                                                                                                (
                                                                                                    row,
                                                                                                ) => ({
                                                                                                    releaseIds:
                                                                                                        toggled(
                                                                                                            row.releaseIds,
                                                                                                            release.id,
                                                                                                            checked,
                                                                                                        ),
                                                                                                    removeWishReleaseIds:
                                                                                                        checked
                                                                                                            ? row.removeWishReleaseIds
                                                                                                            : toggled(
                                                                                                                  row.removeWishReleaseIds,
                                                                                                                  release.id,
                                                                                                                  false,
                                                                                                              ),
                                                                                                }),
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
                                                                                {saved.wishlistReleaseIds.includes(
                                                                                    release.id,
                                                                                ) &&
                                                                                    !draft.removedReleaseIds.includes(
                                                                                        release.id,
                                                                                    ) &&
                                                                                    saved.libraryReleaseIds.includes(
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
                                                                                                    draft.changeRow(
                                                                                                        index,
                                                                                                        (
                                                                                                            row,
                                                                                                        ) => ({
                                                                                                            removeWishReleaseIds:
                                                                                                                toggled(
                                                                                                                    row.removeWishReleaseIds,
                                                                                                                    release.id,
                                                                                                                    checked,
                                                                                                                ),
                                                                                                        }),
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
                                                                draft.changeRow(
                                                                    index,
                                                                    () => ({
                                                                        includeUnspecified:
                                                                            event
                                                                                .target
                                                                                .checked,
                                                                    }),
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
