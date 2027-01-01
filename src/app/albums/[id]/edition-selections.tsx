'use client';

import { Dialog } from '@base-ui/react/dialog';
import { Menu } from '@base-ui/react/menu';
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { CollectionAction } from '@/components/molecules/collection-action';
import type { Album } from '@/catalog/musicbrainz';
import {
    formatLabels,
    ownedFormats,
    type EditionSelection,
    type CatalogRelease,
    type OwnedFormat,
} from '@/library/schemas';
import { AlbumArtwork } from '@/app/album-artwork';
import { focusAfterRetry, retryAreaProps } from '@/app/retry-focus';
import {
    FormatSelector,
    FormatSelectorPanel,
    formatFilterOptions,
} from '@/components/molecules/format-selector';
import { Button } from '@/components/atoms/button';
import {
    ConfirmationDialog,
    useConfirmation,
} from '@/components/organisms/confirmation-dialog';
import { Skeleton } from '@/components/atoms/skeleton';
import {
    EditionCardSkeletons,
    ReleasePickerSkeleton,
} from './release-list-skeleton';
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
import { compareReleases } from '@/library/release-order';
import { releaseBadge } from '@/library/release-groups';
import { ReleaseArtwork } from './release-artwork';
import {
    ReleaseDetailChips,
    ReleaseDetailsLine,
    ReleaseDisambiguation,
} from './release-detail-chips';
import { releaseCollectionState } from '@/library/release-collection';
import { ReleaseCollectionContext } from './release-collection-context';
import { MovedReleasesGroup, ReleaseElsewhereStrip } from './moved-release';
import { makeDraft, toggled, type DraftRow } from './library-draft';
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

