import { useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { Album } from '@/catalog/musicbrainz-albums';
import { MetadataDialog } from '@/app/catalog-source-menu';
import type { MetadataValues } from '@/library/metadata';
import type { CatalogRelease, EditionSelection } from '@/library/schemas';
import type { CollectionControls } from './collection-controls';
import { EditionCard } from './edition-card';
import { RenameEditionDialog, useCorrections } from './edition-corrections';
import { makeDraft } from './library-draft';
import { EditionCardSkeletons } from './release-list-skeleton';

/**
 * The Editions section of the Album page: a card for each Edition, and the
 * dialogs that their menus open.
 */
export function EditionCards({
    album,
    ownPath,
    catalogReleases,
    releaseRevision,
    editions,
    controls,
    outdatedMessage,
    heading,
}: {
    album: Album;
    ownPath: string;
    catalogReleases: CatalogRelease[];
    releaseRevision: number;
    editions: EditionSelection[];
    controls: CollectionControls;
    /** Says that a change was refused because the page was outdated, or ''. */
    outdatedMessage: string;
    heading: RefObject<HTMLHeadingElement | null>;
}) {
    const { loading, failed, busy } = controls;
    const corrections = useCorrections();
    const [showMetadata, setShowMetadata] = useState(false);
    const [metadata, setMetadata] = useState<{
        key: string;
        values: MetadataValues;
    }>({ key: '', values: {} });
    const menuTriggers = useRef(new Map<string, HTMLButtonElement>());
    const [renaming, setRenaming] = useState<string | null>(null);
    const [renameErrors, setRenameErrors] = useState<Record<string, string>>(
        {},
    );
    const [deleteErrors, setDeleteErrors] = useState<Record<string, string>>(
        {},
    );
    const renamingEdition = corrections.editions.find(
        (edition) => edition.id === renaming,
    );
    /** Null for an Album without Editions, whose card is the Unknown edition's. */
    const unknownId =
        editions.find(({ kind }) => kind === 'unknown')?.id ?? null;
    return (
        <>
            <MetadataDialog
                title='Edition metadata'
                values={metadata.values}
                open={showMetadata}
                onOpenChange={setShowMetadata}
                finalFocus={() =>
                    menuTriggers.current.get(metadata.key) ?? null
                }
            />
            <section
                className='collection-form'
                aria-label='Editions'
                aria-busy={loading || busy}
            >
                <div className='edition-section-heading'>
                    <h2 ref={heading} tabIndex={-1}>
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
                            menuTriggers.current.get(renamingEdition.id) ?? null
                        }
                    />
                )}
                {outdatedMessage && (
                    <p role='alert' className='m-0 mt-1 mb-4'>
                        {outdatedMessage}
                    </p>
                )}
                <p className='sr-only' role='status'>
                    {loading
                        ? 'Loading Editions...'
                        : !failed
                          ? 'Editions loaded.'
                          : ''}
                </p>
                {loading && <EditionCardSkeletons />}
                <div className='edition-cards' hidden={loading}>
                    {makeDraft(editions).map((item) => {
                        const { editionId } = item;
                        const key = editionId ?? 'unknown';
                        return (
                            <EditionCard
                                // The Unknown edition keeps its card, and the
                                // focus in it, when it is stored.
                                key={editionId === unknownId ? 'unknown' : key}
                                album={album}
                                item={item}
                                selected={editions.find(
                                    (entry) => entry.id === editionId,
                                )}
                                catalogReleases={catalogReleases}
                                ownPath={ownPath}
                                releaseRevision={releaseRevision}
                                controls={controls}
                                errors={
                                    editionId
                                        ? [
                                              renameErrors[editionId] ?? '',
                                              deleteErrors[editionId] ?? '',
                                          ].filter(Boolean)
                                        : []
                                }
                                menuTriggerRef={(element) => {
                                    if (element)
                                        menuTriggers.current.set(key, element);
                                    else menuTriggers.current.delete(key);
                                }}
                                onViewMetadata={(values) => {
                                    setMetadata({ key, values });
                                    setShowMetadata(true);
                                }}
                                onEditLibrary={() =>
                                    controls.openLibrary(
                                        editionId,
                                        menuTriggers.current.get(key),
                                    )
                                }
                                onRename={() => setRenaming(editionId)}
                                onRenameError={(message) =>
                                    setRenameErrors((current) => ({
                                        ...current,
                                        [key]: message,
                                    }))
                                }
                                onDeleteError={(message) =>
                                    setDeleteErrors((current) => ({
                                        ...current,
                                        [key]: message,
                                    }))
                                }
                                focusHeading={() => heading.current?.focus()}
                            />
                        );
                    })}
                </div>
            </section>
        </>
    );
}
