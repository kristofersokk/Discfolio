import { useRef, useState } from 'react';
import type { CollectionEntry, EditionSelection } from '@/library/schemas';
import { rowAfterMove, toggled, type DraftRow } from './library-draft';
import type { RowRelease } from './release-collection-context';
import type { Selections } from './selection-requests';

export type LibraryDraft = ReturnType<typeof useLibraryDraft>;

/**
 * The unsaved choices of the Library dialog, and the selections they were made
 * from, which tell whether the draft is outdated.
 */
export function useLibraryDraft() {
    const [rows, setRows] = useState<DraftRow[]>([]);
    const [initial, setInitial] = useState<DraftRow[]>([]);
    const [removedReleaseIds, setRemovedReleaseIds] = useState<string[]>([]);
    // The Editions the draft was made from; the saved ones can change under it.
    const [editions, setEditions] = useState<EditionSelection[]>([]);
    // The Copies and wishes the draft was made from, which include what this
    // page itself changed since.
    const entries = useRef<CollectionEntry[]>([]);
    // Counts the drafts, so that a late answer can tell whether its own is open.
    const number = useRef(0);

    return {
        /** The choices, one row for each Edition. */
        rows,
        /** The choices as the draft started. */
        initial,
        /** The saved Releases that are deselected. */
        removedReleaseIds,
        start(
            first: DraftRow[],
            madeFrom: Pick<Selections, 'editions' | 'entries'>,
        ) {
            number.current += 1;
            setRows(first);
            setInitial(first);
            setEditions(madeFrom.editions);
            entries.current = madeFrom.entries;
            setRemovedReleaseIds([]);
        },
        /** What the draft was made from, as a save sends it. */
        madeFrom: () => ({
            editions: editions.map(({ id, kind }) => ({ id, kind })),
            entryIds: entries.current.map(({ id }) => id),
        }),
        changeRow(index: number, change: (row: DraftRow) => Partial<DraftRow>) {
            setRows((current) =>
                current.map((row, i) =>
                    i === index ? { ...row, ...change(row) } : row,
                ),
            );
        },
        /** Keeps a Release that is saved in the Library, or deselects it. */
        keepRelease(releaseId: string, keep: boolean) {
            setRemovedReleaseIds((current) =>
                toggled(current, releaseId, !keep),
            );
            if (!keep)
                setRows((current) =>
                    current.map((row) => ({
                        ...row,
                        removeWishReleaseIds: toggled(
                            row.removeWishReleaseIds,
                            releaseId,
                            false,
                        ),
                    })),
                );
        },
        /**
         * Takes over the entries that a change of this page was about, which
         * `own` tells. The draft stays outdated by any others.
         */
        takeOver(
            current: CollectionEntry[],
            own: (entry: CollectionEntry) => boolean,
        ) {
            entries.current = [
                ...entries.current.filter((entry) => !own(entry)),
                ...current.filter(own),
            ];
        },
        /**
         * For a Release that is being moved to this Album: gives the function
         * that fits the draft to the finished move. It leaves a draft that was
         * started since alone.
         */
        awaitMove(release: RowRelease) {
            const movedIn = number.current;
            return () => {
                if (number.current !== movedIn) return;
                setRemovedReleaseIds((ids) => toggled(ids, release.id, false));
                setRows((current) =>
                    current.map((row) =>
                        row.editionId === release.editionId
                            ? rowAfterMove(row, release.id)
                            : row,
                    ),
                );
            };
        },
    };
}
