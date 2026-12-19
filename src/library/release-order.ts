import type { CatalogRelease } from './schemas';
import { releaseRegionName } from './release-region.ts';

function dateKey(value: string | null): string {
    const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(value ?? '');
    if (!match) return '';
    const year = Number(match[1]);
    const month = match[2] ? Number(match[2]) : 0;
    const day = match[3] ? Number(match[3]) : 0;
    if (
        year === 0 ||
        (match[2] && (month < 1 || month > 12)) ||
        (match[3] &&
            (day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate()))
    )
        return '';
    return `${match[1]}-${match[2] ?? '00'}-${match[3] ?? '00'}`;
}

export function compareReleases(a: CatalogRelease, b: CatalogRelease): number {
    return (
        dateKey(b.date).localeCompare(dateKey(a.date)) ||
        a.title.localeCompare(b.title) ||
        a.id.localeCompare(b.id)
    );
}

export function filterAndSortReleases(
    releases: CatalogRelease[],
    options: {
        format: 'all' | 'unknown' | CatalogRelease['formats'][number];
        query: string;
        sort: 'date' | 'title';
    },
): CatalogRelease[] {
    const query = options.query.trim().toLowerCase();
    return releases
        .filter((release) => {
            const matchesFormat =
                options.format === 'all' ||
                (options.format === 'unknown'
                    ? release.formats.length === 0
                    : release.formats.includes(options.format));
            const matchesQuery =
                !query ||
                [
                    release.title,
                    release.country,
                    releaseRegionName(release.country),
                    release.date,
                ]
                    .filter((value): value is string => value !== null)
                    .some((value) => value.toLowerCase().includes(query));
            return matchesFormat && matchesQuery;
        })
        .sort((a, b) =>
            options.sort === 'date'
                ? compareReleases(a, b)
                : a.title.localeCompare(b.title) ||
                  compareReleases(a, b) ||
                  a.id.localeCompare(b.id),
        );
}
