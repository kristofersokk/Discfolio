import type { ReactNode } from 'react';
import type { ArtistDescription } from '@/catalog/artist-description';
import type { Artist } from '@/catalog/musicbrainz-artists';
import { ArtistImage } from '@/app/artist-image';
import { musicBrainzUrl } from '@/app/catalog-actions';
import { CatalogSourceMenu } from '@/app/catalog-source-menu';
import { Skeleton } from '@/components/atoms/skeleton';
import {
    ArtistDescriptionSkeleton,
    ArtistDescriptionText,
} from './artist-description';

/**
 * The Artist's image, name, menu, details and description. An Artist that was not loaded
 * can be known by name from saved Albums; one without a name has no card once
 * the loading has ended.
 */
export function ArtistCard({
    id,
    artist,
    savedName,
    loading,
    description,
    descriptionPending,
    imageLook,
    children,
}: {
    id: string;
    artist: Artist | null;
    /** The Artist's name on saved Albums. */
    savedName: string | undefined;
    /** Whether an Artist that is not here yet may still come. */
    loading: boolean;
    description: ArtistDescription | null | undefined;
    /** Whether a description that is not known yet may come soon. */
    descriptionPending: boolean;
    /** Another number looks again for a missing image. */
    imageLook: number;
    /** The menu's items for the discography. */
    children: ReactNode;
}) {
    const name = artist?.name ?? savedName;
    const waiting = loading && !artist;
    if (!name && !waiting) return null;
    const details = [artist?.disambiguation, artist?.type, artist?.country]
        .filter(Boolean)
        .join(' · ');
    return (
        <section
            className='album-hero artist-card'
            aria-label='Artist details'
            aria-busy={waiting || descriptionPending}
        >
            {name ? (
                <ArtistImage id={id} name={name} look={imageLook} />
            ) : (
                <div className='artist-image'>
                    <div className='artist-portrait-loading'>
                        <Skeleton className='artist-portrait-skeleton' />
                    </div>
                </div>
            )}
            <div className='album-hero-content'>
                {name ? (
                    <div className='artist-heading'>
                        <h1>{name}</h1>
                        <ArtistMenu artist={artist} name={name}>
                            {children}
                        </ArtistMenu>
                    </div>
                ) : (
                    <div className='artist-name-skeleton'>
                        <Skeleton />
                    </div>
                )}
                {details && <p className='artist-details muted'>{details}</p>}
                {waiting && (
                    <div className='artist-details artist-details-skeleton'>
                        <Skeleton />
                    </div>
                )}
                {description ? (
                    <ArtistDescriptionText
                        key={id}
                        artistId={id}
                        description={description}
                    />
                ) : (
                    (waiting || descriptionPending) && (
                        <ArtistDescriptionSkeleton />
                    )
                )}
            </div>
        </section>
    );
}

function ArtistMenu({
    artist,
    name,
    children,
}: {
    artist: Artist | null;
    name: string;
    children: ReactNode;
}) {
    return (
        <CatalogSourceMenu
            label={`Artist actions for ${name}`}
            metadata={{
                title: 'Artist metadata',
                values: artist
                    ? {
                          Name: { musicbrainz: artist.name },
                          ...(artist.disambiguation && {
                              Disambiguation: {
                                  musicbrainz: artist.disambiguation,
                              },
                          }),
                          ...(artist.type && {
                              Type: { musicbrainz: artist.type },
                          }),
                          ...(artist.country && {
                              Country: { musicbrainz: artist.country },
                          }),
                      }
                    : { Name: { unknown: name } },
            }}
            actions={
                artist
                    ? [
                          {
                              label: 'View Artist in MusicBrainz',
                              href: musicBrainzUrl('artist', artist.id),
                          },
                      ]
                    : []
            }
        >
            {children}
        </CatalogSourceMenu>
    );
}
