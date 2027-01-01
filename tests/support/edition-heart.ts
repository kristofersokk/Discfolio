import type { Locator, Page } from 'playwright';

/** The heart of an Edition's card, on or off. */
export const editionHeart = (page: Page, edition: string, on: boolean) =>
    page
        .getByRole('region', { name: 'Editions', exact: true })
        .getByRole('button', {
            name: on
                ? `On Wishlist: change or remove ${edition} wish`
                : `Add ${edition} to Wishlist`,
            exact: true,
        });

/** The open popover of a heart, for a wish that is saved already or not. */
export const wishPopover = (page: Page, exists: boolean) =>
    page.getByRole('dialog', {
        name: exists ? 'On your Wishlist' : 'Add to Wishlist',
        exact: true,
    });

/** The names of the Formats that are chosen in a heart's popover. */
export const chosenFormats = (popover: Locator) =>
    popover
        .getByRole('group', { name: 'Formats' })
        .getByRole('button', { pressed: true })
        .evaluateAll((chips) =>
            chips.map((chip) => chip.textContent?.replace(/^✓ /u, '')),
        );

const press = (popover: Locator, name: string) =>
    popover.getByRole('button', { name, exact: true }).click();

/** Adds the wish for the Edition through its heart, or changes its Formats. */
export async function saveEditionWish(
    page: Page,
    edition: string,
    formats: string[],
    { exists = false } = {},
) {
    await editionHeart(page, edition, exists).click();
    const popover = wishPopover(page, exists);
    await press(popover, 'Any format');
    for (const format of formats) await press(popover, format);
    await press(popover, exists ? 'Save' : 'Add');
    await popover.waitFor({ state: 'detached' });
    await editionHeart(page, edition, true).waitFor();
}

/** Removes the wish for the Edition through its heart. */
export async function removeEditionWish(page: Page, edition: string) {
    await editionHeart(page, edition, true).click();
    const popover = wishPopover(page, true);
    await press(popover, 'Remove');
    await popover.waitFor({ state: 'detached' });
}

/** The Formats that the wish for the Edition has, as its popover shows them. */
export async function shownWishFormats(page: Page, edition: string) {
    await editionHeart(page, edition, true).click();
    const popover = wishPopover(page, true);
    const formats = await chosenFormats(popover);
    await page.keyboard.press('Escape');
    await popover.waitFor({ state: 'detached' });
    return formats;
}
