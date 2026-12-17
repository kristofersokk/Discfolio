export function releaseRegionName(country: string | null): string | null {
    if (country === 'XE') return 'Europe';
    if (country === 'XW') return 'Worldwide';
    return country;
}
