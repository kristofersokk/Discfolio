import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright';
import { readBoxes } from './read-boxes.ts';

/**
 * Checks a filter field that sits beside a sort select: the field says what it
 * searches, the labels share one baseline, and the controls share one line.
 */
export async function assertFilterRow(
    scope: Page | Locator,
    { label, placeholder }: { label: string; placeholder: string },
) {
    const filter = scope.getByRole('searchbox', { name: label, exact: true });
    const sort = scope.getByRole('combobox', { name: 'Sort by', exact: true });
    assert.equal(await filter.getAttribute('placeholder'), placeholder);
    const [filterLabel, sortLabel, filterBox, sortBox] = await readBoxes(
        scope.getByText(label, { exact: true }),
        scope.getByText('Sort by', { exact: true }),
        filter,
        sort,
    );
    assert.ok(filterLabel && sortLabel && filterBox && sortBox);
    assert.ok(sortBox.x > filterBox.x, `${label}: the sort is not beside it`);
    // Equal boxes of one text style have equal baselines.
    for (const side of ['y', 'height'] as const) {
        assert.ok(
            Math.abs(filterLabel[side] - sortLabel[side]) < 0.5,
            `${label}: label ${side} ${filterLabel[side]} and ${sortLabel[side]}`,
        );
        assert.ok(
            Math.abs(filterBox[side] - sortBox[side]) < 0.5,
            `${label}: control ${side} ${filterBox[side]} and ${sortBox[side]}`,
        );
    }
}
