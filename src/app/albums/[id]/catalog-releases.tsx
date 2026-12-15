'use client';

import { useEffect, useRef, useState } from 'react';
import {
    catalogReleaseSchema,
    catalogReleasePageSchema,
    formatLabels,
    namedEditionSchema,
    type CatalogRelease,
    type NamedEdition,
} from '../../../library/schemas';
import { readLibraryResponse } from '../../library-response';
import { useListAnimation } from '../../list-animation';

export function CatalogReleases({
    albumId,
    editions,
    enabled,
    knownComplete,
    onChanged,
}: {
    albumId: string;
    editions: NamedEdition[];
    enabled: boolean;
    knownComplete: boolean;
    onChanged: () => void;
}) {
    const [releases, setReleases] = useState<CatalogRelease[]>([]);
    const [offset, setOffset] = useState<number | null>(0);
    const [attempt, setAttempt] = useState(0);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [incomplete, setIncomplete] = useState(false);
    const [discovering, setDiscovering] = useState(false);
    const discoveryPartial = useRef(false);
    const releasesRef = useListAnimation<HTMLDivElement>();

    useEffect(() => {
        if (!enabled) return;
        if (offset === null) return;
        const controller = new AbortController();
        void (async () => {
            setBusy(true);
            setError('');
            try {
                const response = await fetch(
                    `/api/albums/${encodeURIComponent(albumId)}/releases?offset=${offset}`,
                    {
                        signal: controller.signal,
                        method: discovering ? 'PUT' : 'GET',
                    },
                );
                const body = await readLibraryResponse(response, 'Releases');
                const parsed = catalogReleasePageSchema.safeParse(body);
                if (!parsed.success)
                    throw new Error(
                        'Releases returned an invalid response. Please retry.',
                    );
                if (controller.signal.aborted) return;
                setReleases((current) => {
                    if (!discovering && offset === 0)
                        return parsed.data.releases;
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
                if (discovering) {
                    if (offset === 0) discoveryPartial.current = false;
                    discoveryPartial.current ||= parsed.data.incomplete;
                }
                setIncomplete(
                    (discovering
                        ? discoveryPartial.current
                        : parsed.data.incomplete && !knownComplete) ||
                        parsed.data.nextOffset !== null,
                );
                setOffset(parsed.data.nextOffset);
                onChanged();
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
    }, [
        albumId,
        offset,
        attempt,
        enabled,
        onChanged,
        discovering,
        knownComplete,
    ]);

    async function assign(
        releaseId: string,
        editionId: string | null,
        standard: boolean,
    ) {
        setBusy(true);
        setError('');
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
            setReleases((current) =>
                current.map((release) =>
                    release.id === releaseId
                        ? { ...release, editionId, standard }
                        : release,
                ),
            );
            onChanged();
        } catch (caught) {
            setError(
                caught instanceof Error
                    ? caught.message
                    : 'Release reassignment failed.',
            );
        } finally {
            setBusy(false);
        }
    }

    return (
        <section className='collection-form' aria-label='Catalog releases'>
            <h2>Catalog releases</h2>
            {enabled && (
                <button
                    type='button'
                    className='button secondary-button'
                    disabled={busy}
                    onClick={() => {
                        setDiscovering(true);
                        setOffset(0);
                        setAttempt((current) => current + 1);
                    }}
                >
                    Discover catalog releases
                </button>
            )}
            {incomplete && (
                <p className='muted' role='status'>
                    Catalog results may be incomplete; saved releases are shown
                    below. Discover catalog releases to look for more.
                </p>
            )}
            <details className='catalog-release-disclosure'>
                <summary>Saved catalog releases ({releases.length})</summary>
                <div ref={releasesRef}>
                    {releases.map((release) => (
                        <div className='edition-editor' key={release.id}>
                            <h3>{release.title}</h3>
                            <p className='muted'>
                                {[release.status, release.country, release.date]
                                    .filter(Boolean)
                                    .join(' · ') || 'Catalog release'}
                            </p>
                            <p>
                                {release.formats.length > 0
                                    ? release.formats
                                          .map((format) => formatLabels[format])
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
                                    disabled={busy}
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
            {busy && <p className='search-status'>Loading releases...</p>}
            {error && (
                <div className='search-status' role='alert'>
                    <p>{error}</p>
                    <button
                        type='button'
                        className='button secondary-button'
                        disabled={busy}
                        onClick={() => {
                            if (offset === null) setOffset(0);
                            setAttempt((current) => current + 1);
                        }}
                    >
                        Retry
                    </button>
                </div>
            )}
        </section>
    );
}
