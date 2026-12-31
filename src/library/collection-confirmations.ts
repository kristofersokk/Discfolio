import { releaseDetailChips } from '@/library/release-presentation';
import {
    collectionListLabels,
    type CollectionList,
} from '@/library/release-collection';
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

/** The choices for one Edition in the collection dialog. */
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

/** A number of Copies or wishes, such as "1 Copy" or "3 wishes". */
function entryCount(list: CollectionList, count: number): string {
    const [one, many] =
        list === 'library' ? ['Copy', 'Copies'] : ['wish', 'wishes'];
    return `${count} ${count === 1 ? one : many}`;
}

const formatNames = (formats: readonly OwnedFormat[]) =>
    ownedFormats
        .filter((format) => formats.includes(format))
        .map((format) => formatLabels[format])
        .join(', ');

/** An Edition and its Copies, such as "Deluxe edition · 1 Copy: Vinyl/LP". */
function copiesRow(name: string, copies: EditionSelection['copies']): string {
    const formats = formatNames(copies.flatMap((copy) => copy.formats));
    return `${name} · ${entryCount('library', copies.length)}${formats && `: ${formats}`}`;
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
    list: CollectionList,
    count: number,
    rows: string[],
): Confirmation {
    return {
        title: `Remove from ${collectionListLabels[list]}`,
        rows,
        note: 'Kept: the Album’s details and your Edition corrections.',
        cancel: 'Cancel',
        confirm: `Remove ${entryCount(list, count)}`,
    };
}

/** Asks to remove all Copies or wishes of the given Editions. */
export function scopedRemovalConfirmation(
    list: CollectionList,
    editions: readonly EditionSelection[],
): Confirmation {
    const entries = (edition: EditionSelection) =>
        list === 'library' ? edition.copies.length : edition.wishlistCount;
    const affected = editions.filter((edition) => entries(edition) > 0);
    return removal(
        list,
        affected.reduce((total, edition) => total + entries(edition), 0),
        affected.map((edition) =>
            list === 'library'
                ? copiesRow(edition.name, edition.copies)
                : `${edition.name} · ${entryCount(list, entries(edition))}`,
        ),
    );
}

/**
 * Asks to remove what saving the collection dialog removes, or null when it
 * removes nothing: the Copies or wishes for whole Editions that are no longer
 * chosen, and those of the deselected Releases.
 */
export function draftRemovalConfirmation({
    list,
    editions,
    draft,
    removedReleaseIds,
    releases,
    releaseDates,
}: ReleaseTexts & {
    list: CollectionList;
    /** The Editions as they are saved. */
    editions: readonly EditionSelection[];
    draft: readonly DraftChoices[];
    removedReleaseIds: readonly string[];
}): Confirmation | null {
    let count = 0;
    const editionRows = editions.flatMap((edition) => {
        const choices = draft.find((row) => row.editionId === edition.id);
        const formats = choices?.selected ? choices.formats : null;
        if (list === 'wishlist') {
            if (edition.wishlistFormats === null || formats) return [];
            count += 1;
            return [`${edition.name} · ${entryCount(list, 1)}`];
        }
        const removed = edition.copies.filter(
            (copy) =>
                copy.releaseId === null &&
                !copy.formats.some((format) => formats?.includes(format)),
        );
        count += removed.length;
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
        const entries =
            list === 'library'
                ? editions
                      .flatMap(({ copies }) => copies)
                      .filter(({ releaseId }) => releaseId === release.id)
                      .length
                : 1;
        count += entries;
        return [
            ...(named ? [edition.name] : []),
            releaseText(release, releaseDates),
            ...(entries > 1 ? [entryCount(list, entries)] : []),
        ].join(' · ');
    });
    const rows = [...editionRows, ...releaseRows];
    return rows.length ? removal(list, count, rows) : null;
}

/** What changed for a whole Edition in the collection dialog, or null. */
function editionEdit(
    list: CollectionList,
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
        const formats =
            formatNames(now.formats) ||
            (list === 'wishlist' ? 'any format' : '');
        return ['added', formats].filter(Boolean).join(', ');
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
 * Asks to discard the unsaved choices of the collection dialog, or null when
 * there are none to lose.
 */
export function discardConfirmation({
    list,
    initial,
    draft,
    removedReleaseIds,
    releases,
    releaseDates,
}: ReleaseTexts & {
    list: CollectionList;
    /** The choices as they were when the dialog opened. */
    initial: readonly DraftChoices[];
    draft: readonly DraftChoices[];
    removedReleaseIds: readonly string[];
}): Confirmation | null {
    const rows = draft.flatMap((now) => {
        const edit = editionEdit(
            list,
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
