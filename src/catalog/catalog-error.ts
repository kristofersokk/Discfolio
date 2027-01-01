export class CatalogError extends Error {
    readonly status: number;
    /** The status MusicBrainz answered with, when that was the error. */
    readonly sourceStatus: number | undefined;

    constructor(message: string, status: number, sourceStatus?: number) {
        super(message);
        this.status = status;
        this.sourceStatus = sourceStatus;
    }
}
