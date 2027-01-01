import {
    formatLabels,
    type EditionSelection,
    type FulfilledWish,
} from '@/library/schemas';

/** What an Album wish shows in place of an Edition's name. */
export const anyEditionLabel = 'Any edition';

/** A wish with its Formats, such as "Any edition (any format)". */
export const fulfilledWishText = ({ editionName, formats }: FulfilledWish) =>
    `${editionName ?? anyEditionLabel} (${formats.map((format) => formatLabels[format]).join(', ') || 'any format'})`;

/** The wishes below the one a heart changes: how many, and in words. */
export type WishesBelow = { count: number; sentence: string };

/** A number of Editions or Releases, such as "1 Edition", or null for none. */
const counted = (count: number, one: string) =>
    count ? `${count} ${one}${count === 1 ? '' : 's'}` : null;

/**
 * How many Editions and Releases are wished for below a heart, such as "1
 * Edition and 3 Releases on your Wishlist", or null for none. With `also`, for
 * a heart that is on, they are "also on your Wishlist".
 */
export function wishesBelow(
    { editions = 0, releases }: { editions?: number; releases: number },
    also = false,
): WishesBelow | null {
    const parts = [
        counted(editions, 'Edition'),
        counted(releases, 'Release'),
    ].filter((part) => part !== null);
    if (!parts.length) return null;
    return {
        count: editions + releases,
        sentence: `${parts.join(' and ')} ${also ? 'also ' : ''}on your Wishlist`,
    };
}

/** The wishes for the Album's Editions and Releases, below the Album's heart. */
export function wishesBelowAlbum({
    albumWishFormats,
    wishlistReleaseIds,
    editions,
}: {
    albumWishFormats: unknown;
    wishlistReleaseIds: readonly string[];
    editions: readonly Pick<EditionSelection, 'wishlistFormats'>[];
}): WishesBelow | null {
    return wishesBelow(
        {
            editions: editions.filter(
                ({ wishlistFormats }) => wishlistFormats !== null,
            ).length,
            releases: wishlistReleaseIds.length,
        },
        albumWishFormats !== null,
    );
}

/** The wishes for the Edition's Releases, below the Edition's heart. */
export const wishesBelowEdition = ({
    wishlistFormats,
    wishlistCount,
}: Pick<
    EditionSelection,
    'wishlistFormats' | 'wishlistCount'
>): WishesBelow | null =>
    wishesBelow({
        releases: wishlistCount - (wishlistFormats === null ? 0 : 1),
    });
