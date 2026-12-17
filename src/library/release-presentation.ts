import { formatLabels, type CatalogRelease } from './schemas.ts';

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
