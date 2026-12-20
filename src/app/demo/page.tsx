import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
    previewAlbums,
    previewArtist,
    previewWishlistAlbums,
} from '../../demo-mode/fixtures';

const returnTo = encodeURIComponent('/demo');

export default function DemoPage() {
    if (process.env.DISCFOLIO_DEMO_MODE !== '1') notFound();

    return (
        <section className='browse-page'>
            <p className='eyebrow'>Real catalog · isolated demo</p>
            <h1>Demo mode</h1>
            <p>
                This demo uses a temporary database and local mock catalog and
                artwork services. It contains verified release-group identities
                and changes are discarded when the server stops.
            </p>

            <h2>Collection views</h2>
            <ul className='space-y-3'>
                <li>
                    <Link href='/' className='button'>
                        Library
                    </Link>{' '}
                    {previewAlbums.length} real Albums in the Library, with
                    varied formats and locally grouped Editions.
                </li>
                <li>
                    <Link href='/wishlist' className='button'>
                        Wishlist
                    </Link>{' '}
                    {previewWishlistAlbums.length} distinct real Albums on the
                    Wishlist.
                </li>
                <li>
                    <Link
                        href={`/albums/${previewAlbums[0]?.id ?? 'unknown'}?returnTo=${returnTo}`}
                    >
                        {previewAlbums[0]?.title ?? 'Featured'} album details
                    </Link>{' '}
                    Open the first Library Album and inspect its catalog,
                    Edition, and collection actions.
                </li>
                <li>
                    <Link
                        href={`/albums/${previewAlbums[1]?.id ?? 'unknown'}?returnTo=${returnTo}`}
                    >
                        {previewAlbums[1]?.title ?? 'Second featured'} album
                        details
                    </Link>
                </li>
            </ul>

            <h2>Search and artist views</h2>
            <ul className='space-y-3'>
                {previewAlbums
                    .filter((album) =>
                        [
                            'THIS MUSIC MAY CONTAIN HOPE.',
                            'Full Circle',
                        ].includes(album.title),
                    )
                    .map((album) => (
                        <li key={album.id}>
                            <Link
                                href={`/albums/${album.id}?returnTo=${returnTo}`}
                            >
                                {album.artistName} — {album.title}
                            </Link>
                        </li>
                    ))}
                <li>
                    <Link href='/search?q=RAYE'>
                        Artist and Album search results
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
