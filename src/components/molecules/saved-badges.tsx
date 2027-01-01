import type { ReactNode } from 'react';

/**
 * Whether an Album is saved, on its card in a list that is not the collection:
 * "In Library" when a Copy of it is, and "On Wishlist" when it, one of its
 * Editions or one of its Releases is wished for. Nothing when it is neither.
 * The children are badges that follow them in the same row.
 */
export function SavedBadges({
    inLibrary,
    onWishlist,
    children,
}: {
    inLibrary: boolean;
    onWishlist: boolean;
    children?: ReactNode;
}) {
    return (
        <span className='saved-badges'>
            {inLibrary && (
                <span
                    className='browse-badge'
                    data-slot='saved-badge'
                    data-list='library'
                >
                    In Library
                </span>
            )}
            {onWishlist && (
                <span
                    className='browse-badge'
                    data-slot='saved-badge'
                    data-list='wishlist'
                >
                    On Wishlist
                </span>
            )}
            {children}
        </span>
    );
}
