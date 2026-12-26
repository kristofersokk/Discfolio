import type { Page } from 'playwright';

/** Waits two frames, so the page shows what its last changes led to. */
export async function nextFrames(page: Page) {
    await page.evaluate(async () => {
        for (let frame = 0; frame < 2; frame++)
            await new Promise((resolve) => requestAnimationFrame(resolve));
    });
}
