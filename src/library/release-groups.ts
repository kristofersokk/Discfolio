import type { CatalogRelease, Edition } from './schemas';

const monthName = new Intl.DateTimeFormat('en', {
    month: 'short',
    timeZone: 'UTC',
});

function dateParts(date: string | null) {
    const [, year, monthText] = /^(\d{4})(?:-(\d{2}))?/u.exec(date ?? '') ?? [];
    if (!year) return null;
    const month = monthText ? Number(monthText) : null;
    return {
        year,
        month: month !== null && month >= 1 && month <= 12 ? month : null,
    };
}

/**
 * The short dates of the Releases in one Edition group, by Release ID: the
 * year, or the month and year where two or more of them share a year. A
 * Release dated only by year keeps the year. Releases without a date have
 * no entry.
 */
export function releaseDateLabels(
    releases: readonly CatalogRelease[],
): Map<string, string> {
    const years = new Map<string, number>();
    for (const release of releases) {
        const parts = dateParts(release.date);
        if (parts) years.set(parts.year, (years.get(parts.year) ?? 0) + 1);
    }
    const labels = new Map<string, string>();
    for (const release of releases) {
        const parts = dateParts(release.date);
        if (!parts) continue;
        labels.set(
            release.id,
            parts.month !== null && (years.get(parts.year) ?? 0) > 1
                ? `${monthName.format(new Date(Date.UTC(2000, parts.month - 1, 1)))} ${parts.year}`
                : parts.year,
        );
    }
    return labels;
}

/** The Releases shown under one Edition header; `edition` is null for Releases not yet in an Edition. */
export type ReleaseGroup = {
    edition: Edition | null;
    /** The track count most of the Edition's Releases have, or null when none is known. */
    trackCount: number | null;
    releases: CatalogRelease[];
};

/**
 * The track count most of the Releases have, the lowest on a tie, or null
 * when none is known.
 */
export function usualTrackCount(
    releases: readonly { trackCount?: number | null | undefined }[],
): number | null {
    const counts = new Map<number, number>();
    for (const { trackCount } of releases)
        if (trackCount != null)
            counts.set(trackCount, (counts.get(trackCount) ?? 0) + 1);
    const [usual] = [...counts].toSorted(
        ([a, timesA], [b, timesB]) => timesB - timesA || a - b,
    );
    return usual?.[0] ?? null;
}

/**
 * Groups the shown Releases by Edition, in Edition order, leaving out
 * Editions with none shown. Releases in no Edition come last. The track
 * count comes from all of the Edition's Releases, so filters don't change
 * it.
 */
export function releaseGroups(
    editions: readonly Edition[],
    releases: readonly CatalogRelease[],
    shown: readonly CatalogRelease[],
): ReleaseGroup[] {
    const known = new Set(editions.map(({ id }) => id));
    const groups: ReleaseGroup[] = editions.map((edition) => ({
        edition,
        trackCount: usualTrackCount(
            releases.filter(({ editionId }) => editionId === edition.id),
        ),
        releases: shown.filter(({ editionId }) => editionId === edition.id),
    }));
    groups.push({
        edition: null,
        trackCount: null,
        releases: shown.filter(
            ({ editionId }) => editionId === null || !known.has(editionId),
        ),
    });
    return groups.filter((group) => group.releases.length > 0);
}

/**
 * The disambiguation to show as the Release's badge: none when it equals
 * the name of the Edition it is grouped under, ignoring case only, because
 * the group header already says it.
 */
export function releaseBadge(
    release: CatalogRelease,
    edition: Pick<Edition, 'name'> | null,
): string | null {
    const { disambiguation } = release;
    if (!disambiguation) return null;
    return edition &&
        disambiguation.toLowerCase() === edition.name.toLowerCase()
        ? null
        : disambiguation;
}
