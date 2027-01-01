'use client';

import { useRef } from 'react';
import type { ReactNode } from 'react';
import type { Album } from '@/catalog/musicbrainz-albums';
import type { CatalogRelease } from '@/library/schemas';
import { AlbumArtwork } from '@/app/album-artwork';
import { focusAfterRetry, retryAreaProps } from '@/app/retry-focus';
import { Button } from '@/components/atoms/button';
import {
    ConfirmationDialog,
    useConfirmation,
} from '@/components/organisms/confirmation-dialog';
import { ReleaseCollectionContext } from './release-collection-context';
import { AlbumHero, type AlbumRefreshes } from './album-hero';
import type { CollectionControls } from './collection-controls';
import { EditionCards } from './edition-cards';
import { LibraryDialog } from './library-dialog';
import { useLibraryDialog } from './use-library-dialog';
import { useLibraryDraft } from './use-library-draft';
import { useOutdatedNotice } from './use-outdated-notice';
import { useSavedSelections, type ShowOwn } from './use-saved-selections';
import { useLibraryRemoval } from './use-library-removal';
import { useReleaseChanges } from './use-release-changes';
import { useWishChanges } from './use-wish-changes';

/**
 * The Album page around its Releases list: the Album, its Editions and the
 * Library dialog. It puts the parts together: the hooks hold the saved
 * selections, the draft and the changes, and the components show them.
 */
export function EditionSelections({
    album,
    ownPath,
    catalogReleases,
    editionRevision,
    onEditionsOutdated,
    releaseRevision,
    children,
    ...refreshes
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
    /** The Releases list, whose rows act on the exact Releases. */
    children?: ReactNode;
} & AlbumRefreshes) {
    const { ask, dialog: question } = useConfirmation();
    const selections = useSavedSelections(album.id, editionRevision);
    const { saved, loading, error, statusUnknown } = selections;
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
    const statusArea = useRef<HTMLDivElement>(null);
    const releaseCollection = useReleaseChanges({
        album,
        ownPath,
        selections,
        draft,
        busy: dialog.busy,
        savingWish,
        showOwn,
        notifySaved,
        openLibrary: dialog.open,
    });

    const controls: CollectionControls = {
        loading,
        failed: !!error,
        busy: dialog.busy,
        savingWish,
        removing,
        openLibrary: dialog.open,
        removeFromLibrary: remove,
        changeWish,
        errorArea: () => statusArea.current,
    };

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

    return (
        <ReleaseCollectionContext.Provider value={releaseCollection}>
            <AlbumHero
                album={album}
                ownPath={ownPath}
                releaseRevision={releaseRevision}
                saved={saved}
                controls={controls}
                libraryOpen={dialog.isOpen}
                refreshes={refreshes}
            />
            <EditionCards
                album={album}
                ownPath={ownPath}
                catalogReleases={catalogReleases}
                releaseRevision={releaseRevision}
                editions={saved.editions}
                controls={controls}
                outdatedMessage={outdated.message}
                heading={editionsHeading}
            />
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
