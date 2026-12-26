/*
 * The cookie that remembers whether the sidebar is collapsed. The browser
 * writes it and the server reads it, so that the first frame already has the
 * remembered form.
 */

export const sidebarCookie = 'discfolio-sidebar';

/** Reads the cookie's value; anything but "collapsed" means expanded. */
export function isSidebarCollapsed(value: string | undefined) {
    return value === 'collapsed';
}

/** Remembers the form for a year, in the browser. */
export function rememberSidebar(collapsed: boolean) {
    const value = collapsed ? 'collapsed' : 'expanded';
    document.cookie = `${sidebarCookie}=${value}; path=/; max-age=31536000; samesite=lax`;
}
