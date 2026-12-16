'use client';

import { useEffect, useRef, useState } from 'react';
import {
    catalogReleaseSchema,
    catalogReleasePageSchema,
    formatLabels,
    namedEditionSchema,
    type CatalogRelease,
    type NamedEdition,
    type OwnedFormat,
} from '../../../library/schemas';
import { readLibraryResponse } from '../../library-response';
import { useListAnimation } from '../../list-animation';

const releaseFormats: (OwnedFormat | 'all' | 'unknown')[] = [
    'all',
    ...(Object.keys(formatLabels) as OwnedFormat[]),
    'unknown',
];

function dateKey(value: string | null): string {
    const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(value ?? '');
    if (!match) return '';
    const year = Number(match[1]);
    const month = match[2] ? Number(match[2]) : 0;
    const day = match[3] ? Number(match[3]) : 0;
    if (
        year === 0 ||
        (match[2] && (month < 1 || month > 12)) ||
        (match[3] &&
            (day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate()))
    )
        return '';
    return `${match[1]}-${match[2] ?? '00'}-${match[3] ?? '00'}`;
}

function compareReleases(a: CatalogRelease, b: CatalogRelease): number {
    return (
        dateKey(b.date).localeCompare(dateKey(a.date)) ||
        a.title.localeCompare(b.title) ||
        a.id.localeCompare(b.id)
    );
}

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
    const [releases, setReleases] = useState<CatalogRelease[]>([]);
    const [attempt, setAttempt] = useState(0);
    const [busy, setBusy] = useState(true);
    const [assigning, setAssigning] = useState(false);
    const [error, setError] = useState('');
    const [assignmentError, setAssignmentError] = useState('');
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
                    setError(
                        caught instanceof Error
                            ? caught.message
                            : 'Catalog releases could not be loaded.',
                    );
                }
            } finally {
                if (!controller.signal.aborted) setBusy(false);
            }
        })();
        return () => controller.abort();
    }, [albumId, attempt, onChanged]);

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
            setReleases((current) =>
                current.map((release) =>
                    release.id === releaseId
                        ? { ...release, editionId, standard }
                        : release,
                ),
            );
            onChanged();
        } catch (caught) {
            setAssignmentError(
                caught instanceof Error
                    ? caught.message
                    : 'Release reassignment failed.',
            );
        } finally {
            setAssigning(false);
        }
    }

    return (
        <section className='collection-form' aria-label='Releases'>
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
            <div
                role='tablist'
                aria-label='Release formats'
                className='release-tabs'
            >
                {releaseFormats.map((value, index) => (
                    <button
                        key={value}
                        id={`release-tab-${value}`}
                        type='button'
                        role='tab'
                        aria-selected={format === value}
                        aria-controls='release-panel'
                        tabIndex={format === value ? 0 : -1}
                        onClick={() => setFormat(value)}
                        onKeyDown={(event) => {
                            const next =
                                event.key === 'ArrowRight'
                                    ? (index + 1) % releaseFormats.length
                                    : event.key === 'ArrowLeft'
                                      ? (index + releaseFormats.length - 1) %
                                        releaseFormats.length
                                      : event.key === 'Home'
                                        ? 0
                                        : event.key === 'End'
                                          ? releaseFormats.length - 1
                                          : -1;
                            if (next < 0) return;
                            event.preventDefault();
                            const selected = releaseFormats[next];
                            if (!selected) return;
                            setFormat(selected);
                            document
                                .getElementById(`release-tab-${selected}`)
                                ?.focus();
                        }}
                    >
                        {value === 'all'
                            ? 'All'
                            : value === 'unknown'
                              ? 'Unknown'
                              : formatLabels[value]}
                    </button>
                ))}
            </div>
            <details
                className='catalog-release-disclosure'
                open
                role='tabpanel'
                id='release-panel'
                aria-labelledby={`release-tab-${format}`}
            >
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
                            <div className='edition-editor' key={release.id}>
                                <h3>{release.title}</h3>
                                <p className='muted'>
                                    {[
                                        release.status,
                                        release.country,
                                        release.date,
                                    ]
                                        .filter(Boolean)
                                        .join(' · ') || 'Catalog release'}
                                </p>
                                <p>
                                    {release.formats.length > 0
                                        ? release.formats
                                              .map(
                                                  (format) =>
                                                      formatLabels[format],
                                              )
                                              .join(', ')
                                        : 'Released formats unknown'}
                                </p>
                                {release.uncertain && (
                                    <p className='muted'>
                                        Ambiguous match: confirm or correct the
                                        edition.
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
                                            const value = event.target.value;
                                            void assign(
                                                release.id,
                                                value === 'standard' ||
                                                    value === 'unclassified'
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
                <p className='search-status' role='alert'>
                    {assignmentError}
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
