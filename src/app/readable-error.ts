/**
 * An error whose message is a sentence for the collector: the reason that the
 * server gave, or the page's own words. Any other error, such as the browser's
 * "Failed to fetch" or a list of validation errors, is no help to them.
 */
export class ReadableError extends Error {
    override name = 'ReadableError';
}

/**
 * What to show for a caught error: its message if that was written for the
 * collector, and otherwise `failure`, which says what failed and what to do.
 */
export function readableMessage(caught: unknown, failure: string): string {
    return caught instanceof ReadableError ? caught.message : failure;
}
