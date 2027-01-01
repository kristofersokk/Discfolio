import { Dialog } from '@base-ui/react/dialog';
import type { ReactNode } from 'react';
import { Button } from '@/components/atoms/button';
import { EditionChoices } from './edition-choices';
import { ExactReleasePicker } from './exact-release-picker';
import { useReleaseCollection } from './release-collection-context';
import type { LibraryDialogState } from './use-library-dialog';
import type { LibraryDraft } from './use-library-draft';
import type { SavedSelections } from './use-saved-selections';

/**
 * The dialog that chooses what of the Album is in the Library: its Editions,
 * with their formats and exact Releases. `useLibraryDialog` has its state.
 */
export function LibraryDialog({
    dialog,
    draft,
    selections,
    releaseRevision,
    children,
}: {
    dialog: LibraryDialogState;
    draft: LibraryDraft;
    selections: SavedSelections;
    releaseRevision: number;
    /** What opens over the dialog, such as a question. */
    children: ReactNode;
}) {
    const { saved, error, statusUnknown } = selections;
    const { busy } = dialog;
    const { moving } = useReleaseCollection();
    return (
        <Dialog.Root
            open={dialog.isOpen}
            onOpenChange={(openValue) => {
                if (!openValue) void dialog.close();
            }}
        >
            <Dialog.Portal>
                <Dialog.Backdrop className='format-dialog-backdrop' />
                <Dialog.Popup
                    className='format-dialog'
                    finalFocus={dialog.trigger}
                    aria-busy={busy}
                >
                    <Dialog.Title>Library Editions</Dialog.Title>
                    <Dialog.Description className='sr-only'>
                        Select Editions and save your choices.
                    </Dialog.Description>
                    <form
                        className='collection-form'
                        aria-busy={busy}
                        onSubmit={(event) => {
                            event.preventDefault();
                            if (!moving) void dialog.save();
                        }}
                    >
                        <p className='sr-only'>
                            Digital means owned or downloaded music, not
                            streaming access alone.
                        </p>
                        {saved.libraryReleaseCopyCounts.some(
                            (entry) => entry.count > 1,
                        ) && (
                            <p>
                                Multiple Copies of an exact Release are saved.
                                Open Choose exact Releases to see the counts;
                                ordinary edits preserve them.
                            </p>
                        )}
                        {dialog.rows.map(({ item, index }) => (
                            <EditionChoices
                                key={item.editionId ?? 'unknown'}
                                item={item}
                                index={index}
                                edition={saved.editions.find(
                                    (edition) => edition.id === item.editionId,
                                )}
                                draft={draft}
                                disabled={busy || statusUnknown}
                                describedBy={
                                    error
                                        ? 'edition-selection-error'
                                        : undefined
                                }
                            >
                                <ExactReleasePicker
                                    item={item}
                                    index={index}
                                    draft={draft}
                                    saved={saved}
                                    dialog={dialog}
                                    releaseRevision={releaseRevision}
                                />
                            </EditionChoices>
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
                                onClick={() => void dialog.close()}
                            >
                                Close
                            </Button>
                        </div>
                    </form>
                    {children}
                </Dialog.Popup>
            </Dialog.Portal>
        </Dialog.Root>
    );
}
