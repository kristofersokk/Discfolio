import { Menu } from '@base-ui/react/menu';
import { useRef, useState } from 'react';
import type { Album } from '@/catalog/musicbrainz-albums';
import { AlbumArtwork } from '@/app/album-artwork';
import { albumRefreshMenuActions, musicBrainzUrl } from '@/app/catalog-actions';
import {
    CatalogSourceMenu,
    MetadataDialog,
    RefreshMenuItem,
} from '@/app/catalog-source-menu';
import { ArtistCredits } from '@/components/molecules/artist-credits';
import { metadataValuesWithFallback } from '@/library/metadata';
import {
    AlbumHeart,
    LibraryAction,
    libraryDisabled,
    type CollectionControls,
} from './collection-controls';
import type { Selections } from './selection-requests';

/** The Album's refreshes from MusicBrainz, and whether they are running. */
export type AlbumRefreshes = {
    onRefreshAlbumMetadata: () => void;
    refreshingAlbumMetadata: boolean;
    onRefreshReleases: () => void;
    refreshingReleases: boolean;
};

/** The top of the Album page: the Album, its collection actions and its menu. */
export function AlbumHero({
    album,
    ownPath,
    releaseRevision,
    saved,
    controls,
    libraryOpen,
    refreshes,
}: {
    album: Album;
    ownPath: string;
    releaseRevision: number;
    saved: Selections;
    controls: CollectionControls;
    /** Whether the Library dialog is open. */
    libraryOpen: boolean;
    refreshes: AlbumRefreshes;
}) {
    const [showMetadata, setShowMetadata] = useState(false);
    const actionsTrigger = useRef<HTMLButtonElement>(null);
    return (
        <>
            <section className='album-hero' aria-label='Album details'>
                <AlbumArtwork
                    id={album.id}
                    title={album.title}
                    transition
                    revision={releaseRevision}
                />
                <div className='album-hero-content'>
                    <h1>{album.title}</h1>
                    <p className='muted' data-slot='album-artist'>
                        <ArtistCredits
                            credits={album.credits}
                            fallback={album.artist}
                            year={album.year}
                            ownPath={ownPath}
                        />
                    </p>
                    <div className='album-hero-actions'>
                        <LibraryAction
                            active={saved.hasLibrary}
                            controls={controls}
                        />
                        <AlbumHeart
                            title={album.title}
                            saved={saved}
                            controls={controls}
                        />
                        <CatalogSourceMenu
                            label='Album actions'
                            actions={[
                                {
                                    label: 'View Album in MusicBrainz',
                                    href: musicBrainzUrl(
                                        'release-group',
                                        album.id,
                                    ),
                                },
                            ]}
                            triggerRef={actionsTrigger}
                        >
                            <Menu.Item
                                className='collection-menu-item'
                                aria-haspopup='dialog'
                                onClick={() => setShowMetadata(true)}
                            >
                                View metadata
                            </Menu.Item>
                            <Menu.Item
                                className='collection-menu-item'
                                disabled={libraryDisabled(controls)}
                                aria-haspopup='dialog'
                                aria-expanded={libraryOpen}
                                onClick={() =>
                                    controls.openLibrary(
                                        undefined,
                                        actionsTrigger.current,
                                    )
                                }
                            >
                                Manage Library
                            </Menu.Item>
                            {albumRefreshMenuActions({
                                hasMembership:
                                    saved.hasLibrary || saved.hasWishlist,
                                refreshingAlbum:
                                    refreshes.refreshingAlbumMetadata,
                                refreshingReleases:
                                    refreshes.refreshingReleases,
                            }).map((action) => (
                                <RefreshMenuItem
                                    key={action.action}
                                    label={action.label}
                                    refreshing={action.disabled}
                                    disabled={
                                        controls.loading || controls.failed
                                    }
                                    onClick={
                                        action.action === 'metadata'
                                            ? refreshes.onRefreshAlbumMetadata
                                            : refreshes.onRefreshReleases
                                    }
                                />
                            ))}
                        </CatalogSourceMenu>
                    </div>
                </div>
            </section>
            <MetadataDialog
                title='Album metadata'
                values={metadataValuesWithFallback(
                    album.metadataValues,
                    album.metadataSources,
                    {
                        title: album.title,
                        artist: album.artist,
                        year: album.year,
                        credits: album.credits,
                    },
                )}
                open={showMetadata}
                onOpenChange={setShowMetadata}
                finalFocus={actionsTrigger}
                displayed={{
                    title: album.title,
                    ...(album.credits?.length
                        ? { credits: album.credits }
                        : { artist: album.artist }),
                    year: album.year,
                }}
            />
        </>
    );
}
