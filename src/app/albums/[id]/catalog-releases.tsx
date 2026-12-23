'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
    catalogReleasePageSchema,
    formatLabels,
    type CatalogRelease,
    type Edition,
} from '@/library/schemas';
import { readLibraryResponse } from '@/app/library-response';
import { useListAnimation } from '@/app/list-animation';
import { filterAndSortReleases } from '@/library/release-order';
import {
    releaseBadge,
    releaseDateLabels,
    releaseGroups,
} from '@/library/release-groups';
import { releaseRegionName } from '@/library/release-region';
import { releaseFormatTextDetails } from '@/library/release-presentation';
import { notifyError, useToasts } from '@/app/toasts';
import { musicBrainzUrl } from '@/app/catalog-actions';
import { CatalogSourceMenu } from '@/app/catalog-source-menu';
import {
    FormatSelector,
    FormatSelectorPanel,
    formatFilterOptions,
    type FormatFilter,
} from '@/app/format-selector';
import {
    getDisplayedMetadataEntry,
    metadataValuesWithFallback,
    releaseDetailValues,
} from '@/library/metadata';
import { ReleaseArtwork } from './release-artwork';
import { ReleaseGroupSection } from './release-group';
import {
    ReleaseCollectionButtons,
    ReleaseCollectionMarks,
    ReleaseCollectionMenuItems,
} from './release-collection-actions';
import { useReleaseCollection } from './release-collection-context';
import { MoveReleaseDialog, ReleaseMoveMenuItems } from './edition-corrections';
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

const releaseFormats = formatFilterOptions(true);

/** Says which filter hid every Release, such as "No CD Releases match “live”." */
function emptyReleasesMessage(format: FormatFilter, query: string) {
    const releases =
        format === 'all'
            ? 'Releases'
            : format === 'unknown'
              ? 'Releases with an unknown Format'
              : `${formatLabels[format]} Releases`;
    const text = query.trim();
    return text ? `No ${releases} match “${text}”.` : `No ${releases}.`;
}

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

