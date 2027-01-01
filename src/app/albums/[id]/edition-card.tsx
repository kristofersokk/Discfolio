import { Menu } from '@base-ui/react/menu';
import type { Album } from '@/catalog/musicbrainz-albums';
import { AlbumArtwork } from '@/app/album-artwork';
import { editionReleases, musicBrainzUrl } from '@/app/catalog-actions';
import { CatalogSourceMenu } from '@/app/catalog-source-menu';
import type { MetadataValues } from '@/library/metadata';
import type { CatalogRelease, EditionSelection } from '@/library/schemas';
import {
    EditionHeart,
    LibraryAction,
    libraryDisabled,
    type CardEdition,
    type CollectionControls,
} from './collection-controls';
import {
    DeleteEditionMenuItem,
    EditionRenameMenuItems,
    useCorrections,
} from './edition-corrections';
import { EditionFormatLine } from './edition-labels';
import { MovedReleasesGroup } from './moved-release';

const isMade = (edition: EditionSelection | undefined) =>
    edition?.kind === 'collector';
const isRenamed = (edition: EditionSelection | undefined) =>
    !!edition && edition.name !== edition.derivedName;

/** What "View metadata" shows of an Edition. */
function editionMetadata(
    item: CardEdition,
    selected: EditionSelection | undefined,
    catalogReleases: CatalogRelease[],
): MetadataValues {
    const releaseFormats = [
        ...new Set(
            catalogReleases
                .filter((entry) => entry.editionId === item.editionId)
                .flatMap((entry) => entry.formats),
        ),
    ];
    return {
        Name: isMade(selected)
            ? {
                  user: item.name,
              }
            : {
                  'locally-inferred': selected?.derivedName ?? item.name,
                  ...(isRenamed(selected)
                      ? {
                            user: item.name,
                        }
                      : {}),
              },
        ...(releaseFormats.length
            ? {
                  'Associated Release formats': {
                      'locally-inferred': releaseFormats,
                  },
              }
            : {}),
        ...(selected?.libraryFormats?.length
            ? {
                  'Library formats': {
                      user: selected.libraryFormats,
                  },
              }
            : {}),
        ...(selected?.wishlistFormats?.length
            ? {
                  'Wishlist formats': {
                      user: selected.wishlistFormats,
                  },
              }
            : {}),
    };
}

/** An Edition on the Album page, with its collection actions and its menu. */
export function EditionCard({
    album,
    item,
    selected,
    catalogReleases,
    ownPath,
    releaseRevision,
    controls,
    errors,
    menuTriggerRef,
    onViewMetadata,
    onEditLibrary,
    onRename,
    onRenameError,
    onDeleteError,
    focusHeading,
}: {
    album: Album;
    item: CardEdition;
    /** The Edition as it is saved; undefined while none is stored. */
    selected: EditionSelection | undefined;
    catalogReleases: CatalogRelease[];
    ownPath: string;
    releaseRevision: number;
    controls: CollectionControls;
    /** Why corrections of the Edition failed. */
    errors: string[];
    menuTriggerRef: (element: HTMLButtonElement | null) => void;
    onViewMetadata: (values: MetadataValues) => void;
    onEditLibrary: () => void;
    /** Opens the dialog that renames the Edition. */
    onRename: () => void;
    onRenameError: (message: string) => void;
    onDeleteError: (message: string) => void;
    /** Focuses the heading of the Editions. */
    focusHeading: () => void;
}) {
    const corrections = useCorrections();
    const associatedReleases = item.editionId
        ? editionReleases(catalogReleases, item.editionId)
        : [];
    const made = isMade(selected);
    const correctable = corrections.editions.find(
        (entry) => entry.id === item.editionId,
    );
    const renamed = isRenamed(selected);
    // Delete is offered only while nothing uses it.
    const deletable =
        made &&
        !!correctable &&
        correctable.releaseIds.length === 0 &&
        !selected?.libraryCount &&
        !selected?.wishlistCount;
    return (
        <article className='edition-editor edition-card'>
            <AlbumArtwork
                id={album.id}
                title={item.name}
                edition={item.editionId ?? undefined}
                revision={releaseRevision}
            />
            <div className='edition-card-text flex flex-col gap-1'>
                <h3>{item.name}</h3>
                {made && (
                    <p className='m-0 text-sm text-muted-foreground'>
                        Made by you
                    </p>
                )}
                {renamed && (
                    <p className='m-0 text-sm text-muted-foreground'>
                        <span aria-hidden='true'>
                            Renamed by you · derived name:{' '}
                        </span>
                        <span className='sr-only'>
                            Renamed by you. Derived name:{' '}
                        </span>
                        {selected?.derivedName}
                    </p>
                )}
                <EditionFormatLine formats={selected?.formats ?? []} />
                <MovedReleasesGroup
                    moved={selected?.movedReleases ?? []}
                    ownPath={ownPath}
                />
                {errors.map((message) => (
                    <p key={message} className='m-0' role='alert'>
                        {message}
                    </p>
                ))}
            </div>
            <div className='edition-actions'>
                <LibraryAction
                    active={(selected?.libraryCount ?? 0) > 0}
                    edition={item}
                    controls={controls}
                />
                <EditionHeart
                    name={item.name}
                    edition={selected}
                    controls={controls}
                    focusHeading={focusHeading}
                />
                <CatalogSourceMenu
                    triggerRef={menuTriggerRef}
                    label={`${item.name} actions`}
                    compact
                    disabled={false}
                    actions={associatedReleases.map((associatedRelease) => ({
                        label: `View ${associatedRelease.title} in MusicBrainz`,
                        href: musicBrainzUrl('release', associatedRelease.id),
                    }))}
                >
                    <Menu.Item
                        className='collection-menu-item'
                        aria-haspopup='dialog'
                        onClick={() =>
                            onViewMetadata(
                                editionMetadata(
                                    item,
                                    selected,
                                    catalogReleases,
                                ),
                            )
                        }
                    >
                        View metadata
                    </Menu.Item>
                    {correctable && (
                        <EditionRenameMenuItems
                            edition={correctable}
                            onOpenDialog={onRename}
                            onError={onRenameError}
                        />
                    )}
                    {correctable && deletable && (
                        <DeleteEditionMenuItem
                            edition={correctable}
                            onDeleted={focusHeading}
                            onError={onDeleteError}
                        />
                    )}
                    <Menu.Item
                        className='collection-menu-item'
                        disabled={libraryDisabled(controls)}
                        aria-haspopup='dialog'
                        aria-label={`Edit ${item.name} Library selections and exact Releases`}
                        onClick={onEditLibrary}
                    >
                        Edit Library selections
                    </Menu.Item>
                </CatalogSourceMenu>
            </div>
        </article>
    );
}
