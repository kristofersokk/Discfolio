'use client';

import type { CatalogRelease, Edition } from '@/library/schemas';
import { releaseBadge } from '@/library/release-groups';
import { releaseClassificationNames } from '@/library/release-presentation';
import { musicBrainzUrl } from '@/app/catalog-actions';
import { CatalogSourceMenu } from '@/app/catalog-source-menu';
import {
    getDisplayedMetadataEntry,
    metadataValuesWithFallback,
    releaseDetailValues,
} from '@/library/metadata';
import { ReleaseArtwork } from './release-artwork';
import { ReleaseCollectionButtons } from './release-collection-actions';
import { useReleaseCollection } from './release-collection-context';
import { ReleaseElsewhereStrip } from './moved-release';
import { ReleaseMoveMenuItems } from './edition-corrections';
import {
    ReleaseDetailChips,
    ReleaseDetailsLine,
    ReleaseDisambiguation,
    ReleaseMovedNote,
} from './release-detail-chips';

// Shown as unknown in the metadata table while no source has them. A Release
// without a disambiguation has none, so it is left out.
const expectedReleaseFields = [
    'status',
    'discs',
    'trackCount',
    'packaging',
    'barcode',
    'labels',
    'releaseEvents',
    'quality',
] as const;

const releaseNotesPreviewLength = 220;
function releaseNotes(release: CatalogRelease) {
    const values = release.metadataValues ?? {};
    const value = getDisplayedMetadataEntry(values, 'notes')?.value;
    return typeof value === 'string' ? value : null;
}

function ReleaseNotes({ notes }: { notes: string }) {
    if (notes.length <= releaseNotesPreviewLength)
        return <p className='muted'>{notes}</p>;
    return (
        <details className='release-notes'>
            <summary>
                <span>{notes.slice(0, releaseNotesPreviewLength)}…</span>
                <span className='muted'>Show full notes</span>
            </summary>
            <p>{notes}</p>
        </details>
    );
}

/**
 * One Release in the Releases list: its cover, title, collection actions and
 * Release menu, metadata line, note that the collector moved it, detail chips,
 * strip that another Album holds it, errors and notes.
 */
export function ReleaseRow({
    release,
    edition,
    date,
    menuTriggerRef,
    menuTrigger,
    moveError,
    onMove,
    onMoveUndone,
    onMoveError,
    artworkRevision,
}: {
    release: CatalogRelease;
    /** The Edition whose group shows the Release, for its badge and moved note. */
    edition: Edition | null;
    /** The Release's date as its group shows it, if shortened. */
    date: string | undefined;
    menuTriggerRef: (element: HTMLButtonElement | null) => void;
    menuTrigger: () => HTMLElement | null;
    moveError: string | undefined;
    onMove: () => void;
    onMoveUndone: () => void;
    onMoveError: (message: string) => void;
    artworkRevision: number;
}) {
    const collection = useReleaseCollection();
    const notes = releaseNotes(release);
    return (
        <article className='release-row' role='listitem'>
            <ReleaseArtwork
                releaseId={release.id}
                title={release.title}
                revision={artworkRevision}
            />
            <div className='release-row-content'>
                <div className='release-row-heading'>
                    <h4>{release.title}</h4>
                    <div className='release-row-actions'>
                        <ReleaseCollectionButtons release={release} />
                        <CatalogSourceMenu
                            triggerRef={menuTriggerRef}
                            label={`Release actions for ${release.title}`}
                            compact
                            metadata={{
                                title: 'Release metadata',
                                values: metadataValuesWithFallback(
                                    release.metadataValues,
                                    release.metadataSources,
                                    {
                                        title: release.title,
                                        status: release.status,
                                        date: release.date,
                                        country: release.country,
                                        formats: release.formats,
                                        vinylSizes: release.vinylSizes,
                                        vinylCount: release.vinylCount,
                                        lpCount: release.lpCount,
                                        classifications:
                                            releaseClassificationNames(release),
                                        formatDescriptions:
                                            release.formatDescriptions,
                                        notes,
                                        ...releaseDetailValues(release),
                                    },
                                ),
                                displayed: {
                                    title: release.title,
                                    status: release.status,
                                    date: release.date,
                                    country: release.country,
                                    formats: release.formats,
                                    vinylSizes: release.vinylSizes,
                                    vinylCount:
                                        release.mediaKnown &&
                                        release.lpCount === null
                                            ? release.vinylCount
                                            : undefined,
                                    lpCount: release.mediaKnown
                                        ? release.lpCount
                                        : undefined,
                                    classifications:
                                        releaseClassificationNames(release),
                                    formatDescriptions:
                                        release.formatDescriptions,
                                    notes,
                                    ...releaseDetailValues(release),
                                },
                                expected: expectedReleaseFields,
                            }}
                            actions={
                                release.sourceIds?.musicbrainz
                                    ? [
                                          {
                                              label: 'View in MusicBrainz',
                                              accessibleLabel: `View ${release.title} in MusicBrainz`,
                                              href: musicBrainzUrl(
                                                  'release',
                                                  release.sourceIds.musicbrainz,
                                              ),
                                          },
                                      ]
                                    : []
                            }
                        >
                            <ReleaseMoveMenuItems
                                releaseId={release.id}
                                title={release.title}
                                onOpenDialog={onMove}
                                onUndone={onMoveUndone}
                                onError={onMoveError}
                            />
                        </CatalogSourceMenu>
                        <ReleaseCollectionButtons release={release} iconOnly />
                    </div>
                </div>
                <div className='release-row-facts'>
                    <ReleaseDisambiguation
                        disambiguation={releaseBadge(release, edition)}
                    />
                    <ReleaseDetailsLine release={release} date={date} />
                    {edition && release.editionMoved && <ReleaseMovedNote />}
                </div>
                <ReleaseDetailChips release={release} />
                <ReleaseElsewhereStrip
                    release={release}
                    buttonVariant='outline'
                    focusAfterMove={menuTrigger}
                />
                {collection.errors[release.id] && (
                    <p role='alert'>{collection.errors[release.id]}</p>
                )}
                {moveError && <p role='alert'>{moveError}</p>}
                {notes && <ReleaseNotes notes={notes} />}
            </div>
        </article>
    );
}
