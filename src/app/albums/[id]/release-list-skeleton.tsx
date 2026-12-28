import { Skeleton } from '@/components/atoms/skeleton';

/**
 * A skeleton Edition group in the Releases list's layout: a header with its
 * name, details and count, and Release rows with a cover, title, metadata
 * line and chips. Hidden from assistive technology: the loading region sets
 * `aria-busy` and a status announces the loading.
 */
export function ReleaseGroupSkeleton({ rows }: { rows: number }) {
    return (
        <div className='release-group release-group-skeleton'>
            <div className='release-group-header'>
                <Skeleton className='release-group-skeleton-name' />
                <Skeleton className='release-group-skeleton-details' />
            </div>
            {Array.from({ length: rows }, (_, index) => (
                <div key={index} className='release-row'>
                    <Skeleton className='release-row-skeleton-cover' />
                    <div className='release-row-content'>
                        <div className='release-row-heading'>
                            <Skeleton className='release-row-skeleton-title' />
                            <div className='release-row-actions'>
                                <span className='release-collection-buttons'>
                                    <Skeleton className='release-row-skeleton-button' />
                                    <Skeleton className='release-row-skeleton-button' />
                                </span>
                                <Skeleton className='release-row-skeleton-menu' />
                                <span className='release-collection-icons'>
                                    <Skeleton className='release-row-skeleton-icon' />
                                    <Skeleton className='release-row-skeleton-icon' />
                                </span>
                            </div>
                        </div>
                        <div className='release-row-facts'>
                            <Skeleton className='release-row-skeleton-line' />
                        </div>
                        <ul className='release-row-skeleton-chips'>
                            <li>
                                <Skeleton className='release-row-skeleton-chip' />
                            </li>
                            <li>
                                <Skeleton className='release-row-skeleton-chip' />
                            </li>
                        </ul>
                    </div>
                </div>
            ))}
        </div>
    );
}

/**
 * Skeleton Edition groups for a Releases list that is loading. After Releases
 * already shown it adds one more group, so what is shown stays.
 */
export function ReleaseListSkeleton({ continued }: { continued: boolean }) {
    return (
        <div className='release-groups' aria-hidden='true'>
            {continued ? (
                <ReleaseGroupSkeleton rows={1} />
            ) : (
                <>
                    <ReleaseGroupSkeleton rows={2} />
                    <ReleaseGroupSkeleton rows={2} />
                </>
            )}
        </div>
    );
}

/** Skeleton Edition cards, shaped like the Editions area's cards. */
export function EditionCardSkeletons() {
    return (
        <div className='edition-cards' aria-hidden='true'>
            {[0, 1].map((index) => (
                <div key={index} className='edition-editor edition-card'>
                    <Skeleton className='edition-card-skeleton-art' />
                    <div className='edition-card-text flex flex-col gap-1'>
                        <Skeleton className='edition-card-skeleton-name' />
                        <Skeleton className='edition-card-skeleton-line' />
                    </div>
                    <div className='edition-actions'>
                        {[0, 1, 2].map((button) => (
                            <span
                                key={button}
                                className='album-hero-skeleton-action'
                            >
                                <Skeleton />
                            </span>
                        ))}
                    </div>
                </div>
            ))}
        </div>
    );
}

/** Skeleton rows for the collection dialog's Release picker, shaped like its rows. */
export function ReleasePickerSkeleton() {
    return (
        <div className='release-picker-skeleton' aria-hidden='true'>
            {[0, 1, 2].map((index) => (
                <div key={index} className='release-picker-skeleton-row'>
                    <Skeleton className='release-picker-skeleton-cover' />
                    <div className='release-picker-skeleton-text'>
                        <Skeleton className='release-picker-skeleton-title' />
                        <Skeleton className='release-picker-skeleton-line' />
                    </div>
                    <Skeleton className='release-picker-skeleton-box' />
                    <Skeleton className='release-picker-skeleton-chips' />
                </div>
            ))}
        </div>
    );
}
