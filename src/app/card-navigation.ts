export function isCardInteractiveTarget(target: EventTarget | null): boolean {
    return (
        target instanceof Element &&
        target.closest('a, button, input, select, textarea') !== null
    );
}
