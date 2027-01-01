'use client';

import { Menu } from '@base-ui/react/menu';
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { CollectionAction } from '@/components/molecules/collection-action';
import type { Album } from '@/catalog/musicbrainz';
import {
    type EditionSelection,
    type CatalogRelease,
    type OwnedFormat,
} from '@/library/schemas';
import { AlbumArtwork } from '@/app/album-artwork';
import { focusAfterRetry, retryAreaProps } from '@/app/retry-focus';
import { Button } from '@/components/atoms/button';
import {
    ConfirmationDialog,
    useConfirmation,
} from '@/components/organisms/confirmation-dialog';
import { Skeleton } from '@/components/atoms/skeleton';
import { EditionCardSkeletons } from './release-list-skeleton';
import { EditionFormatLine } from './edition-labels';
import { WishHeart } from './wish-heart';
import {
    DeleteEditionMenuItem,
    EditionRenameMenuItems,
    RenameEditionDialog,
    useCorrections,
} from './edition-corrections';
import {
    metadataValuesWithFallback,
    type MetadataValues,
} from '@/library/metadata';
import {
    CatalogSourceMenu,
    MetadataDialog,
    RefreshMenuItem,
} from '@/app/catalog-source-menu';
import { ArtistCredits } from '@/components/molecules/artist-credits';
import {
    anyEditionLabel,
    wishesBelowAlbum,
    wishesBelowEdition,
} from '@/library/wishes';
import { ReleaseCollectionContext } from './release-collection-context';
import { MovedReleasesGroup } from './moved-release';
import { makeDraft, type DraftRow } from './library-draft';
import { LibraryDialog } from './library-dialog';
import { useLibraryDialog } from './use-library-dialog';
import { useLibraryDraft } from './use-library-draft';
import { useOutdatedNotice } from './use-outdated-notice';
import { useSavedSelections, type ShowOwn } from './use-saved-selections';
import { useLibraryRemoval } from './use-library-removal';
import { useReleaseChanges } from './use-release-changes';
import { useWishChanges } from './use-wish-changes';
import {
    albumRefreshMenuActions,
    editionReleases,
    musicBrainzUrl,
} from '@/app/catalog-actions';

