import Link from 'next/link';

export default function LibraryPage() {
    return (
        <section>
            <p className='eyebrow'>Your collection</p>
            <h1>Library</h1>
            <div className='empty-state'>
                <h2>Your library is empty</h2>
                <p>
                    Collection tracking is coming soon. Find an album to get
                    started.
                </p>
                <Link className='button' href='/search'>
                    Search albums
                </Link>
            </div>
        </section>
    );
}
