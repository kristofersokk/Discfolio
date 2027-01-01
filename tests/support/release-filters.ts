import type { Locator, Page } from 'playwright';

/** The Releases list of the Album page with its filters. */
export function releaseFilters(page: Page) {
    const releases = page.getByRole('region', {
        name: 'Releases',
        exact: true,
    });
    const bar = releases.getByRole('group', { name: 'Release filters' });
    const list = (title: string) =>
        page.getByRole('dialog', { name: title, exact: true });
    /** The button of a filter, whether it has chosen values or not. */
    const filter = (title: string) =>
        bar.getByRole('button', {
            name: new RegExp(`^${title}(?:, \\d+ chosen)?$`, 'u'),
        });
    return {
        releases,
        bar,
        list,
        filter,
        clear: bar.getByRole('button', { name: 'Clear filters' }),
        tab: (name: string) => releases.getByRole('tab', { name, exact: true }),
        /** The Releases, without the Skeleton of those that still load. */
        rows: releases.locator(
            '.release-group:not(.release-group-skeleton) .release-row',
        ),
        /** Chooses values, or lets them go, and closes the list. */
        async choose(title: string, ...values: string[]) {
            await filter(title).click();
            for (const value of values) await chip(list(title), value).click();
            await list(title).getByRole('button', { name: 'Done' }).click();
            await list(title).waitFor({ state: 'detached' });
        },
    };
}

/** The chip of a value, whatever its number of Releases. */
export const chip = (list: Locator, value: string) =>
    list.getByRole('button', {
        name: new RegExp(
            `^${value.replaceAll(/[()]/gu, String.raw`\$&`)}, \\d+ Releases?$`,
            'u',
        ),
    });
/** The list's chips as they are read out, such as "Japan, 3 Releases". */
export const chipNames = (list: Locator) =>
    list
        .getByRole('group')
        .getByRole('button')
        .evaluateAll((chips) => chips.map((element) => element.ariaLabel));
