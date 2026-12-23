'use client';

import type { CatalogRelease, Edition } from '@/library/schemas';
import { releaseBadge } from '@/library/release-groups';
import { releaseRegionName } from '@/library/release-region';
import { releaseFormatTextDetails } from '@/library/release-presentation';
import { musicBrainzUrl } from '@/app/catalog-actions';
import { CatalogSourceMenu } from '@/app/catalog-source-menu';
import {
    getDisplayedMetadataEntry,
    metadataValuesWithFallback,
    releaseDetailValues,
} from '@/library/metadata';
import { ReleaseArtwork } from './release-artwork';
import {
    ReleaseCollectionButtons,
    ReleaseCollectionMarks,
    ReleaseCollectionMenuItems,
} from './release-collection-actions';
import { useReleaseCollection } from './release-collection-context';
import { ReleaseMoveMenuItems } from './edition-corrections';
import {
    ReleaseDetailChips,
    ReleaseDisambiguation,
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
function releaseCardDetails(release: CatalogRelease) {
    const values = release.metadataValues ?? {};
    const notesValue = getDisplayedMetadataEntry(values, 'notes')?.value;
    return {
        ...releaseFormatTextDetails(release.formatDescriptions),
        notes: typeof notesValue === 'string' ? notesValue : null,
    };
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
 * Release menu, metadata line, detail chips, errors and notes.
 */
export function ReleaseRow({
    release,
    edition,
    date,
    menuTriggerRef,
    menuTrigger,
    moveError,
    onMove,
    onMoveError,
}: {
    release: CatalogRelease;
    /** The Edition whose group shows the Release, for its badge. */
    edition: Edition | null;
    /** The Release's date as its group shows it, if shortened. */
    date: string | undefined;
    menuTriggerRef: (element: HTMLButtonElement | null) => void;
    menuTrigger: () => HTMLElement | null;
    moveError: string | undefined;
    onMove: () => void;
    onMoveError: (message: string) => void;
}) {
    const collection = useReleaseCollection();
    const details = releaseCardDetails(release);
    return (
        <article className='release-row' role='listitem'>
            <ReleaseArtwork releaseId={release.id} title={release.title} />
            <div className='release-row-content'>
                <div className='release-row-heading'>
                    <h4>{release.title}</h4>
                    <ReleaseCollectionMarks release={release} />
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
                                        release.classifications.map(
                                            ({ name, appliesTo }) =>
                                                `${name} (${appliesTo})`,
                                        ),
                                    formatDescriptions: details.descriptions,
                                    notes: details.notes,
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
                                classifications: release.classifications.map(
                                    ({ name, appliesTo }) =>
                                        `${name} (${appliesTo})`,
                                ),
                                formatDescriptions: details.descriptions,
                                notes: details.notes,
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
                        <ReleaseCollectionMenuItems
                            release={release}
                            trigger={menuTrigger}
                        />
                        <ReleaseMoveMenuItems
                            releaseId={release.id}
                            title={release.title}
                            onOpenDialog={onMove}
                            onError={onMoveError}
                        />
                    </CatalogSourceMenu>
                </div>
                <ReleaseDisambiguation
                    disambiguation={releaseBadge(release, edition)}
                />
                <p className='muted'>
                    {release.status}
                    {release.status &&
                        (release.country || release.date) &&
                        ' · '}
                    {release.country && releaseRegionName(release.country)}
                    {release.country && release.date && ' · '}
                    {release.date && (
                        <time dateTime={release.date} title={release.date}>
                            {date ?? release.date}
                        </time>
                    )}
                    {!release.status &&
                        !release.country &&
                        !release.date &&
                        'Catalog release'}
                </p>
                <ReleaseDetailChips release={release} />
                {collection.errors[release.id] && (
                    <p role='alert'>{collection.errors[release.id]}</p>
                )}
                {moveError && <p role='alert'>{moveError}</p>}
                {details.descriptions.map((description, index) => (
                    <p className='muted' key={`${index}-${description}`}>
                        MusicBrainz format: {description}
                    </p>
                ))}
                {details.notes && <ReleaseNotes notes={details.notes} />}
            </div>
        </article>
    );
}
