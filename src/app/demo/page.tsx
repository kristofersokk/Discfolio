import Link from 'next/link';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import {
    albumWishAlbum,
    demoFeaturedAlbums,
    everyLevelWishes,
    failedImageArtist,
    movedRelease,
    previewAlbums,
    previewArtist,
    previewReleases,
    previewWishlistAlbums,
    savedSearchArtist,
    undescribedArtist,
    unlistedRelease,
    unlistedWishedRelease,
    unreadableItemArtist,
} from '@/demo-mode/fixtures';

export default function DemoPage() {
    if (process.env.DISCFOLIO_DEMO_MODE !== '1') notFound();

    return (
        <section className='browse-page'>
            <p className='eyebrow'>Real catalog · isolated demo</p>
            <h1>Demo mode</h1>
            <p>
                This demo uses a temporary database and local mock catalog and
                artwork services. It seeds {previewAlbums.length} Library
                Albums, {previewWishlistAlbums.length} Wishlist Albums, and{' '}
                {previewReleases.length} verified representative Releases.
                Changes are discarded when the server stops.
            </p>
            <p className='mt-3'>
                Collection browsing works offline from seeded text. Catalog
                Releases and artwork are loaded lazily, so missing source data
                appears as placeholders instead of invented details.
            </p>

            <DemoSection title='Collection views'>
                <DemoCard
                    href='/'
                    title='Library'
                    description={`${previewAlbums.length} real Albums in the Library, with varied formats and locally grouped Editions.`}
                />
                <DemoCard
                    href='/wishlist'
                    title='Wishlist'
                    description={`${previewWishlistAlbums.length} distinct real Albums on the Wishlist.`}
                />
                <DemoCard
                    href={`/albums/${previewAlbums[0]?.id ?? 'unknown'}`}
                    title={`${previewAlbums[0]?.title ?? 'Featured'} album details`}
                    description='Open the first Library Album and inspect its catalog, Edition, and collection actions.'
                />
                <DemoCard
                    href={`/albums/${previewAlbums[1]?.id ?? 'unknown'}`}
                    title={`${previewAlbums[1]?.title ?? 'Second featured'} album details`}
                    description='Open the second Library Album and compare its Editions and Releases.'
                />
                <DemoCard
                    href={`/albums/${unlistedRelease.albumId}`}
                    title='Copy whose Release moved away'
                    description='Open an Album with a Copy of a Release that MusicBrainz lists for another Album now, and follow its Edition card there.'
                />
                <DemoCard
                    href={`/albums/${unlistedRelease.movedTo.id}`}
                    title='Album a Release moved to'
                    description='Open the Album that lists the Release now, and move the Copy there from its row or the Library dialog.'
                />
                <DemoCard
                    href={`/albums/${albumWishAlbum.id}`}
                    title='Album wished for in any edition'
                    description={`Open ${albumWishAlbum.title}, which is on the Wishlist as an Album, and change its Formats or remove it from its heart.`}
                />
                <DemoCard
                    href={`/albums/${everyLevelWishes.albumId}`}
                    title='Wishes at every level'
                    description='Open an Album that is wished for in any edition, in its Standard edition and as exact Releases, and see the count on its heart.'
                />
                <DemoCard
                    href={`/albums/${unlistedWishedRelease.albumId}`}
                    title='Wish whose Release moved away'
                    description='Open an Album with a wish for a moved Release, in an Edition that still has another Release.'
                />
                <DemoCard
                    href={`/albums/${unlistedWishedRelease.movedTo.id}`}
                    title='Album a wished Release moved to'
                    description='Open the Album that lists the wished Release now, and move the wish there.'
                />
                <DemoCard
                    href={`/albums/${movedRelease.albumId}`}
                    title='Release you moved'
                    description='Open an Album with a Release moved to an Edition made by hand, and see the note on its row.'
                />
            </DemoSection>

            <DemoSection title='Search and artist views'>
                {demoFeaturedAlbums.map((album) => (
                    <DemoCard
                        key={album.id}
                        href={`/albums/${album.id}`}
                        title={`${album.artistName} — ${album.title}`}
                        description='Open this Album from the Library.'
                    />
                ))}
                <DemoCard
                    href='/search?q=RAYE'
                    title='RAYE search'
                    description='Artist and Album search results for an Artist in the Library.'
                />
                <DemoCard
                    href={`/search?${new URLSearchParams({ q: savedSearchArtist })}`}
                    title='Search with saved Albums'
                    description='Album search results that are in the Library and on the Wishlist.'
                />
                <DemoCard
                    href={`/artists/${previewArtist.id}`}
                    title={`${previewArtist.name} discography`}
                    description='The Artist page with a long description from Wikipedia, its Albums and Library status.'
                />
                {undescribedArtist && (
                    <DemoCard
                        href={`/artists/${undescribedArtist.id}`}
                        title='Artist without a description'
                        description={`The ${undescribedArtist.name} page, where the mock Wikidata names no Wikipedia article.`}
                    />
                )}
                <DemoCard
                    href={`/artists/${failedImageArtist.id}`}
                    title='Artist image that fails to load'
                    description={`The ${failedImageArtist.name} page, where the mock image service is down: an error with Retry.`}
                />
                <DemoCard
                    href='/search?q=Tom%20Misch'
                    title='Tom Misch search'
                    description='Search results with Release placeholders for missing data.'
                />
                <DemoCard
                    href={`/search?${new URLSearchParams({ q: unreadableItemArtist.name })}`}
                    title='Search with unreadable results'
                    description='Artist and Album search results that each lost an item MusicBrainz sent in an unreadable form.'
                />
                <DemoCard
                    href={`/artists/${unreadableItemArtist.id}`}
                    title='Discography with an unreadable Album'
                    description={`The ${unreadableItemArtist.name} page, which does not say that the discography is complete.`}
                />
            </DemoSection>

            <DemoSection title='Developer tools'>
                <DemoCard
                    href='/gallery'
                    title='Component gallery'
                    description='Every shared component in all its variants and states. Not available in production builds.'
                />
            </DemoSection>
        </section>
    );
}

function DemoSection({
    title,
    children,
}: {
    title: string;
    children: ReactNode;
}) {
    const id = `demo-${title.toLowerCase().replaceAll(' ', '-')}`;
    return (
        <section aria-labelledby={id} className='mt-10'>
            <h2 id={id} className='mb-4'>
                {title}
            </h2>
            <ul className='grid gap-3 sm:grid-cols-2'>{children}</ul>
        </section>
    );
}

function DemoCard({
    href,
    title,
    description,
}: {
    href: string;
    title: string;
    description: string;
}) {
    return (
        <li
            data-slot='demo-card'
            className='relative rounded-xl border border-border bg-surface p-4 transition-colors focus-within:border-tertiary hover:border-tertiary'
        >
            <Link
                href={href}
                className='font-semibold text-tertiary after:absolute after:inset-0 after:content-[""] hover:underline'
            >
                {title}
            </Link>
            <p
                data-slot='demo-card-description'
                className='mt-1 text-sm text-muted-foreground'
            >
                {description}
            </p>
        </li>
    );
}
