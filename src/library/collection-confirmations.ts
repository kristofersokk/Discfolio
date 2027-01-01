import { releaseDetailChips } from '@/library/release-presentation';
import { compareReleases } from '@/library/release-order';
import { countryName } from '@/library/release-region';
import {
    formatLabels,
    ownedFormats,
    type CatalogRelease,
    type EditionSelection,
    type OwnedFormat,
} from '@/library/schemas';

/** What a confirmation dialog asks: what would go, and the two answers. */
export type Confirmation = {
    title: string;
    /** What is removed or discarded, one line each. */
    rows: string[];
    note: string;
    cancel: string;
    confirm: string;
};

/** Asks to remove Copies, and says which, so that no others are removed. */
export type RemovalConfirmation = Confirmation & { copyIds: string[] };

/** The choices for one Edition in the Library dialog. */
export type DraftChoices = {
    editionId: string | null;
    name: string;
    selected: boolean;
    formats: OwnedFormat[];
    removeWish: boolean;
    removeWishReleaseIds: string[];
    releaseIds: string[];
    includeUnspecified: boolean;
};

type ReleaseTexts = {
    releases: readonly CatalogRelease[];
    /** The date each Release shows (see `releaseDateLabels`). */
    releaseDates: ReadonlyMap<string, string>;
};

/** A number of Copies, such as "1 Copy" or "3 Copies". */
const copyCount = (count: number) =>
    `${count} ${count === 1 ? 'Copy' : 'Copies'}`;

const formatNames = (formats: readonly OwnedFormat[]) =>
    ownedFormats
        .filter((format) => formats.includes(format))
        .map((format) => formatLabels[format])
        .join(', ');

/** An Edition and its Copies, such as "Deluxe edition · 1 Copy: Vinyl/LP". */
function copiesRow(name: string, copies: EditionSelection['copies']): string {
    const formats = formatNames(copies.flatMap((copy) => copy.formats));
    return `${name} · ${copyCount(copies.length)}${formats && `: ${formats}`}`;
}

/** A Release's date, country and Format, such as "1985 · Germany · CD". */
function releaseText(
    release: CatalogRelease,
    releaseDates: ReleaseTexts['releaseDates'],
): string {
    const format = releaseDetailChips(release).find(
        ({ kind, known }) => kind === 'format' && known,
    );
    return (
        [
            releaseDates.get(release.id) ?? release.date,
            countryName(release.country),
            format?.label,
        ]
            .filter(Boolean)
            .join(' · ') || release.title
    );
}

function removal(
    copies: EditionSelection['copies'],
    rows: string[],
): RemovalConfirmation {
    return {
        title: 'Remove from Library',
        rows,
        note: 'Kept: the Album’s details and your Edition corrections.',
        cancel: 'Cancel',
        confirm: `Remove ${copyCount(copies.length)}`,
        copyIds: copies.map(({ id }) => id),
    };
}

/** Asks to remove all Copies of the given Editions. */
export function scopedRemovalConfirmation(
    editions: readonly EditionSelection[],
): RemovalConfirmation {
    const affected = editions.filter(({ copies }) => copies.length > 0);
    return removal(
        affected.flatMap(({ copies }) => copies),
        affected.map(({ name, copies }) => copiesRow(name, copies)),
    );
}

/**
 * Asks to remove what saving the Library dialog removes, or null when it
 * removes nothing: the Copies of whole Editions that are no longer chosen, and
 * those of the deselected Releases.
 */
