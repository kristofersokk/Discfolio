import type { CatalogRelease } from './schemas.ts';

export function releaseRegionName(country: string | null): string | null {
    if (country === 'XE') return 'Europe';
    if (country === 'XW') return 'Worldwide';
    return country;
}

const regionNames = new Intl.DisplayNames('en', {
    type: 'region',
    fallback: 'code',
});

/**
 * Names that `Intl` does not give, or not everywhere. It has no name for some
 * of MusicBrainz's codes of countries that no longer exist, and calls others by
 * a successor, such as Russia for the Soviet Union. It names FK, HK, MO and PS
 * differently in Node and in Chromium, such as "Hong Kong SAR China" and "Hong
 * Kong", so an Edition's name would differ from its Release rows.
 */
const fixedNames = new Map([
    ['AN', 'Netherlands Antilles'],
    ['CS', 'Serbia & Montenegro'],
    ['FK', 'Falkland Islands'],
    ['HK', 'Hong Kong'],
    ['MO', 'Macao'],
    ['PS', 'Palestine'],
    ['SU', 'Soviet Union'],
    ['XC', 'Czechoslovakia'],
    ['XG', 'East Germany'],
    ['YU', 'Yugoslavia'],
]);

/**
 * A Release country's English name, such as Japan for JP, Europe for XE;
 * null while unknown. An unknown code is kept as it is.
 */
export function countryName(country: string | null): string | null {
    const region = releaseRegionName(country);
    if (region === null || region !== country) return region;
    const fixed = fixedNames.get(country);
    if (fixed) return fixed;
    try {
        return regionNames.of(country) ?? country;
    } catch {
        return country;
    }
}

/**
 * The English names of all the countries where a Release came out, each once,
 * with the Release's own country first; none while unknown.
 */
export function releaseCountryNames({
    country,
    releaseEvents,
}: Pick<CatalogRelease, 'country' | 'releaseEvents'>): string[] {
    const names = [
        country,
        ...(releaseEvents ?? []).map((event) => event.country),
    ].map(countryName);
    return [...new Set(names.filter((name) => name !== null))];
}
