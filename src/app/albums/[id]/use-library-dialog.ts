import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { Album } from '@/catalog/musicbrainz-albums';
import { outdatedCode } from '@/app/library-response';
import { notifyError, useToasts } from '@/app/toasts';
import {
    discardConfirmation,
    draftRemovalConfirmation,
    type Confirmation,
} from '@/library/collection-confirmations';
import { changedSince, editionSelectionsChangeSchema } from '@/library/schemas';
import type { OutdatedCode } from '@/library/store';
import { changeIsSaved, draftChange, makeDraft } from './library-draft';
import {
    albumDetails,
    loadSelections,
    readSelections,
    sendSelections,
    type Fulfilled,
} from './selection-requests';
import { useExactReleases } from './use-exact-releases';
import type { LibraryDraft } from './use-library-draft';
import { outdatedMessage, type OutdatedNotice } from './use-outdated-notice';
import type { SavedSelections } from './use-saved-selections';

export type LibraryDialogState = ReturnType<typeof useLibraryDialog>;

/**
 * Opens the Library dialog with a new draft, saves the draft, and closes the
 * dialog, after a question when that drops or removes something.
 * `LibraryDialog` shows it.
 */
export function useLibraryDialog({
    album,
    selections,
    draft,
    outdated,
    releaseRevision,
    removing,
    ask,
    notifySaved,
    focusHeading,
}: {
    album: Album;
    selections: SavedSelections;
    draft: LibraryDraft;
    outdated: OutdatedNotice;
    releaseRevision: number;
    /** Whether Copies are being removed outside the dialog. */
    removing: boolean;
    ask: (confirmation: Confirmation | null) => Promise<boolean>;
    notifySaved: (message: string, fulfilled: Fulfilled | null) => void;
    /** Focuses the heading of the Editions. */
    focusHeading: () => void;
}) {
    const notify = useToasts();
    const router = useRouter();
    const { saved, setError, statusUnknown, setStatusUnknown, inTurn } =
        selections;
    const [isOpen, setIsOpen] = useState(false);
    // The Edition the dialog is open for (`null`: the Unknown edition of an
    // Album without Editions), or undefined for all of them.
    const [scope, setScope] = useState<string | null | undefined>(undefined);
    const [saving, setSaving] = useState(false);
    const busy = saving || removing;
    const exactReleases = useExactReleases({
        albumId: album.id,
        dialogOpen: isOpen,
        releaseRevision,
    });
    // The exact Release choice to focus once the dialog has loaded it.
    const exactReleaseChoice = useRef<HTMLInputElement | null>(null);
    const focusExactRelease = useRef(false);
    const trigger = useRef<HTMLElement | null>(null);

    // Focuses the Release the dialog was opened for once its choice shows.
    useEffect(() => {
        if (!focusExactRelease.current || !exactReleaseChoice.current) return;
        focusExactRelease.current = false;
        exactReleaseChoice.current.focus();
    });

    /** Opens the Library dialog, for one Edition or for all of them. */
    function open(
        edition?: string | null,
        openedBy?: HTMLElement | null,
        exactRelease?: string,
    ) {
        trigger.current =
            openedBy ??
            (document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null);
        setScope(edition);
        focusExactRelease.current = exactRelease !== undefined;
        const rows = makeDraft(saved.editions).map((row) =>
            exactRelease !== undefined && row.editionId === edition
                ? { ...row, exactRelease }
                : row,
        );
        draft.start(rows, saved);
        setError('');
        outdated.clear();
        setIsOpen(true);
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
            exactReleases.restart();
        }
        const message = outdatedMessage(code, current !== null);
        setError(message);
        notify(message, 'error');
    }

    function closeDialogAndRestoreFocus() {
        const opener = trigger.current;
        setIsOpen(false);
        if (opener)
            requestAnimationFrame(() => {
                // Removing the last entry can remove the trigger's card, and a
                // new width can hide a Release row's button.
                if (opener.checkVisibility()) opener.focus();
                else focusHeading();
            });
    }

    /** The question before the unsaved choices are dropped, null without any. */
    const unsavedChoices = () =>
        isOpen
            ? discardConfirmation({
                  initial: draft.initial,
                  draft: draft.rows,
                  removedReleaseIds: draft.removedReleaseIds,
                  releases: exactReleases.releases,
                  releaseDates: exactReleases.dates,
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

    async function save() {
        // Known without asking the server, and before a question about removing
        // what only seems deselected.
        const known = changedSince(draft.madeFrom(), {
            editions: saved.editions,
            entryIds: saved.entries.map(({ id }) => id),
        });
        if (known) {
            setSaving(true);
            setError('');
            await inTurn(() => restartDraft(known));
            setSaving(false);
            return;
        }
        const value = {
            list: 'library',
            madeFrom: draft.madeFrom(),
            album: albumDetails(album),
            ...draftChange({
                draft: draft.rows,
                removedReleaseIds: draft.removedReleaseIds,
                releases: exactReleases.releases,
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
            editions: saved.editions,
            draft: draft.rows,
            removedReleaseIds: draft.removedReleaseIds,
            releases: exactReleases.releases,
            releaseDates: exactReleases.dates,
        });
        if (!(await ask(removal))) return;
        setSaving(true);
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
                setSaving(false);
            }
        });
    }

    return {
        isOpen,
        /** Whether a save, or a removal outside the dialog, is running. */
        busy,
        /** The draft's rows that the dialog is open for, with their index in it. */
        rows: draft.rows
            .map((item, index) => ({ item, index }))
            .filter(
                ({ item }) => scope === undefined || item.editionId === scope,
            ),
        exactReleases,
        /** What opened the dialog, which gets the focus back. */
        trigger,
        /** Takes the choice of the Release that the dialog was opened for. */
        exactReleaseChoice,
        open,
        close,
        leave,
        save,
    };
}
