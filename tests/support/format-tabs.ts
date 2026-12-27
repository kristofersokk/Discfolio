import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { readUntil } from './read-until.ts';

/** The segmented Format selector inside `scope`, with its fades and chevrons. */
export function formatTabs(scope: Locator) {
    const list = scope.getByRole('tablist', { name: 'Release formats' });
    const chevron = (side: 'before' | 'after') =>
        scope.locator(
            `[data-slot="segmented-tabs-scroll"][data-side="${side}"]`,
        );
    /** Whether the track can scroll further to this side, chevron or not. */
    const hidesMore = (side: 'before' | 'after') =>
        list.evaluate(
            (track, before) =>
                (before
                    ? track.scrollLeft
                    : track.scrollWidth -
                      track.clientWidth -
                      track.scrollLeft) > 1,
            side === 'before',
        );
    /**
     * Presses a chevron and waits until the smooth scroll it starts has ended.
     * A press during that scroll may find the chevron already hidden.
     */
    const pressChevron = async (side: 'before' | 'after') => {
        const scroll = await list.evaluateHandle((track) => {
            const from = track.scrollLeft;
            return {
                ended: new Promise<void>((resolve) => {
                    const onEnd = () => {
                        // An earlier scroll's end is not this one's.
                        if (Math.abs(track.scrollLeft - from) <= 1) return;
                        track.removeEventListener('scrollend', onEnd);
                        resolve();
                    };
                    track.addEventListener('scrollend', onEnd);
                }),
            };
        });
        await chevron(side).click();
        await scroll.evaluate(({ ended }) => ended);
        await scroll.dispose();
    };
    const shown = async () => ({
        before: await chevron('before').isVisible(),
        after: await chevron('after').isVisible(),
    });
    const expectShown = async (
        expected: { before: boolean; after: boolean },
        message: string,
    ) =>
        assert.deepEqual(
            await readUntil(
                shown,
                (now) =>
                    now.before === expected.before &&
                    now.after === expected.after,
            ),
            expected,
            message,
        );
    const tab = (name: string) => list.getByRole('tab', { name, exact: true });
    /** Whether the tab lies fully between the shown fades. */
    const clear = (name: string) =>
        tab(name).evaluate((element) => {
            const box = element.getBoundingClientRect();
            const frame = element.closest(
                '[data-slot="segmented-tabs-frame"]',
            )!;
            const sides = [
                ...frame.querySelectorAll<HTMLElement>(
                    '[data-slot="segmented-tabs-scroll"]',
                ),
            ].filter((side) => getComputedStyle(side).visibility === 'visible');
            const track = frame.getBoundingClientRect();
            return (
                box.left >= track.left &&
                box.right <= track.right &&
                sides.every((side) => {
                    const edge = side.getBoundingClientRect();
                    return box.right <= edge.left || box.left >= edge.right;
                })
            );
        });
    return { list, hidesMore, pressChevron, expectShown, tab, clear };
}
