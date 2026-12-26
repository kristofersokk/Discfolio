import type { ElementHandle, Locator } from 'playwright';

/**
 * The bounding boxes of the locators' elements, all read in one `evaluate`, for
 * positions that are compared: a page that moves between two reads cannot put
 * them out of step. As `Locator.boundingBox` does, it waits for each element to
 * exist and gives `null` for one that has no box.
 */
export async function readBoxes(first: Locator, ...others: Locator[]) {
    const elements: ElementHandle<Node>[] = await Promise.all(
        [first, ...others].map((locator) => locator.elementHandle()),
    );
    return first.page().evaluate(
        (nodes) =>
            nodes.map((node) => {
                if (
                    !(node instanceof Element) ||
                    node.getClientRects().length === 0
                )
                    return null;
                const { x, y, width, height } = node.getBoundingClientRect();
                return { x, y, width, height };
            }),
        elements,
    );
}
