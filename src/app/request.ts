/**
 * A request that says in a sentence that it got no answer, because the page
 * shows the message of what is thrown and the browser's own is no help.
 */
export async function request(
    url: string,
    signal: AbortSignal,
    failure: string,
): Promise<Response> {
    try {
        return await fetch(url, { signal });
    } catch {
        throw new Error(failure);
    }
}
