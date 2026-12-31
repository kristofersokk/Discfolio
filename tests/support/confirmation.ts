import type { Locator, Page } from 'playwright';

/** The page's open confirmation dialog, whatever it asks. */
export const question = (page: Page) => page.getByRole('alertdialog');

async function answer(page: Page, button: Locator) {
    await button.click();
    await question(page).waitFor({ state: 'detached' });
}

/** Waits for the confirmation dialog and presses what it asks about. */
export const confirmQuestion = (page: Page) =>
    answer(
        page,
        question(page).getByRole('button', {
            name: /^(Remove \d+ (Cop(y|ies)|wish(es)?)|Discard changes)$/u,
        }),
    );

/** Waits for the confirmation dialog and presses "Cancel" or "Keep editing". */
export const dismissQuestion = (page: Page) =>
    answer(
        page,
        question(page).getByRole('button', {
            name: /^(Cancel|Keep editing)$/u,
        }),
    );
