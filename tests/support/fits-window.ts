import type { Page } from 'playwright';

/**
 * Whether the page is no wider than the window. After a new window size or
 * zoom the page can be too wide until the next frame, which nobody sees, so
 * this measures after two frames.
 */
export async function fitsWindow(page: Page) {
    return page.evaluate(async () => {
        for (let frame = 0; frame < 2; frame++)
            await new Promise((resolve) => requestAnimationFrame(resolve));
        return document.documentElement.scrollWidth <= window.innerWidth;
    });
}
