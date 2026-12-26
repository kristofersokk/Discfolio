import type { Page } from 'playwright';

/**
 * Waits until no view transition runs. During one its overlay takes the clicks,
 * so Playwright scrolls the page to look for a place where a click arrives, and
 * the page then remembers the wrong scroll position.
 */
export async function transitionDone(page: Page) {
    await page.waitForFunction(
        () => !document.documentElement.matches(':active-view-transition'),
    );
}
