import { ViewTransition } from 'react';
import { Library } from '../library';
import { parseCollectionBrowseState } from '../../library/collection-browsing';

export default async function WishlistPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const browse = parseCollectionBrowseState(await searchParams, 'wishlist');
    return (
        <ViewTransition name='page-content' share='auto' default='none'>
            <section>
                <p className='eyebrow'>Your collection</p>
                <h1>Wishlist</h1>
                <Library wishlist initialBrowse={browse} />
            </section>
        </ViewTransition>
    );
}