export function draftRemovalConfirmation({
    editions,
    draft,
    removedReleaseIds,
    releases,
    releaseDates,
}: ReleaseTexts & {
    /** The Editions as they are saved. */
    editions: readonly EditionSelection[];
    draft: readonly DraftChoices[];
    removedReleaseIds: readonly string[];
}): RemovalConfirmation | null {
    const removedCopies: EditionSelection['copies'] = [];
    const editionRows = editions.flatMap((edition) => {
        const choices = draft.find((row) => row.editionId === edition.id);
        const formats = choices?.selected ? choices.formats : null;
        const removed = edition.copies.filter(
            (copy) =>
                copy.releaseId === null &&
                !copy.formats.some((format) => formats?.includes(format)),
        );
        removedCopies.push(...removed);
        return removed.length ? [copiesRow(edition.name, removed)] : [];
    });
    const removedReleases = editions.flatMap((edition) =>
        releases
            .filter(
                (release) =>
                    release.editionId === edition.id &&
                    removedReleaseIds.includes(release.id),
            )
            .toSorted(compareReleases)
            .map((release) => ({ edition, release })),
    );
    const named =
        editionRows.length > 0 ||
        new Set(removedReleases.map(({ edition }) => edition.id)).size > 1;
    const releaseRows = removedReleases.map(({ edition, release }) => {
        const copies = editions
            .flatMap((entry) => entry.copies)
            .filter(({ releaseId }) => releaseId === release.id);
        removedCopies.push(...copies);
        return [
            ...(named ? [edition.name] : []),
            releaseText(release, releaseDates),
            ...(copies.length > 1 ? [copyCount(copies.length)] : []),
        ].join(' · ');
    });
    const rows = [...editionRows, ...releaseRows];
    return rows.length ? removal(removedCopies, rows) : null;
}

/** What changed for a whole Edition in the Library dialog, or null. */
function editionEdit(
    before: DraftChoices | undefined,
    now: DraftChoices,
): string | null {
    if (!now.selected) return before?.selected ? 'removed' : null;
    if (!before?.selected) {
        // An Edition switched on only for its Releases adds nothing itself.
        if (
            !now.formats.length &&
            now.releaseIds.length &&
            !now.includeUnspecified
        )
            return null;
        return ['added', formatNames(now.formats)].filter(Boolean).join(', ');
    }
    const added = formatNames(
        now.formats.filter((format) => !before.formats.includes(format)),
    );
    const removed = formatNames(
        before.formats.filter((format) => !now.formats.includes(format)),
    );
    return (
        [added && `${added} added`, removed && `${removed} removed`]
            .filter(Boolean)
            .join(', ') || null
    );
}

/**
 * Asks to discard the unsaved choices of the Library dialog, or null when
 * there are none to lose.
 */
export function discardConfirmation({
    initial,
    draft,
    removedReleaseIds,
    releases,
    releaseDates,
}: ReleaseTexts & {
    /** The choices as they were when the dialog opened. */
    initial: readonly DraftChoices[];
    draft: readonly DraftChoices[];
    removedReleaseIds: readonly string[];
}): Confirmation | null {
    const rows = draft.flatMap((now) => {
        const edit = editionEdit(
            initial.find((row) => row.editionId === now.editionId),
            now,
        );
        const releaseEdits = releases
            .filter((release) => release.editionId === now.editionId)
            .toSorted(compareReleases)
            .flatMap((release) => {
                const name = `${now.name} · ${releaseText(release, releaseDates)}`;
                return [
                    ...(now.releaseIds.includes(release.id)
                        ? [`${name}: added`]
                        : []),
                    ...(removedReleaseIds.includes(release.id)
                        ? [`${name}: removed`]
                        : []),
                    ...(now.removeWishReleaseIds.includes(release.id)
                        ? [`${name}: removed from Wishlist`]
                        : []),
                ];
            });
        return [
            ...(edit ? [`${now.name}: ${edit}`] : []),
            ...(now.selected && now.removeWish && now.formats.length
                ? [`${now.name}: removed from Wishlist`]
                : []),
            ...releaseEdits,
        ];
    });
    if (!rows.length) return null;
    return {
        title: 'Discard unsaved changes',
        rows,
        note: 'These choices have not been saved.',
        cancel: 'Keep editing',
        confirm: 'Discard changes',
    };
}
