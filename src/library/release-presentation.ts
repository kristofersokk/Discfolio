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

export function releaseFormatSummary(release: CatalogRelease): string {
    const formats = release.formats.map((format) => {
        if (format !== 'vinyl') return formatLabels[format];
        const sizes = release.vinylSizes.join(', ');
        let label = sizes ? `${sizes} vinyl` : 'Vinyl';
        if (release.mediaKnown) {
            const counts: string[] = [];
            if (release.lpCount !== null) counts.push(`${release.lpCount}LP`);
            if (release.vinylCount !== null) {
                const other = release.vinylCount - (release.lpCount ?? 0);
                if (other > 0)
                    counts.push(
                        `${other} ${release.lpCount === null ? '' : 'other vinyl '}record${other === 1 ? '' : 's'}`,
                    );
            }
            if (counts.length) label += ` (${counts.join(', ')})`;
        }
        return label;
    });
    const classifications = [
        ...new Set(
            (['album-group', 'release'] as const).flatMap((scope) =>
                release.classifications
                    .filter(({ appliesTo }) => appliesTo === scope)
                    .map(({ name }) => name),
            ),
        ),
    ];
    return [
        formats.length ? formats.join(', ') : 'Released formats unknown',
        ...classifications,
    ].join(' · ');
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

/**
 * A Release card's details: its disc formats, total tracks and Packaging,
 * each known or named as unknown.
 */
export function releaseDetailChips(
    release: Pick<
        CatalogRelease,
        'discs' | 'trackCount' | 'packaging' | 'formatDescriptions'
    >,
): { label: string; known: boolean }[] {
    const formats = releaseDiscFormats(release.discs);
    const tracks = releaseTrackCount(release.trackCount);
    const packaging = releasePackaging(release);
    return [
        formats
            ? { label: formats, known: true }
            : { label: 'Discs unknown', known: false },
        tracks
            ? { label: tracks, known: true }
            : { label: 'Tracks unknown', known: false },
        packaging
            ? { label: packaging, known: true }
            : { label: 'Packaging unknown', known: false },
    ];
}
