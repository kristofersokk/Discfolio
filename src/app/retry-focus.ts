/**
 * Moves the focus from a pressed Retry, which goes away, to the area that
 * replaces it, without scrolling. A press that did not focus the button, such
 * as a click in Safari, moves no focus.
 */
export function focusAfterRetry(
    pressed: Element,
    area: HTMLElement | null,
): void {
    if (pressed.contains(document.activeElement))
        area?.focus({ preventScroll: true });
}

/**
 * The props that let an area take the focus of its Retry, under a name. Give
 * them from the failure on and keep them after a Retry: without a failure the
 * area is no group to screen readers and takes no focus from a click.
 */
export function retryAreaProps(name: string, needed: boolean) {
    return needed
        ? ({ role: 'group', 'aria-label': name, tabIndex: -1 } as const)
        : {};
}