export function CatalogReleases({
    albumId,
    editions,
    onChanged,
    onReleasesChanged,
    refreshRequest,
    onBusyChange,
}: {
    albumId: string;
    editions: Edition[];
    onChanged: () => void;
    onReleasesChanged: (releases: CatalogRelease[]) => void;
    refreshRequest: number;
    onBusyChange: (busy: boolean) => void;
}) {
    const notify = useToasts();
    const collection = useReleaseCollection();
    const [releases, setReleases] = useState<CatalogRelease[]>([]);
    const [attempt, setAttempt] = useState(0);
    const [busy, setBusy] = useState(true);
    const [error, setError] = useState('');
    const [incomplete, setIncomplete] = useState(true);
    const [filter, setFilter] = useState('');
    const [sort, setSort] = useState<'date' | 'title'>('date');
    const [format, setFormat] = useState<FormatFilter>('all');
    const cursor = useRef<{ phase: 'cache' | 'discovery'; offset: number }>({
        phase: 'cache',
        offset: 0,
    });
    const previousRefreshRequest = useRef(refreshRequest);
    const discoveryPartial = useRef(false);
    const discoveryToken = useRef<string | null>(null);
    const releasesRef = useListAnimation<HTMLDivElement>();
    const [moving, setMoving] = useState<CatalogRelease | null>(null);
    const [moveErrors, setMoveErrors] = useState<Record<string, string>>({});
    // Collapsed Edition groups by Edition ID, kept while filters change.
    const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(
        () => new Set(),
    );
    const menuTriggers = useRef(new Map<string, HTMLButtonElement>());
    const menuTriggerRef =
        (releaseId: string) => (element: HTMLButtonElement | null) => {
            if (element) menuTriggers.current.set(releaseId, element);
            else menuTriggers.current.delete(releaseId);
        };
    // A Release moved to another Edition is drawn again in that group, so
    // its new menu button takes the focus the old one had.
    const refocusRelease = useRef<string | null>(null);
    // A correction changes the Editions without reloading the Releases, so
    // each Release takes its Edition from them.
    const placed = useMemo(
        () =>
            releases.map((release) => {
                const edition = editions.find((item) =>
                    item.releaseIds.includes(release.id),
                );
                return edition
                    ? {
                          ...release,
                          editionId: edition.id,
                          editionMoved: edition.movedReleaseIds.includes(
                              release.id,
                          ),
                      }
                    : release;
            }),
        [editions, releases],
    );
    const visibleReleases = filterAndSortReleases(placed, {
        format,
        query: filter,
        sort,
    });
    const groups = releaseGroups(editions, placed, visibleReleases);
    const hasReleaseFilters = filter.trim().length > 0 || format !== 'all';

    useEffect(() => {
        onReleasesChanged(placed);
    }, [onReleasesChanged, placed]);

    useEffect(() => {
        const releaseId = refocusRelease.current;
        if (!releaseId) return;
        const trigger = menuTriggers.current.get(releaseId);
        const focus = document.activeElement;
        if (focus && focus !== document.body && focus.isConnected) {
            // Focus moved on, or the Release stayed where it was.
            if (focus !== trigger) refocusRelease.current = null;
            return;
        }
        refocusRelease.current = null;
        trigger?.focus();
    });

    useEffect(() => {
        const controller = new AbortController();
        void (async () => {
            if (previousRefreshRequest.current !== refreshRequest) {
                previousRefreshRequest.current = refreshRequest;
                cursor.current = { phase: 'discovery', offset: 0 };
                discoveryToken.current = null;
                discoveryPartial.current = false;
            }
            setBusy(true);
            onBusyChange(true);
            setError('');
            setIncomplete(true);
            try {
                for (;;) {
                    const { phase, offset } = cursor.current;
                    const query = new URLSearchParams({
                        offset: String(offset),
                    });
                    if (
                        phase === 'discovery' &&
                        offset > 0 &&
                        discoveryToken.current
                    )
                        query.set('token', discoveryToken.current);
                    const response = await fetch(
                        `/api/albums/${encodeURIComponent(albumId)}/releases?${query}`,
                        {
                            signal: controller.signal,
                            method: phase === 'discovery' ? 'PUT' : 'GET',
                        },
                    );
                    if (response.status === 409 && phase === 'discovery') {
                        cursor.current = { phase: 'discovery', offset: 0 };
                        discoveryToken.current = null;
                        discoveryPartial.current = false;
                    }
                    const body = await readLibraryResponse(
                        response,
                        'Releases',
                    );
                    const parsed = catalogReleasePageSchema.safeParse(body);
                    if (!parsed.success)
                        throw new Error(
                            'Releases returned an invalid response. Please retry.',
                        );
                    if (controller.signal.aborted) return;
                    setReleases((current) => {
                        const incoming = new Set(
                            parsed.data.releases.map((release) => release.id),
                        );
                        return [
                            ...current.filter(
                                (release) => !incoming.has(release.id),
                            ),
                            ...parsed.data.releases,
                        ];
                    });
                    if (phase === 'discovery') {
                        discoveryPartial.current ||= parsed.data.incomplete;
                        discoveryToken.current =
                            parsed.data.discoveryToken ?? null;
                        onChanged();
                    }
                    if (parsed.data.nextOffset !== null) {
                        cursor.current = {
                            phase,
                            offset: parsed.data.nextOffset,
                        };
                    } else if (phase === 'cache') {
                        if (parsed.data.fresh) {
                            setIncomplete(false);
                            cursor.current = { phase: 'discovery', offset: 0 };
                            break;
                        }
                        cursor.current = { phase: 'discovery', offset: 0 };
                        discoveryPartial.current = false;
                    } else {
                        setIncomplete(discoveryPartial.current);
                        cursor.current = { phase: 'discovery', offset: 0 };
                        break;
                    }
                }
            } catch (caught) {
                if (!controller.signal.aborted) {
                    setIncomplete(true);
                    const message = notifyError(
                        notify,
                        caught,
                        'Catalog releases could not be loaded.',
                    );
                    setError(message);
                }
            } finally {
                if (!controller.signal.aborted) {
                    setBusy(false);
                    onBusyChange(false);
                }
            }
        })();
        return () => controller.abort();
    }, [albumId, attempt, notify, onBusyChange, onChanged, refreshRequest]);

    return (
        <section className='collection-form' aria-label='Releases'>
            <h2>Releases</h2>
            {moving && (
                <MoveReleaseDialog
                    releaseId={moving.id}
                    title={moving.title}
                    open
                    onOpenChange={(open) => {
                        if (open) return;
                        refocusRelease.current = moving.id;
                        setMoving(null);
                    }}
                    finalFocus={() =>
                        menuTriggers.current.get(moving.id) ?? null
                    }
                />
            )}
            {incomplete && (
                <p className='muted' role='status'>
                    Catalog results may be incomplete; filtered results may omit
                    undiscovered Releases.
                </p>
            )}
            <FormatSelector
                className='release-tabs'
                options={releaseFormats}
                value={format}
                onValueChange={setFormat}
                label='Release formats'
                look='segmented'
            >
                {(formatSelector) => (
                    <>
                        {formatSelector}
                        <FormatSelectorPanel
                            className='segmented-tabs-panel release-panel'
                            value={format}
                            aria-busy={busy}
                        >
                            <div className='release-list-controls'>
                                <label className='search-field'>
                                    Filter Releases
                                    <input
                                        type='search'
                                        value={filter}
                                        onChange={(event) =>
                                            setFilter(event.target.value)
                                        }
                                        placeholder='Title, country, or date'
                                    />
                                </label>
                                <label className='search-field'>
                                    Sort Releases
                                    <select
                                        value={sort}
                                        onChange={(event) =>
                                            setSort(
                                                event.target.value === 'title'
                                                    ? 'title'
                                                    : 'date',
                                            )
                                        }
                                    >
                                        <option value='date'>
                                            Newest first
                                        </option>
                                        <option value='title'>
                                            Title A to Z
                                        </option>
                                    </select>
                                </label>
                            </div>
                            {visibleReleases.length === 0 &&
                                hasReleaseFilters && (
                                    <p className='muted' role='status'>
                                        {emptyReleasesMessage(format, filter)}
                                    </p>
                                )}
                            <div
                                className='release-groups'
                                key={format}
                                ref={releasesRef}
                            >
                                {groups.map((group) => {
                                    const groupKey =
                                        group.edition?.id ?? 'ungrouped';
                                    const dates = releaseDateLabels(
                                        group.releases,
                                    );
                                    return (
                                        <ReleaseGroupSection
                                            key={groupKey}
                                            group={group}
                                            expanded={!collapsed.has(groupKey)}
                                            onExpandedChange={(expanded) =>
                                                setCollapsed((current) => {
                                                    const next = new Set(
                                                        current,
                                                    );
                                                    if (expanded)
                                                        next.delete(groupKey);
                                                    else next.add(groupKey);
                                                    return next;
                                                })
                                            }
                                        >
                                            {group.releases.map((release) => {
                                                const details =
                                                    releaseCardDetails(release);
                                                const date = dates.get(
                                                    release.id,
                                                );
                                                return (
                                                    <article
                                                        className='release-row'
                                                        key={release.id}
                                                        role='listitem'
                                                    >
                                                        <ReleaseArtwork
                                                            releaseId={
                                                                release.id
                                                            }
                                                            title={
                                                                release.title
                                                            }
                                                        />
                                                        <div className='release-row-content'>
                                                            <div className='release-row-heading'>
                                                                <h4>
                                                                    {
                                                                        release.title
                                                                    }
                                                                </h4>
                                                                <ReleaseCollectionMarks
                                                                    release={
                                                                        release
                                                                    }
                                                                />
                                                                <ReleaseCollectionButtons
                                                                    release={
                                                                        release
                                                                    }
                                                                />
                                                                <CatalogSourceMenu
                                                                    triggerRef={menuTriggerRef(
                                                                        release.id,
                                                                    )}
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
                                                                                country:
                                                                                    release.country,
                                                                                formats:
                                                                                    release.formats,
                                                                                vinylSizes:
                                                                                    release.vinylSizes,
                                                                                vinylCount:
                                                                                    release.vinylCount,
                                                                                lpCount:
                                                                                    release.lpCount,
                                                                                classifications:
                                                                                    release.classifications.map(
                                                                                        ({
                                                                                            name,
                                                                                            appliesTo,
                                                                                        }) =>
                                                                                            `${name} (${appliesTo})`,
                                                                                    ),
                                                                                formatDescriptions:
                                                                                    details.descriptions,
                                                                                notes: details.notes,
                                                                                ...releaseDetailValues(
                                                                                    release,
                                                                                ),
                                                                            },
                                                                        ),
                                                                        displayed:
                                                                            {
                                                                                title: release.title,
                                                                                status: release.status,
                                                                                date: release.date,
                                                                                country:
                                                                                    release.country,
                                                                                formats:
                                                                                    release.formats,
                                                                                vinylSizes:
                                                                                    release.vinylSizes,
                                                                                vinylCount:
                                                                                    release.mediaKnown &&
                                                                                    release.lpCount ===
                                                                                        null
                                                                                        ? release.vinylCount
                                                                                        : undefined,
                                                                                lpCount:
                                                                                    release.mediaKnown
                                                                                        ? release.lpCount
                                                                                        : undefined,
                                                                                classifications:
                                                                                    release.classifications.map(
                                                                                        ({
                                                                                            name,
                                                                                            appliesTo,
                                                                                        }) =>
                                                                                            `${name} (${appliesTo})`,
                                                                                    ),
                                                                                formatDescriptions:
                                                                                    details.descriptions,
                                                                                notes: details.notes,
                                                                                ...releaseDetailValues(
                                                                                    release,
                                                                                ),
                                                                            },
                                                                        expected:
                                                                            expectedReleaseFields,
                                                                    }}
                                                                    actions={
                                                                        release
                                                                            .sourceIds
                                                                            ?.musicbrainz
                                                                            ? [
                                                                                  {
                                                                                      label: 'View in MusicBrainz',
                                                                                      accessibleLabel: `View ${release.title} in MusicBrainz`,
                                                                                      href: musicBrainzUrl(
                                                                                          'release',
                                                                                          release
                                                                                              .sourceIds
                                                                                              .musicbrainz,
                                                                                      ),
                                                                                  },
                                                                              ]
                                                                            : []
                                                                    }
                                                                >
                                                                    <ReleaseCollectionMenuItems
                                                                        release={
                                                                            release
                                                                        }
                                                                        trigger={() =>
                                                                            menuTriggers.current.get(
                                                                                release.id,
                                                                            ) ??
                                                                            null
                                                                        }
                                                                    />
                                                                    <ReleaseMoveMenuItems
                                                                        releaseId={
                                                                            release.id
                                                                        }
                                                                        title={
                                                                            release.title
                                                                        }
                                                                        onOpenDialog={() =>
                                                                            setMoving(
                                                                                release,
                                                                            )
                                                                        }
                                                                        onError={(
                                                                            message,
                                                                        ) =>
                                                                            setMoveErrors(
                                                                                (
                                                                                    current,
                                                                                ) => ({
                                                                                    ...current,
                                                                                    [release.id]:
                                                                                        message,
                                                                                }),
                                                                            )
                                                                        }
                                                                    />
                                                                </CatalogSourceMenu>
                                                            </div>
                                                            <ReleaseDisambiguation
                                                                disambiguation={releaseBadge(
                                                                    release,
                                                                    group.edition,
                                                                )}
                                                            />
                                                            <p className='muted'>
                                                                {release.status}
                                                                {release.status &&
                                                                    (release.country ||
                                                                        release.date) &&
                                                                    ' · '}
                                                                {release.country &&
                                                                    releaseRegionName(
                                                                        release.country,
                                                                    )}
                                                                {release.country &&
                                                                    release.date &&
                                                                    ' · '}
                                                                {release.date && (
                                                                    <time
                                                                        dateTime={
                                                                            release.date
                                                                        }
                                                                        title={
                                                                            release.date
                                                                        }
                                                                    >
                                                                        {date ??
                                                                            release.date}
                                                                    </time>
                                                                )}
                                                                {!release.status &&
                                                                    !release.country &&
                                                                    !release.date &&
                                                                    'Catalog release'}
                                                            </p>
                                                            <ReleaseDetailChips
                                                                release={
                                                                    release
                                                                }
                                                            />
                                                            {collection.errors[
                                                                release.id
                                                            ] && (
                                                                <p role='alert'>
                                                                    {
                                                                        collection
                                                                            .errors[
                                                                            release
                                                                                .id
                                                                        ]
                                                                    }
                                                                </p>
                                                            )}
                                                            {moveErrors[
                                                                release.id
                                                            ] && (
                                                                <p role='alert'>
                                                                    {
                                                                        moveErrors[
                                                                            release
                                                                                .id
                                                                        ]
                                                                    }
                                                                </p>
                                                            )}
                                                            {details.descriptions.map(
                                                                (
                                                                    description,
                                                                    index,
                                                                ) => (
                                                                    <p
                                                                        className='muted'
                                                                        key={`${index}-${description}`}
                                                                    >
                                                                        MusicBrainz
                                                                        format:{' '}
                                                                        {
                                                                            description
                                                                        }
                                                                    </p>
                                                                ),
                                                            )}
                                                            {details.notes && (
                                                                <ReleaseNotes
                                                                    notes={
                                                                        details.notes
                                                                    }
                                                                />
                                                            )}
                                                        </div>
                                                    </article>
                                                );
                                            })}
                                        </ReleaseGroupSection>
                                    );
                                })}
                            </div>
                        </FormatSelectorPanel>
                    </>
                )}
            </FormatSelector>
            {busy && (
                <p className='search-status' role='status'>
                    Loading releases...
                </p>
            )}
            {error && (
                <div className='search-status' role='alert'>
                    <p>{error}</p>
                </div>
            )}
            {!busy && !error && releases.length === 0 && (
                <p role='status' aria-live='polite'>
                    {incomplete
                        ? 'No Releases loaded yet; catalog discovery may be incomplete.'
                        : 'No catalog Releases found.'}
                </p>
            )}
            {!busy && (error || incomplete) && (
                <button
                    type='button'
                    className='button secondary-button'
                    onClick={() => {
                        if (!error) discoveryPartial.current = false;
                        setAttempt((current) => current + 1);
                    }}
                >
                    Retry
                </button>
            )}
        </section>
    );
}
