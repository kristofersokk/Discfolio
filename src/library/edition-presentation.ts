/**
 * Why an Edition is kept although its Releases are no longer listed for the
 * Album, such as "Kept for your Copy: its Releases are no longer listed.".
 */
export function unlistedEditionNote({
    libraryCount,
    wishlistCount,
}: {
    libraryCount: number;
    wishlistCount: number;
}): string {
    const entries = [
        ...(libraryCount ? [libraryCount === 1 ? 'Copy' : 'Copies'] : []),
        ...(wishlistCount ? [wishlistCount === 1 ? 'wish' : 'wishes'] : []),
    ];
    return `Kept for your ${entries.join(' and ')}: its Releases are no longer listed.`;
}
