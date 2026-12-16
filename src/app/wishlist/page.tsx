import { ViewTransition } from 'react';
import { pathWithSearchParams } from '../album-navigation';
import { Library } from '../library';

export default async function WishlistPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const returnTo = pathWithSearchParams('/wishlist', await searchParams);
    return (
        <ViewTransition name='page-content' share='auto' default='none'>
            <section>
                <p className='eyebrow'>Your collection</p>
                <h1>Wishlist</h1>
                <Library wishlist returnTo={returnTo} />
            </section>
        </ViewTransition>
    );
}
