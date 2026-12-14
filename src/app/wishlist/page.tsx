import Link from 'next/link';

export default function WishlistPage() {
    return (
        <section>
            <p className='eyebrow'>Your collection</p>
            <h1>Wishlist</h1>
            <div className='empty-state'>
                <h2>Your wishlist is empty</h2>
                <p>
                    Saving wishes is coming soon. Explore albums in the
                    meantime.
                </p>
                <Link className='button' href='/search'>
                    Search albums
                </Link>
            </div>
        </section>
    );
}
