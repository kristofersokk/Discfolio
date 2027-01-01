import { WishlistIcon } from '@/components/atoms/collection-icons';
import type { FulfilledWish } from '@/library/schemas';
import { fulfilledWishText } from '@/library/wishes';

/** Names the wishes that new Copies fulfil, in the toast that offers to remove them. */
export function FulfilledWishes({
    wishes,
}: {
    wishes: readonly FulfilledWish[];
}) {
    return (
        <>
            <p className='m-0 text-muted-foreground'>
                {wishes.length === 1
                    ? 'This wish is now fulfilled:'
                    : 'These wishes are now fulfilled:'}
            </p>
            <ul className='m-0 mt-1 list-none p-0'>
                {wishes.map((wish) => (
                    <li key={wish.id} className='flex gap-2'>
                        <WishlistIcon
                            filled
                            className='mt-[0.125rem] size-4 shrink-0 text-wishlist'
                        />
                        {fulfilledWishText(wish)}
                    </li>
                ))}
            </ul>
        </>
    );
}
