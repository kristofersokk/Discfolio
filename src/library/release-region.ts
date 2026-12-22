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
 * A Release country's English name, such as Japan for JP, Europe for XE;
 * null while unknown. An unknown code is kept as it is.
 */
export function countryName(country: string | null): string | null {
    const region = releaseRegionName(country);
    if (region === null || region !== country) return region;
    try {
        return regionNames.of(country) ?? country;
    } catch {
        return country;
    }
}
