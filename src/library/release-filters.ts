import { NO_PACKAGING } from './release-details.ts';
import { compareReleases } from './release-order.ts';
import { countLabel, releaseDiscCount } from './release-presentation.ts';
import { releaseCountryNames } from './release-region.ts';
import type { CatalogRelease } from './schemas.ts';

/** The details that the Releases list can be filtered by, in their order. */
export const releaseFilterKinds = [
    'packaging',
    'discs',
    'tracks',
    'country',
] as const;
export type ReleaseFilterKind = (typeof releaseFilterKinds)[number];

/** The chosen values of each filter, by their labels. */
export type ReleaseFilters = Readonly<
    Partial<Record<ReleaseFilterKind, readonly string[]>>
>;

/** Whether any filter has a chosen value. */
export function hasChosenValues(filters: ReleaseFilters): boolean {
    return releaseFilterKinds.some((kind) => filters[kind]?.length);
}

/** One value of a filter and how many Releases have it. */
export type ReleaseFilterValue = { label: string; count: number };

const DIGITAL = 'Digital (no disc count)';
const WITHOUT_PACKAGING = 'No packaging';
const UNKNOWN = 'Unknown';
/** The values that stand after all others, whatever their counts. */
const lastValues = [DIGITAL, WITHOUT_PACKAGING, UNKNOWN];

const valuesOf: Record<
    ReleaseFilterKind,
    (release: CatalogRelease) => string[]
> = {
    packaging: ({ packaging }) => [
        packaging === NO_PACKAGING ? WITHOUT_PACKAGING : packaging || UNKNOWN,
    ],
    discs: (release) => {
        const count = releaseDiscCount(release);
        if (count === null) return [UNKNOWN];
        return [count === 'digital' ? DIGITAL : countLabel(count, 'disc')];
    },
    tracks: ({ trackCount }) => [
        trackCount === null ? UNKNOWN : countLabel(trackCount, 'track'),
    ],
    country: (release) => {
        const names = releaseCountryNames(release);
        return names.length ? names : [UNKNOWN];
    },
};

/**
 * The values that a filter offers for the Releases, most common first, then A
 * to Z or by number, with the known absences and "Unknown" last. A chosen value
 * that no Release has any more stays, so that it can be let go.
 */
export function releaseFilterValues(
    kind: ReleaseFilterKind,
    releases: readonly CatalogRelease[],
    chosen: readonly string[] = [],
): ReleaseFilterValue[] {
    const counts = new Map(chosen.map((label) => [label, 0]));
    for (const label of releases.flatMap(valuesOf[kind]))
        counts.set(label, (counts.get(label) ?? 0) + 1);
    return [...counts]
        .map(([label, count]) => ({ label, count }))
        .toSorted(
            (a, b) =>
                lastValues.indexOf(a.label) - lastValues.indexOf(b.label) ||
                b.count - a.count ||
                a.label.localeCompare(b.label, 'en', { numeric: true }),
        );
}

/** Whether the filter can narrow the Releases: a value leaves some out. */
export function releasesDiffer(
    kind: ReleaseFilterKind,
    releases: readonly CatalogRelease[],
): boolean {
    return releaseFilterValues(kind, releases).some(
        ({ count }) => count < releases.length,
    );
}

/**
 * The Releases that match the Format and one of the chosen values of every
 * filter that has any, newest first.
 */
export function filterReleases(
    releases: readonly CatalogRelease[],
    {
        format,
        filters,
    }: {
        format: 'all' | 'unknown' | CatalogRelease['formats'][number];
        filters: ReleaseFilters;
    },
): CatalogRelease[] {
    return releases
        .filter(
            (release) =>
                (format === 'all' ||
                    (format === 'unknown'
                        ? release.formats.length === 0
                        : release.formats.includes(format))) &&
                releaseFilterKinds.every((kind) => {
                    const chosen = filters[kind];
                    return (
                        !chosen?.length ||
                        valuesOf[kind](release).some((label) =>
                            chosen.includes(label),
                        )
                    );
                }),
        )
        .toSorted(compareReleases);
}
