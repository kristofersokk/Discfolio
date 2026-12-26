import type { Page } from 'playwright';
import { nextFrames } from './next-frames.ts';

/**
 * Whether the page is no wider than the window. After a new window size or
 * zoom the page can be too wide until the next frame, which nobody sees, so
 * this measures after two frames.
 */
export async function fitsWindow(page: Page) {
    await nextFrames(page);
    return page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
    );
}
