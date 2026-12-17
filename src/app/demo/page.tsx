import Link from 'next/link';
import { notFound } from 'next/navigation';
import { previewAlbums, previewArtist } from '../../demo-mode/fixtures';

const returnTo = encodeURIComponent('/demo');

export default function DemoPage() {
    if (process.env.DISCFOLIO_DEMO_MODE !== '1') notFound();

    return (
        <section className='browse-page'>
            <p className='eyebrow'>Synthetic data · isolated demo</p>
            <h1>Demo mode</h1>
            <p>
                This demo uses a temporary database and local mock catalog and
                artwork services. Changes are discarded when the server stops.
            </p>

            <h2>Collection views</h2>
            <ul className='space-y-3'>
                <li>
                    <Link href='/' className='button'>
                        Library
                    </Link>{' '}
                    Saved standard and named editions, different formats, and
                    artwork.
                </li>
                <li>
                    <Link href='/wishlist' className='button'>
                        Wishlist
                    </Link>{' '}
                    Format-specific and any-format wishes.
                </li>
                <li>
                    <Link
                        href={`/albums/${previewAlbums[0].id}?returnTo=${returnTo}`}
                    >
                        Antenna Bloom album details
                    </Link>{' '}
                    Open the Album actions menu to inspect Library, Wishlist,
                    named-edition, and exact-Release interactions.
                </li>
                <li>
                    <Link
                        href={`/albums/${previewAlbums[1].id}?returnTo=${returnTo}`}
                    >
                        Silent Geometry album details
                    </Link>
                </li>
            </ul>

            <h2>Search and artist views</h2>
            <ul className='space-y-3'>
                <li>
                    <Link href='/search?q=The%20Quiet%20Orbit'>
                        Album search results
                    </Link>
                </li>
                <li>
                    <Link href='/search?advanced=1&artist=The%20Quiet%20Orbit&album=Silent%20Geometry'>
                        Advanced album search
                    </Link>
                </li>
                <li>
                    <Link href='/search?tab=artist&artistQuery=The%20Quiet%20Orbit'>
                        Artist search results
                    </Link>
                </li>
                <li>
                    <Link href={`/artists/${previewArtist.id}`}>
                        {previewArtist.name} discography
                    </Link>
                </li>
            </ul>
        </section>
    );
}
