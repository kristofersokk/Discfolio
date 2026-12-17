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
import { compareReleases } from '../../../library/release-order';
import { useToasts } from '../../toasts';

const releaseFormats: (OwnedFormat | 'all' | 'unknown')[] = [
    'all',
    ...ownedFormats,
    'unknown',
];

export function CatalogReleases({
    albumId,
    editions,
    onChanged,
    onReleasesChanged,
}: {
    albumId: string;
    editions: NamedEdition[];
    onChanged: () => void;
    onReleasesChanged: (releases: CatalogRelease[]) => void;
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
    const [format, setFormat] = useState<OwnedFormat | 'all' | 'unknown'>(
        'all',
    );
    const cursor = useRef<{ phase: 'cache' | 'discovery'; offset: number }>({
        phase: 'cache',
        offset: 0,
    });
    const discoveryPartial = useRef(false);
    const discoveryToken = useRef<string | null>(null);
    const corrections = useRef(
        new Map<string, { editionId: string | null; standard: boolean }>(),
    );
    const releasesRef = useListAnimation<HTMLDivElement>();

    useEffect(() => onReleasesChanged(releases), [onReleasesChanged, releases]);

    useEffect(() => {
        const controller = new AbortController();
        void (async () => {
            setBusy(true);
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
                    const message =
                        caught instanceof Error
                            ? caught.message
                            : 'Catalog releases could not be loaded.';
                    setError(message);
                    notify(message, 'error');
                }
            } finally {
                if (!controller.signal.aborted) setBusy(false);
            }
        })();
        return () => controller.abort();
    }, [albumId, attempt, onChanged, notify]);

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
            const message =
                caught instanceof Error
                    ? caught.message
                    : 'Release reassignment failed.';
            setAssignmentError(message);
            setAssignmentRetry({ releaseId, editionId, standard });
            notify(message, 'error');
        } finally {
            setAssigning(false);
        }
    }

    return (
        <section
            className='collection-form'
            aria-label='Releases'
            aria-busy={busy || assigning}
        >
            <h2>Releases</h2>
            <button
                type='button'
                className='button secondary-button'
                aria-label='Refresh releases'
                title='Refresh releases'
                disabled={busy}
                onClick={() => {
                    cursor.current = { phase: 'discovery', offset: 0 };
                    discoveryToken.current = null;
                    discoveryPartial.current = false;
                    setAttempt((current) => current + 1);
                }}
            >
                <span aria-hidden='true'>↻</span>
            </button>
            {incomplete && (
                <p className='muted' role='status'>
                    Catalog results may be incomplete.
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
                >
                    <details className='catalog-release-disclosure' open>
                        <summary>Releases ({releases.length})</summary>
                        <div key={format} ref={releasesRef}>
                            {releases
                                .filter(
                                    (release) =>
                                        format === 'all' ||
                                        (format === 'unknown'
                                            ? release.formats.length === 0
                                            : release.formats.includes(format)),
                                )
                                .sort(compareReleases)
                                .map((release) => (
                                    <div
                                        className='edition-editor'
                                        key={release.id}
                                    >
                                        <h3>{release.title}</h3>
                                        <p className='muted'>
                                            {[
                                                release.status,
                                                release.country,
                                                release.date,
                                            ]
                                                .filter(Boolean)
                                                .join(' · ') ||
                                                'Catalog release'}
                                        </p>
                                        <p>
                                            {release.formats.length > 0
                                                ? release.formats
                                                      .map(
                                                          (format) =>
                                                              formatLabels[
                                                                  format
                                                              ],
                                                      )
                                                      .join(', ')
                                                : 'Released formats unknown'}
                                        </p>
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
                                ))}
                        </div>
                    </details>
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
