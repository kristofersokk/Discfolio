import { formatLabels, type CatalogRelease } from './schemas.ts';

const editionDescriptorPatterns = [
    {
        pattern: /\bsuper[\s-]+deluxe(?:\s+edition)?\b/iu,
        label: 'Super Deluxe Edition',
    },
    { pattern: /\bdeluxe(?:\s+edition)?\b/iu, label: 'Deluxe Edition' },
    { pattern: /\blimited(?:\s+edition)?\b/iu, label: 'Limited Edition' },
    { pattern: /\bspecial(?:\s+edition)?\b/iu, label: 'Special Edition' },
    { pattern: /\bexpanded(?:\s+edition)?\b/iu, label: 'Expanded Edition' },
    {
        pattern: /\bremaster(?:ed|ing)?(?:\s+edition)?\b/iu,
        label: 'Remastered Edition',
    },
    {
        pattern: /\b(?:collector|collector's|collectors)(?:\s+edition)?\b/iu,
        label: "Collector's Edition",
    },
    {
        pattern:
            /\b((?:\d{1,3}(?:st|nd|rd|th)?\s+)?anniversary)(?:\s+edition)?\b/iu,
        label: 'Anniversary Edition',
    },
];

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
    editionSuggestions: string[];
} {
    const packaging: string[] = [];
    const editionSuggestions: string[] = [];
    for (const description of descriptions) {
        const packageMatch = packagingPatterns.find(({ pattern }) =>
            pattern.test(description),
        );
        if (packageMatch && !packaging.includes(packageMatch.label))
            packaging.push(packageMatch.label);
        const hasSuperDeluxe = /\bsuper[\s-]+deluxe(?:\s+edition)?\b/iu.test(
            description,
        );
        for (const { pattern, label } of editionDescriptorPatterns) {
            if (label === 'Deluxe Edition' && hasSuperDeluxe) continue;
            const match = pattern.exec(description);
            if (!match) continue;
            const anniversary = match[1];
            const suggestion =
                label === 'Anniversary Edition' && anniversary
                    ? `${anniversary.replace(/\b\w/gu, (letter) => letter.toUpperCase())} Edition`
                    : label;
            if (!editionSuggestions.includes(suggestion))
                editionSuggestions.push(suggestion);
        }
    }
    return {
        descriptions: [...descriptions],
        packaging,
        editionSuggestions,
    };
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
