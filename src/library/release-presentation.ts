import { formatLabels, type CatalogRelease } from './schemas.ts';

const packagingPatterns = [
    { pattern: /\bgatefold\s+sleeve\b/iu, label: 'Gatefold Sleeve' },
    { pattern: /\bgatefold\b/iu, label: 'Gatefold' },
    { pattern: /\bdigipak\b/iu, label: 'Digipak' },
    { pattern: /\bjewel\s+case\b/iu, label: 'Jewel Case' },
    { pattern: /\bslipcase\b/iu, label: 'Slipcase' },
    { pattern: /\bbox\s+set\b/iu, label: 'Box Set' },
];

export function releaseFormatTextDetails(descriptions: readonly string[]): {
    descriptions: string[];
    packaging: string[];
} {
    const packaging: string[] = [];
    for (const description of descriptions) {
        const packageMatch = packagingPatterns.find(({ pattern }) =>
            pattern.test(description),
        );
        if (packageMatch && !packaging.includes(packageMatch.label))
            packaging.push(packageMatch.label);
    }
    return { descriptions: [...descriptions], packaging };
}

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

/** Album-group classifications, then distinct Release classifications. */
function releaseClassificationNames(release: CatalogRelease): string[] {
    return [
        ...new Set(
            (['album-group', 'release'] as const).flatMap((scope) =>
                release.classifications
                    .filter(({ appliesTo }) => appliesTo === scope)
                    .map(({ name }) => name),
            ),
        ),
    ];
}

/** Per-disc formats, such as 2× 12" Vinyl or CD + DVD; null while discs are unknown. */
export function releaseDiscFormats(
    discs: CatalogRelease['discs'],
): string | null {
    if (!discs || discs.length === 0) return null;
    const formats = new Map<string, number>();
    for (const { format } of discs) {
        const label = format ?? 'Unknown format';
        formats.set(label, (formats.get(label) ?? 0) + 1);
    }
    return [...formats]
        .map(([format, count]) =>
            count === 1 ? format : `${count}× ${format}`,
        )
        .join(' + ');
}

/** A track count such as 17 tracks; null while unknown. */
export function releaseTrackCount(
    trackCount: CatalogRelease['trackCount'],
): string | null {
    return trackCount === null
        ? null
        : `${trackCount} ${trackCount === 1 ? 'track' : 'tracks'}`;
}

/**
 * The Release's Packaging, or the packaging named in its format descriptions
 * while MusicBrainz has none; null while unknown.
 */
export function releasePackaging(
    release: Pick<CatalogRelease, 'packaging' | 'formatDescriptions'>,
): string | null {
    if (release.packaging) return release.packaging;
    const inferred = releaseFormatTextDetails(
        release.formatDescriptions,
    ).packaging;
    return inferred.length > 0 ? inferred.join(', ') : null;
}

export type ReleaseDetailChip = {
    kind: 'discs' | 'format' | 'tracks' | 'packaging' | 'classification';
    label: string;
    known: boolean;
};

/**
 * A Release card's details as chips: its disc count, formats, vinyl counts,
 * total tracks, Packaging and classifications. Unknown ones are named. The
 * per-disc formats stand for the released formats while every disc's format
 * is known.
 */
export function releaseDetailChips(
    release: CatalogRelease,
): ReleaseDetailChip[] {
    const count = release.discs?.length ?? 0;
    const formats = releaseFormatLabels(release);
    // Per-disc formats with a gap give way to the released formats, so no
    // known format is hidden behind "Unknown format".
    const discFormats =
        formats.length > 0 && release.discs?.some(({ format }) => !format)
            ? null
            : releaseDiscFormats(release.discs);
    const vinylCounts = discFormats ? releaseVinylCounts(release) : null;
    const tracks = releaseTrackCount(release.trackCount);
    const packaging = releasePackaging(release);
    const chip = (
        kind: ReleaseDetailChip['kind'],
        known: string | null,
        unknown: string,
    ): ReleaseDetailChip =>
        known
            ? { kind, label: known, known: true }
            : { kind, label: unknown, known: false };
    return [
        chip(
            'discs',
            count > 0 ? `${count} ${count === 1 ? 'disc' : 'discs'}` : null,
            'Discs unknown',
        ),
        // Formats Discfolio does not collect, such as SACD, show per disc
        // beside the unknown released formats.
        ...(discFormats ? [chip('format', discFormats, '')] : []),
        ...(formats.length > 0 && discFormats
            ? []
            : [
                  chip(
                      'format',
                      formats.length ? formats.join(', ') : null,
                      'Released formats unknown',
                  ),
              ]),
        ...(vinylCounts ? [chip('format', vinylCounts, '')] : []),
        chip('tracks', tracks, 'Tracks unknown'),
        chip('packaging', packaging, 'Packaging unknown'),
        ...releaseClassificationNames(release).map((name) =>
            chip('classification', name, ''),
        ),
    ];
}
