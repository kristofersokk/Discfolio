/**
 * The cookie that remembers whether the Library had an Album of unknown Format
 * when it was last shown. Only then do its controls have an Unknown pill, which
 * may need a line of its own, so the server can give the placeholder of the
 * controls the height they will have.
 */
export const unknownFormatCookie = 'discfolio-library-unknown-format';

/** Reads the cookie's value; anything but "yes" means no unknown Format. */
export function hadUnknownFormat(value: string | undefined): boolean {
    return value === 'yes';
}

/** Remembers it for a year, as the sidebar's cookie does. */
export function rememberUnknownFormat(hasUnknown: boolean): void {
    const value = hasUnknown ? 'yes' : 'no';
    document.cookie = `${unknownFormatCookie}=${value}; path=/; max-age=31536000; samesite=lax`;
}