export function EditionSelections({
    album,
    ownPath,
    catalogReleases,
    editionRevision,
    onEditionsOutdated,
    releaseRevision,
    onRefreshAlbumMetadata,
    refreshingAlbumMetadata,
    onRefreshReleases,
    refreshingReleases,
    children,
}: {
    album: Album;
    /** The path of this Album page, its way back included. */
    ownPath: string;
    catalogReleases: CatalogRelease[];
    /** Changes when Release discovery or a refresh derived the Editions again. */
    editionRevision: number;
    /** Called when the server says that the shown Editions are not current. */
    onEditionsOutdated: () => void;
    releaseRevision: number;
    onRefreshAlbumMetadata: () => void;
    refreshingAlbumMetadata: boolean;
    onRefreshReleases: () => void;
    refreshingReleases: boolean;
    /** The Releases list, whose rows act on the exact Releases. */
    children?: ReactNode;
}) {
    const { ask, dialog: question } = useConfirmation();
    const selections = useSavedSelections(album.id, editionRevision);
    const { saved, loading, error, statusUnknown } = selections;
    const { editions } = saved;
    const outdated = useOutdatedNotice({
        showCurrent: selections.showCurrent,
        onEditionsOutdated,
    });
    const draft = useLibraryDraft();
    const showOwn: ShowOwn = (data, own) => {
        selections.show(data);
        draft.takeOver(data.entries, own);
    };
    const {
        saving: savingWish,
        changeWish,
        notifySaved,
    } = useWishChanges({ album, selections, outdated, showOwn });
    const editionsHeading = useRef<HTMLHeadingElement>(null);
    const focusHeading = () => editionsHeading.current?.focus();
    const { removing, remove } = useLibraryRemoval({
        albumId: album.id,
        selections,
        outdated,
        ask,
        focusHeading,
    });
    const [showAlbumMetadata, setShowAlbumMetadata] = useState(false);
    const [showEditionMetadata, setShowEditionMetadata] = useState(false);
    const [editionMetadata, setEditionMetadata] = useState<{
        key: string;
        values: MetadataValues;
    }>({ key: '', values: {} });
    const dialog = useLibraryDialog({
        album,
        selections,
        draft,
        outdated,
        releaseRevision,
        removing: removing !== null,
        ask,
        notifySaved,
        focusHeading,
    });
    const { busy, open } = dialog;
    const albumActionsTrigger = useRef<HTMLButtonElement>(null);
    const editionMenuTriggers = useRef(new Map<string, HTMLButtonElement>());
    const corrections = useCorrections();
    const [renaming, setRenaming] = useState<string | null>(null);
    const [renameErrors, setRenameErrors] = useState<Record<string, string>>(
        {},
    );
    const renamingEdition = corrections.editions.find(
        (edition) => edition.id === renaming,
    );
    const statusArea = useRef<HTMLDivElement>(null);
    const [deleteErrors, setDeleteErrors] = useState<Record<string, string>>(
        {},
    );
    const releaseCollection = useReleaseChanges({
        album,
        ownPath,
        selections,
        draft,
        busy,
        savingWish,
        showOwn,
        notifySaved,
        openLibrary: open,
    });

    // A button that cannot work yet is not shown: a Skeleton keeps its place.
    const heroActionSkeleton = (
        <span className='album-hero-skeleton-action'>
            <Skeleton />
        </span>
    );

    function albumHeart() {
        if (loading) return heroActionSkeleton;
        const target = `${anyEditionLabel} of ${album.title}`;
        const change = (formats: OwnedFormat[] | null) =>
            changeWish({ type: 'album' }, target, formats);
        return (
            <WishHeart
                name={
                    saved.albumWishFormats
                        ? 'On Wishlist: change or remove Album wish'
                        : 'Add Album to Wishlist'
                }
                target={target}
                formats={saved.albumWishFormats}
                below={wishesBelowAlbum(saved)}
                disabled={busy || !!error}
                onSave={change}
                onRemove={() => change(null)}
            />
        );
    }

    /** The heart of an Edition's card, without `edition` while none is stored. */
    function editionHeart(name: string, edition: EditionSelection | undefined) {
        const formats = edition?.wishlistFormats ?? null;
        const change = (next: OwnedFormat[] | null) =>
            changeWish(
                {
                    type: 'edition',
                    editionId: edition?.id ?? null,
                    kind: edition?.kind ?? 'unknown',
                },
                name,
                next,
            );
        return (
            <WishHeart
                name={
                    formats
                        ? `On Wishlist: change or remove ${name} wish`
                        : `Add ${name} to Wishlist`
                }
                target={name}
                formats={formats}
                below={edition ? wishesBelowEdition(edition) : null}
                iconOnly
                disabled={loading || busy || !!error}
                onSave={change}
                onRemove={() => change(null)}
                // The card of an Edition that nothing uses any more is gone.
                onRemovedWhileOpen={() => focusHeading()}
            />
        );
    }

    /** The Library action of the Album, or of an Edition's card. */
    function libraryAction(active: boolean, edition?: DraftRow) {
        const hero = edition === undefined;
        const target = hero ? 'Album' : edition.name;
        const name = active
            ? `Remove ${target} from Library`
            : `Add ${target} to Library`;
        if (loading && hero) return heroActionSkeleton;
        return (
            <CollectionAction
                list='library'
                on={active}
                // The hero shows "In Library" when on, so its name starts with
                // that label (Label in Name). The names say what a press does,
                // so the actions are not toggles.
                name={hero && active ? `In Library: remove ${target}` : name}
                iconOnly={!hero}
                size={hero ? 'md' : 'sm'}
                wrap={hero}
                offVariant='filled'
                title={hero ? undefined : name}
                pending={
                    removing !== null &&
                    removing.editionId === (edition?.editionId ?? null)
                }
                disabled={loading || busy || savingWish || !!error}
                // A failed removal's error disables the actions until a Retry.
                focusIfDisabled={() => statusArea.current}
                onClick={() =>
                    active ? void remove(edition) : open(edition?.editionId)
                }
            />
        );
    }

    // Inside the Library dialog while that is open, so that it stays below.
    const confirmationDialog = (overDialog: boolean) => (
        <ConfirmationDialog
            {...question}
            confirmation={
                overDialog === dialog.isOpen ? question.confirmation : null
            }
            subject={album.title}
            cover={
                <AlbumArtwork
                    id={album.id}
                    title={album.title}
                    revision={releaseRevision}
                />
            }
        />
    );

    /** Null for an Album without Editions, whose card is the Unknown edition's. */
    const unknownId =
        editions.find(({ kind }) => kind === 'unknown')?.id ?? null;

    return (
        <ReleaseCollectionContext.Provider value={releaseCollection}>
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
                        {libraryAction(saved.hasLibrary)}
                        {albumHeart()}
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
                            triggerRef={albumActionsTrigger}
                        >
                            <Menu.Item
                                className='collection-menu-item'
                                aria-haspopup='dialog'
                                onClick={() => setShowAlbumMetadata(true)}
                            >
                                View metadata
                            </Menu.Item>
                            <Menu.Item
                                className='collection-menu-item'
                                disabled={
                                    loading || busy || savingWish || !!error
                                }
                                aria-haspopup='dialog'
                                aria-expanded={dialog.isOpen}
                                onClick={() =>
                                    open(undefined, albumActionsTrigger.current)
                                }
                            >
                                Manage Library
                            </Menu.Item>
                            {albumRefreshMenuActions({
                                hasMembership:
                                    saved.hasLibrary || saved.hasWishlist,
                                refreshingAlbum: refreshingAlbumMetadata,
                                refreshingReleases,
                            }).map((action) => (
                                <RefreshMenuItem
                                    key={action.action}
                                    label={action.label}
                                    refreshing={action.disabled}
                                    disabled={loading || !!error}
                                    onClick={
                                        action.action === 'metadata'
                                            ? onRefreshAlbumMetadata
                                            : onRefreshReleases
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
                open={showAlbumMetadata}
                onOpenChange={setShowAlbumMetadata}
                finalFocus={albumActionsTrigger}
                displayed={{
                    title: album.title,
                    ...(album.credits?.length
                        ? { credits: album.credits }
                        : { artist: album.artist }),
                    year: album.year,
                }}
            />
            <MetadataDialog
                title='Edition metadata'
                values={editionMetadata.values}
                open={showEditionMetadata}
                onOpenChange={setShowEditionMetadata}
                finalFocus={() =>
                    editionMenuTriggers.current.get(editionMetadata.key) ?? null
                }
            />
            <section
                className='collection-form'
                aria-label='Editions'
                aria-busy={loading || busy}
            >
                <div className='edition-section-heading'>
                    <h2 ref={editionsHeading} tabIndex={-1}>
                        Editions
                    </h2>
                </div>
                {renamingEdition && (
                    <RenameEditionDialog
                        edition={renamingEdition}
                        open
                        onOpenChange={(next) => {
                            if (!next) setRenaming(null);
                        }}
                        finalFocus={() =>
                            editionMenuTriggers.current.get(
                                renamingEdition.id,
                            ) ?? null
                        }
                    />
                )}
                {outdated.message && (
                    <p role='alert' className='m-0 mt-1 mb-4'>
                        {outdated.message}
                    </p>
                )}
                <p className='sr-only' role='status'>
                    {loading
                        ? 'Loading Editions...'
                        : !error
                          ? 'Editions loaded.'
                          : ''}
                </p>
                {loading && <EditionCardSkeletons />}
                <div className='edition-cards' hidden={loading}>
                    {makeDraft(editions).map((item) => {
                        const key = item.editionId ?? 'unknown';
                        const associatedReleases = item.editionId
                            ? editionReleases(catalogReleases, item.editionId)
                            : [];
                        const releaseFormats = [
                            ...new Set(
                                catalogReleases
                                    .filter(
                                        (entry) =>
                                            entry.editionId === item.editionId,
                                    )
                                    .flatMap((entry) => entry.formats),
                            ),
                        ];
                        const selected = editions.find(
                            (entry) => entry.id === item.editionId,
                        );
                        const made = selected?.kind === 'collector';
                        const correctable = corrections.editions.find(
                            (entry) => entry.id === item.editionId,
                        );
                        const renamed =
                            !!selected &&
                            selected.name !== selected.derivedName;
                        // Delete is offered only while nothing uses it.
                        const deletable =
                            made &&
                            !!correctable &&
                            correctable.releaseIds.length === 0 &&
                            !selected?.libraryCount &&
                            !selected?.wishlistCount;
                        const cardErrors = item.editionId
                            ? [
                                  renameErrors[item.editionId],
                                  deleteErrors[item.editionId],
                              ].filter(Boolean)
                            : [];
                        return (
                            <article
                                // The Unknown edition keeps its card, and the
                                // focus in it, when it is stored.
                                key={
                                    item.editionId === unknownId
                                        ? 'unknown'
                                        : key
                                }
                                className='edition-editor edition-card'
                            >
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
                                                Renamed by you · derived
                                                name:{' '}
                                            </span>
                                            <span className='sr-only'>
                                                Renamed by you. Derived
                                                name:{' '}
                                            </span>
                                            {selected.derivedName}
                                        </p>
                                    )}
                                    <EditionFormatLine
                                        formats={selected?.formats ?? []}
                                    />
                                    <MovedReleasesGroup
                                        moved={selected?.movedReleases ?? []}
                                        ownPath={ownPath}
                                    />
                                    {cardErrors.map((message) => (
                                        <p
                                            key={message}
                                            className='m-0'
                                            role='alert'
                                        >
                                            {message}
                                        </p>
                                    ))}
                                </div>
                                <div className='edition-actions'>
                                    {libraryAction(
                                        (selected?.libraryCount ?? 0) > 0,
                                        item,
                                    )}
                                    {editionHeart(item.name, selected)}
                                    <CatalogSourceMenu
                                        triggerRef={(
                                            element: HTMLButtonElement | null,
                                        ) => {
                                            if (element)
                                                editionMenuTriggers.current.set(
                                                    key,
                                                    element,
                                                );
                                            else
                                                editionMenuTriggers.current.delete(
                                                    key,
                                                );
                                        }}
                                        label={`${item.name} actions`}
                                        compact
                                        disabled={false}
                                        actions={associatedReleases.map(
                                            (associatedRelease) => ({
                                                label: `View ${associatedRelease.title} in MusicBrainz`,
                                                href: musicBrainzUrl(
                                                    'release',
                                                    associatedRelease.id,
                                                ),
                                            }),
                                        )}
                                    >
                                        <Menu.Item
                                            className='collection-menu-item'
                                            aria-haspopup='dialog'
                                            onClick={() => {
                                                setEditionMetadata({
                                                    key,
                                                    values: {
                                                        Name: made
                                                            ? {
                                                                  user: item.name,
                                                              }
                                                            : {
                                                                  'locally-inferred':
                                                                      selected?.derivedName ??
                                                                      item.name,
                                                                  ...(renamed
                                                                      ? {
                                                                            user: item.name,
                                                                        }
                                                                      : {}),
                                                              },
                                                        ...(releaseFormats.length
                                                            ? {
                                                                  'Associated Release formats':
                                                                      {
                                                                          'locally-inferred':
                                                                              releaseFormats,
                                                                      },
                                                              }
                                                            : {}),
                                                        ...(selected
                                                            ?.libraryFormats
                                                            ?.length
                                                            ? {
                                                                  'Library formats':
                                                                      {
                                                                          user: selected.libraryFormats,
                                                                      },
                                                              }
                                                            : {}),
                                                        ...(selected
                                                            ?.wishlistFormats
                                                            ?.length
                                                            ? {
                                                                  'Wishlist formats':
                                                                      {
                                                                          user: selected.wishlistFormats,
                                                                      },
                                                              }
                                                            : {}),
                                                    },
                                                });
                                                setShowEditionMetadata(true);
                                            }}
                                        >
                                            View metadata
                                        </Menu.Item>
                                        {correctable && (
                                            <EditionRenameMenuItems
                                                edition={correctable}
                                                onOpenDialog={() =>
                                                    setRenaming(correctable.id)
                                                }
                                                onError={(message) =>
                                                    setRenameErrors(
                                                        (current) => ({
                                                            ...current,
                                                            [correctable.id]:
                                                                message,
                                                        }),
                                                    )
                                                }
                                            />
                                        )}
                                        {correctable && deletable && (
                                            <DeleteEditionMenuItem
                                                edition={correctable}
                                                onDeleted={() => focusHeading()}
                                                onError={(message) =>
                                                    setDeleteErrors(
                                                        (current) => ({
                                                            ...current,
                                                            [correctable.id]:
                                                                message,
                                                        }),
                                                    )
                                                }
                                            />
                                        )}
                                        <Menu.Item
                                            className='collection-menu-item'
                                            disabled={
                                                loading ||
                                                busy ||
                                                savingWish ||
                                                !!error
                                            }
                                            aria-haspopup='dialog'
                                            aria-label={`Edit ${item.name} Library selections and exact Releases`}
                                            onClick={() =>
                                                open(
                                                    item.editionId,
                                                    editionMenuTriggers.current.get(
                                                        key,
                                                    ),
                                                )
                                            }
                                        >
                                            Edit Library selections
                                        </Menu.Item>
                                    </CatalogSourceMenu>
                                </div>
                            </article>
                        );
                    })}
                </div>
            </section>
            <div className='sr-only' aria-live='polite'>
                <p>
                    {saved.hasLibrary
                        ? 'In your Library'
                        : 'Not in your Library'}
                </p>
                <p>
                    {saved.hasWishlist
                        ? 'In your Wishlist'
                        : 'Not in your Wishlist'}
                </p>
            </div>
            <div
                ref={statusArea}
                {...retryAreaProps(
                    'Edition selections status',
                    Boolean(error) || selections.retried,
                )}
            >
                {!dialog.isOpen && error && (
                    <div role='alert'>
                        <p>{error}</p>
                        <Button
                            type='button'
                            variant='outline'
                            onClick={(event) => {
                                if (statusUnknown) {
                                    window.location.reload();
                                    return;
                                }
                                focusAfterRetry(
                                    event.currentTarget,
                                    statusArea.current,
                                );
                                selections.retry();
                            }}
                        >
                            {statusUnknown ? 'Reload page' : 'Retry'}
                        </Button>
                    </div>
                )}
            </div>
            <LibraryDialog
                dialog={dialog}
                draft={draft}
                selections={selections}
                releaseRevision={releaseRevision}
            >
                {confirmationDialog(true)}
            </LibraryDialog>
            {confirmationDialog(false)}
            {children}
        </ReleaseCollectionContext.Provider>
    );
}
