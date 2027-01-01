import type { Page } from 'playwright';

/**
 * The page's controls with the wrong mouse cursor, each with the cursor it
 * has. An enabled control has the pointer and a pending one the wait cursor; a
 * disabled one never has the pointer, and a `Button` the not-allowed cursor. A
 * text field and its label have no pointer.
 */
export function wrongCursors(page: Page) {
    return page.evaluate(() => {
        const roles =
            'button checkbox combobox link menuitem menuitemcheckbox menuitemradio option radio slider spinbutton switch tab treeitem'
                .split(' ')
                .map((role) => `[role="${role}"]`);
        const isText = (element: Element | null) =>
            element instanceof HTMLTextAreaElement ||
            (element instanceof HTMLInputElement &&
                !/^(?:button|checkbox|color|file|image|radio|range|reset|submit)$/u.test(
                    element.type,
                ));
        const isDisabled = (element: Element) =>
            element.matches(':disabled, [aria-disabled="true"]');
        /** A place to scroll by keyboard takes the focus, but no press. */
        const scrolls = (element: Element) =>
            element.matches('[role="tabpanel"]') ||
            /auto|scroll/u.test(getComputedStyle(element).overflow);

        const wrong = (element: Element): boolean => {
            const { cursor } = getComputedStyle(element);
            if (element instanceof HTMLLabelElement) {
                const { control } = element;
                if (!control) return false;
                return isText(control) || isDisabled(control)
                    ? cursor === 'pointer'
                    : control instanceof HTMLInputElement &&
                          cursor !== 'pointer';
            }
            if (isText(element)) return !['auto', 'text'].includes(cursor);
            if (element.matches('[data-pending]')) return cursor !== 'wait';
            if (isDisabled(element))
                return element.matches('[data-slot="button"]')
                    ? cursor !== 'not-allowed'
                    : cursor === 'pointer';
            return cursor !== 'pointer';
        };
        const known = `a[href], button, input, label, select, summary, textarea, ${roles.join()}`;
        return [
            ...document.body.querySelectorAll(
                `${known}, [tabindex]:not([tabindex^="-"])`,
            ),
        ]
            .filter(
                (element) =>
                    // Next.js's own button in dev mode, and the invisible ends
                    // of an open popover that pass the focus on.
                    !element.closest('nextjs-portal') &&
                    !element.matches('[data-base-ui-focus-guard]') &&
                    (element.matches(known) || !scrolls(element)) &&
                    wrong(element),
            )
            .map(
                (element) =>
                    `${element.tagName.toLowerCase()} "${element.getAttribute('aria-label') ?? element.textContent?.trim() ?? ''}": ${getComputedStyle(element).cursor}`,
            );
    });
}
