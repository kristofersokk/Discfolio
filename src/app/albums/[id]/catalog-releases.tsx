'use client';

import { Tabs } from '@base-ui/react/tabs';
import { useEffect, useRef, useState } from 'react';
import {
    catalogReleaseSchema,
    catalogReleasePageSchema,
    formatLabels,
    namedEditionSchema,
    ownedFormats,
    type CatalogRelease,
    type NamedEdition,
    type OwnedFormat,
} from '../../../library/schemas';
import { readLibraryResponse } from '../../library-response';
import { useListAnimation } from '../../list-animation';
import { filterAndSortReleases } from '../../../library/release-order';
import { releaseRegionName } from '../../../library/release-region';
import {
    releaseFormatSummary,
    releaseFormatTextDetails,
} from '../../../library/release-presentation';
import { notifyError, useToasts } from '../../toasts';
import { musicBrainzUrl } from '../../catalog-actions';
import { CatalogSourceMenu } from '../../catalog-source-menu';
import {
    getDisplayedMetadataEntry,
    metadataValuesWithFallback,
} from '../../../library/metadata';
import {
    discogsReleaseUrl,
    DisplayedDiscogsAttribution,
} from '../../discogs-attribution';
import { ReleaseArtwork } from './release-artwork';

const releaseFormats: (OwnedFormat | 'all' | 'unknown')[] = [
    'all',
    ...ownedFormats,
    'unknown',
];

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
    editions: NamedEdition[];
    onChanged: () => void;
    onReleasesChanged: (releases: CatalogRelease[]) => void;
    refreshRequest: number;
    onBusyChange: (busy: boolean) => void;
}) {
    const notify = useToasts();
    const [releases, setReleases] = useState<CatalogRelease[]>([]);
    const [attempt, setAttempt] = useState(0);
    const [busy, setBusy] = useState(true);
    const [assigning, setAssigning] = useState(false);
    const [error, setError] = useState('');
    const [assignmentError, setAssignmentError] = useState('');
    const [assignmentRetry, setAssignmentRetry] = useState<{
        releaseId: string;
        editionId: string | null;
        standard: boolean;
    } | null>(null);
    const [incomplete, setIncomplete] = useState(true);
    const [filter, setFilter] = useState('');
    const [sort, setSort] = useState<'date' | 'title'>('date');
    const [format, setFormat] = useState<OwnedFormat | 'all' | 'unknown'>(
        'all',
    );
    const cursor = useRef<{ phase: 'cache' | 'discovery'; offset: number }>({
        phase: 'cache',
        offset: 0,
    });
    const previousRefreshRequest = useRef(refreshRequest);
    const discoveryPartial = useRef(false);
    const discoveryToken = useRef<string | null>(null);
    const corrections = useRef(
        new Map<string, { editionId: string | null; standard: boolean }>(),
    );
    const releasesRef = useListAnimation<HTMLDivElement>();
    const visibleReleases = filterAndSortReleases(releases, {
        format,
        query: filter,
        sort,
    });
    const releaseCards = visibleReleases.map((release) => ({
        release,
        details: releaseCardDetails(release),
        discogsUrl: discogsReleaseUrl(release.sourceIds?.discogs),
    }));
    const hasReleaseFilters = filter.trim().length > 0 || format !== 'all';

    useEffect(() => onReleasesChanged(releases), [onReleasesChanged, releases]);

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
                            ...parsed.data.releases.map((release) => ({
                                ...release,
                                ...corrections.current.get(release.id),
                            })),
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

    async function assign(
        releaseId: string,
        editionId: string | null,
        standard: boolean,
    ) {
        setAssigning(true);
        setAssignmentError('');
        try {
            const response = await fetch(
                `/api/albums/${encodeURIComponent(albumId)}/editions`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'assign-release',
                        releaseId,
                        editionId,
                        standard,
                    }),
                },
            );
            const parsed = namedEditionSchema
                .nullable()
                .or(catalogReleaseSchema)
                .safeParse(await readLibraryResponse(response, 'Releases'));
            if (!parsed.success)
                throw new Error(
                    'Release association returned an invalid response. Please retry.',
                );
            corrections.current.set(releaseId, { editionId, standard });
            setAssignmentRetry(null);
            setAssignmentError('');
            setReleases((current) =>
                current.map((release) =>
                    release.id === releaseId
                        ? { ...release, editionId, standard }
                        : release,
                ),
            );
            onChanged();
            notify('Release assignment updated.');
        } catch (caught) {
            const message = notifyError(
                notify,
                caught,
                'Release reassignment failed.',
            );
            setAssignmentError(message);
            setAssignmentRetry({ releaseId, editionId, standard });
        } finally {
            setAssigning(false);
        }
    }

    return (
        <section className='collection-form' aria-label='Releases'>
            <h2>Releases</h2>
            {incomplete && (
                <p className='muted' role='status'>
                    Catalog results may be incomplete; filtered results may omit
                    undiscovered Releases.
                </p>
            )}
            <Tabs.Root
                className='segmented-tabs release-tabs'
                value={format}
                onValueChange={(value) => {
                    if (typeof value !== 'string') return;
                    const selected = releaseFormats.find(
                        (candidate) => candidate === value,
                    );
                    if (selected !== undefined) setFormat(selected);
                }}
            >
                <Tabs.List
                    className='segmented-tabs-list'
                    aria-label='Release formats'
                    activateOnFocus
                >
                    {releaseFormats.map((value) => (
                        <Tabs.Tab
                            className='segmented-tabs-tab'
                            key={value}
                            value={value}
                        >
                            {value === 'all'
                                ? 'All'
                                : value === 'unknown'
                                  ? 'Unknown'
                                  : formatLabels[value]}
                        </Tabs.Tab>
                    ))}
                </Tabs.List>
                <Tabs.Panel
                    className='segmented-tabs-panel release-panel'
                    value={format}
                    aria-busy={busy || assigning}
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
                                <option value='date'>Newest first</option>
                                <option value='title'>Title A to Z</option>
                            </select>
                        </label>
                    </div>
                    {visibleReleases.length === 0 &&
                        (!busy || hasReleaseFilters) && (
                            <p className='muted' role='status'>
                                No Releases match these filters.
                            </p>
                        )}
                    <div
                        className='release-catalog-list'
                        key={format}
                        ref={releasesRef}
                        role='list'
                        aria-label='Release results'
                    >
                        {releaseCards.map(
                            ({ release, details, discogsUrl }) => (
                                <article
                                    className='edition-editor release-card'
                                    key={release.id}
                                    role='listitem'
                                >
                                    <ReleaseArtwork
                                        releaseId={release.id}
                                        title={release.title}
                                    />
                                    <div className='release-card-content'>
                                        <div className='release-card-heading'>
                                            <h3>{release.title}</h3>
                                            <CatalogSourceMenu
                                                label={`Release actions for ${release.title}`}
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
                                                        },
                                                    ),
                                                    discogsUrl,
                                                    displayed: {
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
                                                    },
                                                }}
                                                actions={[
                                                    ...(release.sourceIds
                                                        ?.musicbrainz
                                                        ? [
                                                              {
                                                                  label: 'View Release in MusicBrainz',
                                                                  href: musicBrainzUrl(
                                                                      'release',
                                                                      release
                                                                          .sourceIds
                                                                          .musicbrainz,
                                                                  ),
                                                              },
                                                          ]
                                                        : []),
                                                    ...(discogsUrl
                                                        ? [
                                                              {
                                                                  label: 'View Release in Discogs',
                                                                  href: discogsUrl,
                                                              },
                                                          ]
                                                        : []),
                                                ]}
                                            />
                                        </div>
                                        <p className='muted'>
                                            {[
                                                release.status,
                                                releaseRegionName(
                                                    release.country,
                                                ),
                                                release.date,
                                            ]
                                                .filter(Boolean)
                                                .join(' · ') ||
                                                'Catalog release'}
                                        </p>
                                        <DisplayedDiscogsAttribution
                                            sources={release.metadataSources}
                                            fields={[
                                                'title',
                                                'status',
                                                'date',
                                                'country',
                                                'formats',
                                                'formatDescriptions',
                                                'notes',
                                            ]}
                                            url={discogsUrl}
                                        />
                                        <p>{releaseFormatSummary(release)}</p>
                                        {details.descriptions.map(
                                            (description, index) => (
                                                <p
                                                    className='muted'
                                                    key={`${index}-${description}`}
                                                >
                                                    Original source format:{' '}
                                                    {description}
                                                </p>
                                            ),
                                        )}
                                        {details.packaging.length > 0 && (
                                            <p>
                                                Packaging:{' '}
                                                {details.packaging.join(', ')}
                                            </p>
                                        )}
                                        {details.editionSuggestions.length >
                                            0 && (
                                            <p>
                                                Edition suggestions:{' '}
                                                {details.editionSuggestions.join(
                                                    ', ',
                                                )}{' '}
                                                (not assigned)
                                            </p>
                                        )}
                                        {details.notes && (
                                            <ReleaseNotes
                                                notes={details.notes}
                                            />
                                        )}
                                        {release.uncertain && (
                                            <p className='muted'>
                                                Ambiguous match: confirm or
                                                correct the edition.
                                            </p>
                                        )}
                                        <label>
                                            Edition
                                            <select
                                                disabled={assigning}
                                                value={
                                                    release.standard
                                                        ? 'standard'
                                                        : (release.editionId ??
                                                          'unclassified')
                                                }
                                                onChange={(event) => {
                                                    const value =
                                                        event.target.value;
                                                    void assign(
                                                        release.id,
                                                        value === 'standard' ||
                                                            value ===
                                                                'unclassified'
                                                            ? null
                                                            : value,
                                                        value === 'standard',
                                                    );
                                                }}
                                            >
                                                <option value='unclassified'>
                                                    Unclassified
                                                </option>
                                                <option value='standard'>
                                                    Standard edition
                                                </option>
                                                {editions.map((edition) => (
                                                    <option
                                                        key={edition.id}
                                                        value={edition.id}
                                                    >
                                                        {edition.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>
                                    </div>
                                </article>
                            ),
                        )}
                    </div>
                </Tabs.Panel>
            </Tabs.Root>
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
            {assignmentError && (
                <div className='search-status' role='alert'>
                    <p>{assignmentError}</p>
                    {assignmentRetry && (
                        <button
                            type='button'
                            className='button secondary-button'
                            disabled={assigning}
                            onClick={() =>
                                void assign(
                                    assignmentRetry.releaseId,
                                    assignmentRetry.editionId,
                                    assignmentRetry.standard,
                                )
                            }
                        >
                            Retry assignment
                        </button>
                    )}
                </div>
            )}
            {assigning && (
                <p role='status' aria-live='polite'>
                    Updating Release assignment...
                </p>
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
