export class LibraryError extends Error {
    readonly status: number;

    constructor(message: string, status: number) {
        super(message);
        this.status = status;
    }
}

/** Marks the 409 of `EditionsChangedError` in a response, apart from others. */
export const editionsChangedCode = 'editions-changed';

/** Why the save was refused, without what to do next. */
export const editionsChangedMessage =
    'The Editions of this Album have changed, so nothing was saved.';

/** A save made from Editions that are no longer the Album's shown ones. */
export class EditionsChangedError extends LibraryError {
    constructor() {
        super(
            `${editionsChangedMessage} Check the current ones and choose again.`,
            409,
        );
    }
}
