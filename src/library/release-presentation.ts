import { isDigitalFormat, NO_PACKAGING } from './release-details.ts';
import { formatLabels, type CatalogRelease } from './schemas.ts';

/** Known LP and other vinyl record counts, such as 1LP, 1 other vinyl record. */
function releaseVinylCounts(release: CatalogRelease): string | null {
    if (!release.mediaKnown || !release.formats.includes('vinyl')) return null;
    const counts: string[] = [];
    if (release.lpCount !== null) counts.push(`${release.lpCount}LP`);
    if (release.vinylCount !== null) {
        const other = release.vinylCount - (release.lpCount ?? 0);
        if (other > 0)
            counts.push(
                `${other} ${release.lpCount === null ? '' : 'other vinyl '}record${other === 1 ? '' : 's'}`,
            );
    }
    return counts.length ? counts.join(', ') : null;
}

/** The released formats, such as 12-inch vinyl (2LP) or CD. */
function releaseFormatLabels(release: CatalogRelease): string[] {
    return release.formats.map((format) => {
        if (format !== 'vinyl') return formatLabels[format];
        const sizes = release.vinylSizes.join(', ');
        const label = sizes ? `${sizes} vinyl` : 'Vinyl';
        const counts = releaseVinylCounts(release);
        return counts ? `${label} (${counts})` : label;
    });
}

/**
 * The Release's classifications, such as Album. One stored before classifications
 * lost their scope can be there twice, so each name is listed once.
 */
export function releaseClassificationNames(release: CatalogRelease): string[] {
    return [...new Set(release.classifications.map(({ name }) => name))];
}

/**
 * How many Discs a Release has: null while unknown, and 'digital' for one whose
 * Discs are all digital, which has no disc count.
 */
export function releaseDiscCount({
    discs,
}: Pick<CatalogRelease, 'discs'>): number | 'digital' | null {
    if (!discs || discs.length === 0) return null;
    return discs.every(({ format }) => isDigitalFormat(format))
        ? 'digital'
        : discs.length;
}

/**
 * Per-disc formats, such as 2× 12" Vinyl or CD + DVD; null while discs are
 * unknown. A digital Release names its format without a count.
 */
function releaseDiscFormats(discs: CatalogRelease['discs']): string | null {
    if (!discs || discs.length === 0) return null;
    const counted = releaseDiscCount({ discs }) !== 'digital';
    const formats = new Map<string, number>();
    for (const { format } of discs) {
        const label = format ?? 'Unknown format';
        formats.set(label, (formats.get(label) ?? 0) + 1);
    }
    return [...formats]
        .map(([format, count]) =>
            count === 1 || !counted ? format : `${count}× ${format}`,
        )
        .join(' + ');
}

/** A count of Discs or tracks, such as 1 disc or 17 tracks. */
export function countLabel(count: number, unit: 'disc' | 'track'): string {
    return `${count} ${count === 1 ? unit : `${unit}s`}`;
}

export type ReleaseDetailChip = {
    kind: 'discs' | 'format' | 'tracks' | 'packaging' | 'classification';
    label: string;
    known: boolean;
};

/**
 * A Release card's details as chips: its disc count, formats, vinyl counts,
 * total tracks, Packaging and classifications. Unknown ones are named. A
 * digital Release has no chip for a disc count, and one without Packaging none
 * for that. The
 * per-disc formats stand for the released formats while every disc's format
 * is known.
 */
export function releaseDetailChips(
    release: CatalogRelease,
): ReleaseDetailChip[] {
    const count = releaseDiscCount(release);
    const formats = releaseFormatLabels(release);
    // Per-disc formats with a gap give way to the released formats, so no
    // known format is hidden behind "Unknown format".
    const discFormats =
        formats.length > 0 && release.discs?.some(({ format }) => !format)
            ? null
            : releaseDiscFormats(release.discs);
    const vinylCounts = discFormats ? releaseVinylCounts(release) : null;
    const known = (
        kind: ReleaseDetailChip['kind'],
        label: string,
    ): ReleaseDetailChip => ({ kind, label, known: true });
    /** A chip for a detail that may be unknown, named by `unknown` then. */
    const detail = (
        kind: ReleaseDetailChip['kind'],
        label: string | null,
        unknown: string,
    ): ReleaseDetailChip =>
        label ? known(kind, label) : { kind, label: unknown, known: false };
    return [
        ...(count === 'digital'
            ? []
            : [
                  detail(
                      'discs',
                      count === null ? null : countLabel(count, 'disc'),
                      'Discs unknown',
                  ),
              ]),
        // Formats Discfolio does not collect, such as SACD, show per disc
        // beside the unknown released formats.
        ...(discFormats ? [known('format', discFormats)] : []),
        ...(formats.length > 0 && discFormats
            ? []
            : [
                  detail(
                      'format',
                      formats.length ? formats.join(', ') : null,
                      'Released formats unknown',
                  ),
              ]),
        ...(vinylCounts ? [known('format', vinylCounts)] : []),
        detail(
            'tracks',
            release.trackCount === null
                ? null
                : countLabel(release.trackCount, 'track'),
            'Tracks unknown',
        ),
        ...(release.packaging === NO_PACKAGING
            ? []
            : [detail('packaging', release.packaging, 'Packaging unknown')]),
        ...releaseClassificationNames(release).map((name) =>
            known('classification', name),
        ),
    ];
}
