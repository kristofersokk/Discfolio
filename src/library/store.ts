export class LibraryError extends Error {
    readonly status: number;

    constructor(message: string, status: number) {
        super(message);
        this.status = status;
    }
}

/**
 * Why a change made from an outdated page was refused, without what to do
 * next. The key is the `code` of the 409, which tells it apart from others.
 */
export const outdatedMessages = {
    'editions-changed':
        'The Editions of this Album have changed, so nothing was saved.',
    'selections-changed':
        'The Copies or wishes of this Album have changed, so nothing was saved.',
};
export type OutdatedCode = keyof typeof outdatedMessages;

/** A change made from Editions, Copies or wishes that are not the saved ones. */
export class OutdatedError extends LibraryError {
    readonly code: OutdatedCode;

    constructor(code: OutdatedCode) {
        super(
            `${outdatedMessages[code]} Check the current ones and choose again.`,
            409,
        );
        this.code = code;
    }
}
