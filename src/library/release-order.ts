import type { CatalogRelease } from './schemas';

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

/** Newest first, those without a valid date last, then by title. */
export function compareReleases(a: CatalogRelease, b: CatalogRelease): number {
    return (
        dateKey(b.date).localeCompare(dateKey(a.date)) ||
        a.title.localeCompare(b.title) ||
        a.id.localeCompare(b.id)
    );
}
