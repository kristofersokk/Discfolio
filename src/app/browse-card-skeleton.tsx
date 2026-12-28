import { Skeleton } from '@/components/atoms/skeleton';
import { cn } from '@/lib/utils';

/**
 * A list of skeleton cards shaped like the search and discography result
 * cards, shown while results load. After existing results it continues their
 * grid. It is hidden from assistive technology: the loading region sets
 * `aria-busy` and a status announces the loading. It sits outside the
 * animated results list, so it leaves at once when the results arrive.
 */
export function BrowseCardSkeletons({
    count,
    artwork = true,
    badge = false,
    continued = false,
}: {
    count: number;
    /** Whether the real cards show Album artwork. */
    artwork?: boolean;
    /** Whether the real cards have a type badge after the name. */
    badge?: boolean;
    /** Whether the skeletons follow a list of results. */
    continued?: boolean;
}) {
    return (
        <ul
            data-slot='browse-card-skeletons'
            aria-hidden='true'
            className={cn(
                'results browse-results',
                continued && 'browse-results-continued',
            )}
        >
            {Array.from({ length: count }, (_, index) => (
                <li key={index}>
                    <div className='album-card browse-card-skeleton'>
                        {artwork && (
                            <Skeleton className='browse-art-skeleton' />
                        )}
                        <span className='min-w-0 flex-1'>
                            <span className='browse-skeleton-heading'>
                                <Skeleton className='browse-title-skeleton w-3/4' />
                                {badge && (
                                    <Skeleton className='browse-badge-skeleton w-14 shrink-0' />
                                )}
                            </span>
                            <Skeleton className='browse-line-skeleton w-1/2' />
                        </span>
                    </div>
                </li>
            ))}
        </ul>
    );
}

/** A small Skeleton in the place of a card's saved-status badge. */
export function SavedStatusSkeleton() {
    return <Skeleton className='browse-badge-skeleton w-20' />;
}

/**
 * A loading status message: announced to assistive technology, and shown as
 * a Skeleton line where the finished status will appear.
 */
export function LoadingStatusText({ children }: { children: string }) {
    return (
        <>
            <span className='sr-only'>{children}</span>
            <Skeleton className='status-skeleton' />
        </>
    );
}
