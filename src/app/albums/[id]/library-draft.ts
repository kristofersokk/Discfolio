import type { z } from 'zod';
import type { FormatFilter } from '@/components/molecules/format-selector';
import {
    unknownEditionName,
    type CatalogRelease,
    type EditionSelection,
    type editionSelectionsChangeSchema,
    type OwnedFormat,
} from '@/library/schemas';
import type { Selections } from './selection-requests';

/** The choices for one Edition in the Library dialog. */
export type DraftRow = {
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
export function rowAfterMove(row: DraftRow, releaseId: string): DraftRow {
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

/** The choices as they are saved, one row for each Edition. */
export function makeDraft(editions: EditionSelection[]): DraftRow[] {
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

/** The values with the given one added at the end, or without it. */
export const toggled = <T>(values: readonly T[], value: T, on: boolean) =>
    on ? [...values, value] : values.filter((other) => other !== value);

/** What saving the draft changes, as the server takes it. */
export function draftChange({
    draft,
    removedReleaseIds,
    releases,
    libraryReleaseIds,
}: {
    draft: readonly DraftRow[];
    removedReleaseIds: string[];
    releases: readonly CatalogRelease[];
    /** The exact Releases that are saved in the Library. */
    libraryReleaseIds: readonly string[];
}) {
    return {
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
                        libraryReleaseIds.includes(release.id) &&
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
                        ((releaseIds.length || removeWishReleaseIds.length) &&
                            !includeUnspecified &&
                            formats.length === 0)
                            ? null
                            : formats,
                    removeWish: selected && removeWish && formats.length > 0,
                    releaseIds,
                    removeWishReleaseIds,
                }),
            ),
    };
}

/**
 * Whether the selections are saved as the change asked, for a change whose
 * answer was lost.
 */
export function changeIsSaved(
    change: Pick<
        z.output<typeof editionSelectionsChangeSchema>,
        'removeReleaseIds' | 'selections'
    >,
    current: Selections,
): boolean {
    const actual = current.editions.filter(
        (edition) => edition.libraryFormats !== null,
    );
    return (
        actual.length === change.selections.length &&
        change.removeReleaseIds.every(
            (id) => !current.libraryReleaseIds.includes(id),
        ) &&
        change.selections.every((selection) => {
            if (
                selection.removeWishReleaseIds.some((id) =>
                    current.wishlistReleaseIds.includes(id),
                ) ||
                selection.releaseIds.some(
                    (id) => !current.libraryReleaseIds.includes(id),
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
                edition?.libraryFormats?.length === selection.formats.length &&
                selection.formats.every((format) =>
                    edition.libraryFormats?.includes(format),
                ) &&
                (!selection.removeWish || edition.wishlistFormats === null)
            );
        })
    );
}
