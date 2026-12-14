import { Library } from '../library';

export default function WishlistPage() {
    return (
        <section>
            <p className='eyebrow'>Your collection</p>
            <h1>Wishlist</h1>
            <Library wishlist />
        </section>
    );
}
