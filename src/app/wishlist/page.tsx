import { ViewTransition } from 'react';
import { Library } from '../library';

export default function WishlistPage() {
    return (
        <ViewTransition name='page-content' share='auto' default='none'>
            <section>
                <p className='eyebrow'>Your collection</p>
                <h1>Wishlist</h1>
                <Library wishlist />
            </section>
        </ViewTransition>
    );
}