const releaseFormats = formatFilterOptions(true);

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
    const { busy, open, exactReleases } = dialog;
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
    /** Why the Release cannot be chosen in the dialog, or null: another Album holds it. */
    const choiceBlocked = (releaseId: string) =>
        releaseCollectionState(saved, releaseId).blocked.library;

    const copyCount = (releaseId: string) =>
        saved.libraryReleaseCopyCounts.find(
            (entry) => entry.releaseId === releaseId,
        )?.count ?? 0;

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
    const { moving } = releaseCollection;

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
            <Dialog.Root
                open={dialog.isOpen}
                onOpenChange={(openValue) => {
                    if (!openValue) void dialog.close();
                }}
            >
                <Dialog.Portal>
                    <Dialog.Backdrop className='format-dialog-backdrop' />
                    <Dialog.Popup
                        className='format-dialog'
                        finalFocus={dialog.trigger}
                        aria-busy={busy}
                    >
                        <Dialog.Title>Library Editions</Dialog.Title>
                        <Dialog.Description className='sr-only'>
                            Select Editions and save your choices.
                        </Dialog.Description>
                        <form
                            className='collection-form'
                            aria-busy={busy}
                            onSubmit={(event) => {
                                event.preventDefault();
                                if (!moving) void dialog.save();
                            }}
                        >
                            <p className='sr-only'>
                                Digital means owned or downloaded music, not
                                streaming access alone.
                            </p>
                            {saved.libraryReleaseCopyCounts.some(
                                (entry) => entry.count > 1,
                            ) && (
                                <p>
                                    Multiple Copies of an exact Release are
                                    saved. Open Choose exact Releases to see the
                                    counts; ordinary edits preserve them.
                                </p>
                            )}
                            {dialog.rows.map(({ item, index }) => (
                                <fieldset
                                    key={item.editionId ?? 'unknown'}
                                    disabled={busy || statusUnknown}
                                    aria-describedby={
                                        error
                                            ? 'edition-selection-error'
                                            : undefined
                                    }
                                >
                                    <legend>
                                        <label className='edition-switch'>
                                            <span>{item.name}</span>
                                            <input
                                                type='checkbox'
                                                role='switch'
                                                checked={item.selected}
                                                onChange={(event) =>
                                                    draft.changeRow(
                                                        index,
                                                        () => ({
                                                            selected:
                                                                event.target
                                                                    .checked,
                                                        }),
                                                    )
                                                }
                                            />
                                        </label>
                                    </legend>
                                    <div className='sr-only'>
                                        <EditionFormatLine
                                            formats={
                                                editions.find(
                                                    (edition) =>
                                                        edition.id ===
                                                        item.editionId,
                                                )?.formats ?? []
                                            }
                                        />
                                    </div>
                                    {(editions.find(
                                        (edition) =>
                                            edition.id === item.editionId,
                                    )?.libraryCopyCount ?? 0) > 1 && (
                                        <p>
                                            Multiple unspecified-release Copies
                                            are saved for this Edition.
                                        </p>
                                    )}
                                    {(item.selected ||
                                        item.exactRelease !== null) && (
                                        <>
                                            {item.selected && (
                                                <>
                                                    {item.formats.length > 0 &&
                                                        editions.find(
                                                            (edition) =>
                                                                edition.id ===
                                                                item.editionId,
                                                        )?.wishlistFormats !=
                                                            null && (
                                                            <label>
                                                                <input
                                                                    type='checkbox'
                                                                    checked={
                                                                        item.removeWish
                                                                    }
                                                                    onChange={(
                                                                        event,
                                                                    ) =>
                                                                        draft.changeRow(
                                                                            index,
                                                                            () => ({
                                                                                removeWish:
                                                                                    event
                                                                                        .target
                                                                                        .checked,
                                                                            }),
                                                                        )
                                                                    }
                                                                />{' '}
                                                                Remove{' '}
                                                                {item.name} from
                                                                Wishlist
                                                            </label>
                                                        )}
                                                    <p className='sr-only'>
                                                        Unspecified Release:
                                                        choose at least one
                                                        owned format, or choose
                                                        exact Releases below.
                                                    </p>
                                                    <div className='format-options'>
                                                        {ownedFormats.map(
                                                            (format) => (
                                                                <label
                                                                    key={format}
                                                                >
                                                                    <input
                                                                        type='checkbox'
                                                                        checked={item.formats.includes(
                                                                            format,
                                                                        )}
                                                                        onChange={(
                                                                            event,
                                                                        ) =>
                                                                            draft.changeRow(
                                                                                index,
                                                                                (
                                                                                    row,
                                                                                ) => ({
                                                                                    formats:
                                                                                        toggled(
                                                                                            row.formats,
                                                                                            format,
                                                                                            event
                                                                                                .target
                                                                                                .checked,
                                                                                        ),
                                                                                }),
                                                                            )
                                                                        }
                                                                    />{' '}
                                                                    {
                                                                        formatLabels[
                                                                            format
                                                                        ]
                                                                    }
                                                                </label>
                                                            ),
                                                        )}
                                                    </div>
                                                </>
                                            )}
                                            <details
                                                className='release-picker'
                                                aria-busy={
                                                    exactReleases.loading ||
                                                    undefined
                                                }
                                                open={
                                                    item.exactRelease !==
                                                        null || undefined
                                                }
                                                onToggle={(event) => {
                                                    const open =
                                                        event.currentTarget
                                                            .open;
                                                    exactReleases.showPicker(
                                                        index,
                                                        open,
                                                    );
                                                }}
                                            >
                                                <summary>
                                                    Choose exact Releases
                                                </summary>
                                                <p
                                                    className='sr-only'
                                                    role='status'
                                                >
                                                    {exactReleases.loading
                                                        ? 'Loading Releases...'
                                                        : ''}
                                                </p>
                                                {exactReleases.error && (
                                                    <p role='alert'>
                                                        {exactReleases.error}{' '}
                                                        Close and reopen to
                                                        retry.
                                                    </p>
                                                )}
                                                {!exactReleases.loading &&
                                                    exactReleases.incomplete && (
                                                        <p role='status'>
                                                            Release discovery is
                                                            incomplete; more
                                                            choices may be
                                                            available.
                                                        </p>
                                                    )}
                                                <FormatSelector
                                                    className='release-picker-tabs'
                                                    options={releaseFormats}
                                                    value={item.releaseFilter}
                                                    onValueChange={(
                                                        releaseFilter,
                                                    ) =>
                                                        draft.changeRow(
                                                            index,
                                                            () => ({
                                                                releaseFilter,
                                                            }),
                                                        )
                                                    }
                                                    label='Release formats'
                                                    look='segmented'
                                                >
                                                    {(formatSelector) => (
                                                        <>
                                                            {formatSelector}
                                                            <FormatSelectorPanel
                                                                className='segmented-tabs-panel release-picker-panel'
                                                                value={
                                                                    item.releaseFilter
                                                                }
                                                            >
                                                                {exactReleases.loading && (
                                                                    <ReleasePickerSkeleton />
                                                                )}
                                                                {exactReleases.releases
                                                                    .filter(
                                                                        (
                                                                            release,
                                                                        ) =>
                                                                            release.editionId ===
                                                                            item.editionId,
                                                                    )
                                                                    .filter(
                                                                        (
                                                                            release,
                                                                        ) =>
                                                                            item.releaseFilter ===
                                                                                'all' ||
                                                                            (item.releaseFilter ===
                                                                            'unknown'
                                                                                ? release
                                                                                      .formats
                                                                                      .length ===
                                                                                  0
                                                                                : release.formats.some(
                                                                                      (
                                                                                          format,
                                                                                      ) =>
                                                                                          format ===
                                                                                          item.releaseFilter,
                                                                                  )),
                                                                    )
                                                                    .sort(
                                                                        compareReleases,
                                                                    )
                                                                    .map(
                                                                        (
                                                                            release,
                                                                        ) => (
                                                                            <div
                                                                                key={
                                                                                    release.id
                                                                                }
                                                                            >
                                                                                <div className='release-pick'>
                                                                                    {(exactReleases
                                                                                        .openPickers[
                                                                                        index
                                                                                    ] ??
                                                                                    item.exactRelease !==
                                                                                        null) ? (
                                                                                        <ReleaseArtwork
                                                                                            retryVariant='filled'
                                                                                            releaseId={
                                                                                                release.id
                                                                                            }
                                                                                            title={
                                                                                                release.title
                                                                                            }
                                                                                            revision={
                                                                                                releaseRevision
                                                                                            }
                                                                                        />
                                                                                    ) : (
                                                                                        <div />
                                                                                    )}
                                                                                    <div className='release-pick-text'>
                                                                                        <h3
                                                                                            id={`release-pick-${index}-${release.id}-title`}
                                                                                        >
                                                                                            {
                                                                                                release.title
                                                                                            }
                                                                                        </h3>
                                                                                        <ReleaseDisambiguation
                                                                                            disambiguation={releaseBadge(
                                                                                                release,
                                                                                                {
                                                                                                    name: item.name,
                                                                                                },
                                                                                            )}
                                                                                        />
                                                                                        <p
                                                                                            className='release-pick-status'
                                                                                            id={`release-pick-${index}-${release.id}-note`}
                                                                                        >
                                                                                            {saved.libraryReleaseIds.includes(
                                                                                                release.id,
                                                                                            ) && (
                                                                                                <span>
                                                                                                    Already
                                                                                                    saved
                                                                                                </span>
                                                                                            )}

                                                                                            {copyCount(
                                                                                                release.id,
                                                                                            ) >
                                                                                                1 && (
                                                                                                <span>
                                                                                                    {copyCount(
                                                                                                        release.id,
                                                                                                    )}{' '}
                                                                                                    Copies
                                                                                                    saved
                                                                                                </span>
                                                                                            )}
                                                                                        </p>
                                                                                        <ReleaseDetailsLine
                                                                                            release={
                                                                                                release
                                                                                            }
                                                                                            date={exactReleases.dates.get(
                                                                                                release.id,
                                                                                            )}
                                                                                            id={`release-pick-${index}-${release.id}-details`}
                                                                                        />
                                                                                        <span
                                                                                            className='sr-only'
                                                                                            id={`release-pick-${index}-${release.id}-formats`}
                                                                                        >
                                                                                            {release
                                                                                                .formats
                                                                                                .length >
                                                                                            0
                                                                                                ? `${release.formats.length > 1 ? 'Formats' : 'Format'}: ${release.formats
                                                                                                      .map(
                                                                                                          (
                                                                                                              format,
                                                                                                          ) =>
                                                                                                              formatLabels[
                                                                                                                  format
                                                                                                              ],
                                                                                                      )
                                                                                                      .join(
                                                                                                          ', ',
                                                                                                      )}`
                                                                                                : 'Unknown format'}
                                                                                        </span>
                                                                                    </div>
                                                                                    <input
                                                                                        aria-labelledby={`release-pick-${index}-${release.id}-title release-pick-${index}-${release.id}-formats release-pick-${index}-${release.id}-note release-pick-${index}-${release.id}-details`}
                                                                                        type='checkbox'
                                                                                        id={`release-pick-${index}-${release.id}-choice`}
                                                                                        disabled={
                                                                                            choiceBlocked(
                                                                                                release.id,
                                                                                            ) !==
                                                                                                null &&
                                                                                            !item.releaseIds.includes(
                                                                                                release.id,
                                                                                            )
                                                                                        }
                                                                                        ref={
                                                                                            release.id ===
                                                                                            item.exactRelease
                                                                                                ? dialog.exactReleaseChoice
                                                                                                : undefined
                                                                                        }
                                                                                        checked={
                                                                                            item.releaseIds.includes(
                                                                                                release.id,
                                                                                            ) ||
                                                                                            (saved.libraryReleaseIds.includes(
                                                                                                release.id,
                                                                                            ) &&
                                                                                                !draft.removedReleaseIds.includes(
                                                                                                    release.id,
                                                                                                ))
                                                                                        }
                                                                                        onChange={(
                                                                                            event,
                                                                                        ) => {
                                                                                            const checked =
                                                                                                event
                                                                                                    .target
                                                                                                    .checked;
                                                                                            if (
                                                                                                saved.libraryReleaseIds.includes(
                                                                                                    release.id,
                                                                                                )
                                                                                            ) {
                                                                                                draft.keepRelease(
                                                                                                    release.id,
                                                                                                    checked,
                                                                                                );
                                                                                                return;
                                                                                            }
                                                                                            draft.changeRow(
                                                                                                index,
                                                                                                (
                                                                                                    row,
                                                                                                ) => ({
                                                                                                    releaseIds:
                                                                                                        toggled(
                                                                                                            row.releaseIds,
                                                                                                            release.id,
                                                                                                            checked,
                                                                                                        ),
                                                                                                    removeWishReleaseIds:
                                                                                                        checked
                                                                                                            ? row.removeWishReleaseIds
                                                                                                            : toggled(
                                                                                                                  row.removeWishReleaseIds,
                                                                                                                  release.id,
                                                                                                                  false,
                                                                                                              ),
                                                                                                }),
                                                                                            );
                                                                                        }}
                                                                                    />
                                                                                    <ReleaseDetailChips
                                                                                        release={
                                                                                            release
                                                                                        }
                                                                                        hideUnknown
                                                                                    />
                                                                                    <div className='release-pick-elsewhere'>
                                                                                        <ReleaseElsewhereStrip
                                                                                            release={
                                                                                                release
                                                                                            }
                                                                                            buttonVariant='filled'
                                                                                            focusAfterMove={() => {
                                                                                                const choice =
                                                                                                    document.getElementById(
                                                                                                        `release-pick-${index}-${release.id}-choice`,
                                                                                                    );
                                                                                                return choice?.matches(
                                                                                                    ':disabled',
                                                                                                )
                                                                                                    ? choice
                                                                                                          .closest(
                                                                                                              'details',
                                                                                                          )
                                                                                                          ?.querySelector(
                                                                                                              'summary',
                                                                                                          )
                                                                                                    : choice;
                                                                                            }}
                                                                                            onNavigate={
                                                                                                dialog.leave
                                                                                            }
                                                                                        />
                                                                                    </div>
                                                                                </div>
                                                                                {saved.wishlistReleaseIds.includes(
                                                                                    release.id,
                                                                                ) &&
                                                                                    !draft.removedReleaseIds.includes(
                                                                                        release.id,
                                                                                    ) &&
                                                                                    saved.libraryReleaseIds.includes(
                                                                                        release.id,
                                                                                    ) && (
                                                                                        <label>
                                                                                            <input
                                                                                                type='checkbox'
                                                                                                checked={item.removeWishReleaseIds.includes(
                                                                                                    release.id,
                                                                                                )}
                                                                                                onChange={(
                                                                                                    event,
                                                                                                ) => {
                                                                                                    const checked =
                                                                                                        event
                                                                                                            .target
                                                                                                            .checked;
                                                                                                    draft.changeRow(
                                                                                                        index,
                                                                                                        (
                                                                                                            row,
                                                                                                        ) => ({
                                                                                                            removeWishReleaseIds:
                                                                                                                toggled(
                                                                                                                    row.removeWishReleaseIds,
                                                                                                                    release.id,
                                                                                                                    checked,
                                                                                                                ),
                                                                                                        }),
                                                                                                    );
                                                                                                }}
                                                                                            />{' '}
                                                                                            Remove{' '}
                                                                                            {
                                                                                                release.title
                                                                                            }{' '}
                                                                                            from
                                                                                            Wishlist
                                                                                        </label>
                                                                                    )}
                                                                            </div>
                                                                        ),
                                                                    )}
                                                            </FormatSelectorPanel>
                                                        </>
                                                    )}
                                                </FormatSelector>
                                            </details>
                                            {item.selected &&
                                                item.releaseIds.length > 0 && (
                                                    <label>
                                                        <input
                                                            type='checkbox'
                                                            checked={
                                                                item.includeUnspecified
                                                            }
                                                            onChange={(event) =>
                                                                draft.changeRow(
                                                                    index,
                                                                    () => ({
                                                                        includeUnspecified:
                                                                            event
                                                                                .target
                                                                                .checked,
                                                                    }),
                                                                )
                                                            }
                                                        />{' '}
                                                        Also add an unspecified
                                                        Release
                                                    </label>
                                                )}
                                        </>
                                    )}
                                </fieldset>
                            ))}
                            {error && (
                                <p id='edition-selection-error' role='alert'>
                                    {error}
                                </p>
                            )}
                            {statusUnknown && (
                                <Button
                                    type='button'
                                    variant='filled'
                                    onClick={() => window.location.reload()}
                                >
                                    Reload page
                                </Button>
                            )}
                            {busy && (
                                <p className='sr-only' role='status'>
                                    Saving selections...
                                </p>
                            )}
                            <div className='dialog-actions'>
                                <Button
                                    type='submit'
                                    pending={busy}
                                    disabled={statusUnknown || moving !== null}
                                    // Keeps the focus after a save that could
                                    // not be confirmed.
                                    focusableWhenDisabled
                                >
                                    Save selections
                                </Button>
                                <Button
                                    type='button'
                                    variant='filled'
                                    disabled={busy}
                                    onClick={() => void dialog.close()}
                                >
                                    Close
                                </Button>
                            </div>
                        </form>
                        {confirmationDialog(true)}
                    </Dialog.Popup>
                </Dialog.Portal>
            </Dialog.Root>
            {confirmationDialog(false)}
            {children}
        </ReleaseCollectionContext.Provider>
    );
}
