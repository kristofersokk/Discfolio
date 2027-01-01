import { useState } from 'react';
import { outdatedCode } from '@/app/library-response';
import { notifyError, useToasts } from '@/app/toasts';
import {
    scopedRemovalConfirmation,
    type Confirmation,
} from '@/library/collection-confirmations';
import type { EditionSelection } from '@/library/schemas';
import type { DraftRow } from './library-draft';
import { readSelections, sendSelections } from './selection-requests';
import type { OutdatedNotice } from './use-outdated-notice';
import type { SavedSelections } from './use-saved-selections';

/** Removes the Copies of the Album, or of one Edition, after a question. */
export function useLibraryRemoval({
    albumId,
    selections,
    outdated,
    ask,
    focusHeading,
}: {
    albumId: string;
    selections: SavedSelections;
    outdated: OutdatedNotice;
    ask: (confirmation: Confirmation | null) => Promise<boolean>;
    /** Focuses the heading of the Editions. */
    focusHeading: () => void;
}) {
    const notify = useToasts();
    const { saved, setError, inTurn } = selections;
    // The Edition whose removal from the Library is running (`null`: the Album).
    const [removing, setRemoving] = useState<{
        editionId: string | null;
    } | null>(null);

    async function remove(edition?: Pick<DraftRow, 'editionId' | 'name'>) {
        const target = edition === undefined ? 'this Album' : edition.name;
        const removal = scopedRemovalConfirmation(
            edition === undefined
                ? saved.editions
                : saved.editions.filter(({ id }) => id === edition.editionId),
        );
        if (!(await ask(removal))) return;
        setRemoving({ editionId: edition?.editionId ?? null });
        setError('');
        outdated.clear();
        // The card of an Edition that nothing uses any more is gone.
        const focusIfGone = (shown: readonly EditionSelection[]) => {
            if (
                edition?.editionId &&
                !shown.some(({ id }) => id === edition.editionId)
            )
                focusHeading();
        };
        await inTurn(async () => {
            try {
                const response = await sendSelections(albumId, 'DELETE', {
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
                setRemoving(null);
            }
        });
    }

    return { removing, remove };
}
