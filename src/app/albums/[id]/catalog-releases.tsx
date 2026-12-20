'use client';

import { Tabs } from '@base-ui/react/tabs';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import {
    catalogReleaseSchema,
    catalogReleasePageSchema,
    discogsReleaseDiscoveryPageSchema,
    discogsReleasePreviewSchema,
    musicBrainzDiscogsLinksSchema,
    formatLabels,
    namedEditionSchema,
    ownedFormats,
    type CatalogRelease,
    type DiscogsReleaseDiscoveryPage,
    type MusicBrainzDiscogsLinks,
    type NamedEdition,
    type OwnedFormat,
} from '@/library/schemas';
import type { ReactNode } from 'react';
import { readLibraryResponse } from '@/app/library-response';
import { requestCollectionCountRefresh } from '@/app/collection-counts';
import { useListAnimation } from '@/app/list-animation';
import { filterAndSortReleases } from '@/library/release-order';
import { releaseRegionName } from '@/library/release-region';
import {
    releaseFormatSummary,
    releaseFormatTextDetails,
} from '@/library/release-presentation';
import { notifyError, useToasts } from '@/app/toasts';
import { musicBrainzUrl } from '@/app/catalog-actions';
import { CatalogSourceMenu } from '@/app/catalog-source-menu';
import {
    getDisplayedMetadataEntry,
    mergeMetadataValues,
    metadataValuesWithFallback,
} from '@/library/metadata';
import {
    discogsReleaseUrl,
    DiscogsAttribution,
    DiscogsValue,
} from '@/app/discogs-attribution';
import { discogsDataMaxAgeMs } from '@/library/discogs-policy';
import { ReleaseArtwork } from './release-artwork';

const releaseFormats: (OwnedFormat | 'all' | 'unknown')[] = [
    'all',
    ...ownedFormats,
    'unknown',
];

const releaseNotesPreviewLength = 220;
type DiscogsReleasePreview = DiscogsReleaseDiscoveryPage['results'][number];
type ExplicitDiscogsLink = {
    musicBrainzReleaseId: string;
    discogsReleaseIds: string[];
    ambiguous: boolean;
};

async function requestDiscogsPage(
    albumId: string,
    page: number,
    nextUrl: string | null,
    signal?: AbortSignal,
): Promise<DiscogsReleaseDiscoveryPage> {
    const query = new URLSearchParams({ page: String(page) });
    if (nextUrl) query.set('next', nextUrl);
    const requestInit: RequestInit = signal ? { signal } : {};
    const response = await fetch(
        `/api/albums/${encodeURIComponent(albumId)}/discogs-releases?${query}`,
        requestInit,
    );
    const body = await readLibraryResponse(response, 'Discogs Releases');
    const parsed = discogsReleaseDiscoveryPageSchema.safeParse(body);
    if (!parsed.success)
        throw new Error(
            'Discogs returned invalid Release results. Please retry.',
        );
    return parsed.data;
}

function discogsReleaseMetadata(release: DiscogsReleasePreview) {
    const formats = release.formats.map((format) =>
        [
            format.name,
            format.quantity ? `(${format.quantity})` : '',
            ...format.descriptions,
        ]
            .filter(Boolean)
            .join(', '),
    );
    return {
        title: release.title,
        artists: release.artists,
        labels: release.labels.map((label) =>
            [label.name, label.catalogNumber].filter(Boolean).join(' · '),
        ),
        country: release.country,
        date: release.date,
        formats,
        identifiers: release.identifiers.map((identifier) =>
            [identifier.type, identifier.value, identifier.description]
                .filter(Boolean)
                .join(' · '),
        ),
        notes: release.notes,
    };
}

function releaseCardDetails(release: CatalogRelease) {
    const values = release.metadataValues ?? {};
    const notesValue = getDisplayedMetadataEntry(values, 'notes')?.value;
    return {
        ...releaseFormatTextDetails(release.formatDescriptions),
        notes: typeof notesValue === 'string' ? notesValue : null,
    };
}

function catalogReleaseValue(
    release: CatalogRelease,
    field: string,
    value: ReactNode,
    url: string | undefined,
) {
    return release.metadataSources?.[field] === 'discogs' ? (
        <DiscogsValue url={url}>{value}</DiscogsValue>
    ) : (
        value
    );
}

function DiscogsReleaseCard({
    release,
    explicitLinks,
    albumId,
    onSaved,
}: {
    release: DiscogsReleasePreview;
    explicitLinks: ExplicitDiscogsLink[];
    albumId: string;
    onSaved: () => void;
}) {
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState('');
    const [saveStatus, setSaveStatus] = useState('');
    async function save(list: 'library' | 'wishlist') {
        setSaving(true);
        setSaveError('');
        setSaveStatus('');
        try {
            const response = await fetch(
                `/api/albums/${encodeURIComponent(albumId)}/discogs-selections`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ releaseId: release.id, list }),
                },
            );
            await readLibraryResponse(response, 'Discogs Release');
            requestCollectionCountRefresh();
            onSaved();
            setSaveStatus(
                list === 'library' ? 'Saved to Library.' : 'Added to Wishlist.',
            );
        } catch (error) {
            setSaveError(
                error instanceof Error
                    ? error.message
                    : 'Save failed. Please retry.',
            );
        } finally {
            setSaving(false);
        }
    }
    const relatedLinks = explicitLinks.filter((link) =>
        link.discogsReleaseIds.includes(release.id),
    );
    const unambiguousLinks = relatedLinks.filter(
        (link) => !link.ambiguous && link.discogsReleaseIds.length === 1,
    );
    const fields = discogsReleaseMetadata(release);
    const values = mergeMetadataValues({}, fields, 'discogs');
    const actions = [
        { label: 'View Release in Discogs', href: release.resourceUrl },
        ...unambiguousLinks.map((link) => ({
            label: 'View linked Release in MusicBrainz',
            href: musicBrainzUrl('release', link.musicBrainzReleaseId),
        })),
    ];
    const formatDetails = release.formats.map((format) =>
        [
            format.name,
            format.quantity ? `(${format.quantity})` : '',
            ...format.descriptions,
        ]
            .filter(Boolean)
            .join(', '),
    );
    const descriptors = releaseFormatTextDetails(
        release.formats.flatMap((format) => format.descriptions),
    );

    return (
        <article className='edition-editor release-card' role='listitem'>
            <div className='release-card-content'>
                <div className='release-card-heading'>
                    <h3>{release.title}</h3>
                    <DiscogsAttribution url={release.resourceUrl} />
                    <CatalogSourceMenu
                        label={`Release actions for ${release.title}`}
                        metadata={{
                            title: 'Discogs Release metadata',
                            values,
                            displayed: fields,
                            discogsUrl: release.resourceUrl,
                        }}
                        actions={actions}
                    />
                </div>
                {release.artists.length > 0 && (
                    <p className='muted'>
                        <DiscogsValue url={release.resourceUrl}>
                            {release.artists.join(', ')}
                        </DiscogsValue>
                    </p>
                )}
                <p className='muted'>
                    {release.labels.map((label, index) => (
                        <span
                            key={`${label.name}-${label.catalogNumber}-${index}`}
                        >
                            {index > 0 ? ', ' : ''}
                            <DiscogsValue url={release.resourceUrl}>
                                {[label.name, label.catalogNumber]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </DiscogsValue>
                        </span>
                    ))}
                    {release.country && (
                        <>
                            {release.labels.length > 0 ? ' · ' : ''}
                            <DiscogsValue url={release.resourceUrl}>
                                {release.country}
                            </DiscogsValue>
                        </>
                    )}
                    {release.date && (
                        <>
                            {release.labels.length > 0 || release.country
                                ? ' · '
                                : ''}
                            <DiscogsValue url={release.resourceUrl}>
                                {release.date}
                            </DiscogsValue>
                        </>
                    )}
                </p>
                {formatDetails.map((format, index) => (
                    <p key={`${index}-${format}`}>
                        <DiscogsValue url={release.resourceUrl}>
                            {format}
                        </DiscogsValue>
                    </p>
                ))}
                {descriptors.editionSuggestions.length > 0 && (
                    <p>
                        Edition suggestions:{' '}
                        <DiscogsValue url={release.resourceUrl}>
                            {descriptors.editionSuggestions.join(', ')}
                        </DiscogsValue>{' '}
                        (not assigned)
                    </p>
                )}
                {release.identifiers.length > 0 && (
                    <p className='muted'>
                        Identifiers:{' '}
                        {release.identifiers.map((identifier, index) => (
                            <span
                                key={`${identifier.type}-${identifier.value}-${index}`}
                            >
                                {index > 0 ? ', ' : ''}
                                <DiscogsValue url={release.resourceUrl}>
                                    {[identifier.type, identifier.value]
                                        .filter(Boolean)
                                        .join(': ')}
                                </DiscogsValue>
                            </span>
                        ))}
                    </p>
                )}
                {release.notes && (
                    <ReleaseNotes
                        notes={release.notes}
                        url={release.resourceUrl}
                    />
                )}
                <div>
                    <button
                        className='button secondary-button'
                        type='button'
                        disabled={saving}
                        onClick={() => void save('library')}
                    >
                        Save to Library
                    </button>
                    <button
                        className='button secondary-button'
                        type='button'
                        disabled={saving}
                        onClick={() => void save('wishlist')}
                    >
                        Add to Wishlist
                    </button>
                </div>
                {saveStatus && <p role='status'>{saveStatus}</p>}
                {saveError && <p role='alert'>{saveError}</p>}
                {relatedLinks.some((link) => link.ambiguous) && (
                    <p className='muted' role='status'>
                        Multiple explicit MusicBrainz Release links exist; none
                        was selected.
                    </p>
                )}
                {unambiguousLinks.length > 0 && (
                    <p className='muted' role='status'>
                        Explicit MusicBrainz Release relationship found.
                    </p>
                )}
            </div>
        </article>
    );
}

function ReleaseNotes({
    notes,
    url,
}: {
    notes: string;
    url?: string | undefined;
}) {
    if (notes.length <= releaseNotesPreviewLength)
        return (
            <p className='muted'>
                {url ? <DiscogsValue url={url}>{notes}</DiscogsValue> : notes}
            </p>
        );
    return (
        <details className='release-notes'>
            <summary>
                {url ? (
                    <DiscogsValue url={url}>
                        {notes.slice(0, releaseNotesPreviewLength)}…
                    </DiscogsValue>
                ) : (
                    <span>{notes.slice(0, releaseNotesPreviewLength)}…</span>
                )}
                <span className='muted'>Show full notes</span>
            </summary>
            <p>
                {url ? <DiscogsValue url={url}>{notes}</DiscogsValue> : notes}
            </p>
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
    const [discogsResults, setDiscogsResults] = useState<
        DiscogsReleasePreview[]
    >([]);
    const [discogsPagination, setDiscogsPagination] = useState<
        DiscogsReleaseDiscoveryPage['pagination'] | null
    >(null);
    const [discogsStatus, setDiscogsStatus] =
        useState<DiscogsReleaseDiscoveryPage['status']>('available');
    const [discogsMessage, setDiscogsMessage] = useState<string | null>(null);
    const [discogsIncomplete, setDiscogsIncomplete] = useState(false);
    const [discogsLoading, setDiscogsLoading] = useState(true);
    const [discogsLoadingMore, setDiscogsLoadingMore] = useState(false);
    const [discogsAttempt, setDiscogsAttempt] = useState(0);
    const [savedAttempt, setSavedAttempt] = useState(0);
    const [savedDiscogs, setSavedDiscogs] = useState<
        {
            localId: string;
            releaseId: string;
            release: DiscogsReleasePreview | null;
            status: string;
        }[]
    >([]);
    const [savedError, setSavedError] = useState('');
    const [explicitLinks, setExplicitLinks] = useState<ExplicitDiscogsLink[]>(
        [],
    );
    const [linkedDiscogsReleases, setLinkedDiscogsReleases] = useState<
        (MusicBrainzDiscogsLinks['releases'][number] & {
            musicBrainzReleaseId: string;
        })[]
    >([]);
    const [explicitLinksMessage, setExplicitLinksMessage] = useState<
        string | null
    >(null);
    const [explicitLinksError, setExplicitLinksError] = useState(false);
    const musicBrainzLinksGeneration = useRef(0);
    const checkedMusicBrainzLinks = useRef(new Set<string>());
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
    const displayedReleases = releases.map((release) => {
        const fresh = savedDiscogs.find(
            (item) => item.localId === release.id,
        )?.release;
        return fresh && release.metadataValues?.title?.user === undefined
            ? { ...release, title: fresh.title }
            : release;
    });
    const visibleReleases = filterAndSortReleases(displayedReleases, {
        format,
        query: filter,
        sort,
    });
    const releaseCards = visibleReleases.map((release) => ({
        release,
        details: releaseCardDetails(release),
        discogsUrl: discogsReleaseUrl(release.sourceIds?.discogs),
    }));
    const savedDiscogsReleaseIds = new Set(
        savedDiscogs.map((item) => item.releaseId),
    );
    const visibleDiscogsResults = discogsResults.filter(
        (release) => !savedDiscogsReleaseIds.has(release.id),
    );
    const displayedDiscogsReleaseIds = new Set([
        ...savedDiscogsReleaseIds,
        ...visibleDiscogsResults.map((release) => release.id),
    ]);
    const explicitlyLinkedReleases = linkedDiscogsReleases.filter(
        (release) => !displayedDiscogsReleaseIds.has(release.id),
    );
    const musicBrainzReleaseCount = releases.filter(
        (release) => release.sourceIds?.musicbrainz,
    ).length;
    const explicitLinkStatusMessage =
        explicitLinksMessage ??
        (musicBrainzReleaseCount > 5
            ? 'Explicit MusicBrainz link checks are limited to the first five Releases.'
            : null);
    const hasReleaseFilters = filter.trim().length > 0 || format !== 'all';

    useEffect(() => {
        onReleasesChanged(
            releases.map((release) => {
                const fresh = savedDiscogs.find(
                    (item) => item.localId === release.id,
                )?.release;
                return fresh &&
                    release.metadataValues?.title?.user === undefined
                    ? { ...release, title: fresh.title }
                    : release;
            }),
        );
    }, [onReleasesChanged, releases, savedDiscogs]);

    useEffect(() => {
        const controller = new AbortController();
        const expiresAt = Date.now() + discogsDataMaxAgeMs;
        let scheduled = false;
        const refresh = () => {
            if (scheduled || Date.now() < expiresAt) return;
            scheduled = true;
            setSavedDiscogs([]);
            setSavedAttempt((value) => value + 1);
        };
        const offline = () => {
            controller.abort();
            setSavedDiscogs([]);
            setSavedError('Discogs details are unavailable offline.');
        };
        const online = () => setSavedAttempt((value) => value + 1);
        const collectionChanged = () => {
            setSavedDiscogs([]);
            setSavedAttempt((value) => value + 1);
        };
        const timer = window.setTimeout(refresh, discogsDataMaxAgeMs);
        window.addEventListener('focus', refresh);
        document.addEventListener('visibilitychange', refresh);
        window.addEventListener('offline', offline);
        window.addEventListener('online', online);
        window.addEventListener(
            'discfolio:collection-counts-refresh',
            collectionChanged,
        );
        void (async () => {
            setSavedDiscogs([]);
            setSavedError('');
            try {
                const response = await fetch(
                    `/api/albums/${encodeURIComponent(albumId)}/discogs-selections`,
                    { signal: controller.signal, cache: 'no-store' },
                );
                const result = z
                    .array(
                        z.object({
                            localId: z.uuid(),
                            releaseId: z.string().regex(/^\d+$/u),
                            release: discogsReleasePreviewSchema.nullable(),
                            status: z.string(),
                        }),
                    )
                    .parse(
                        await readLibraryResponse(
                            response,
                            'Saved Discogs Releases',
                        ),
                    );
                if (!controller.signal.aborted) setSavedDiscogs(result);
            } catch (error) {
                if (!controller.signal.aborted)
                    setSavedError(
                        error instanceof Error
                            ? error.message
                            : 'Discogs details are unavailable.',
                    );
            }
        })();
        return () => {
            controller.abort();
            window.clearTimeout(timer);
            window.removeEventListener('focus', refresh);
            document.removeEventListener('visibilitychange', refresh);
            window.removeEventListener('offline', offline);
            window.removeEventListener('online', online);
            window.removeEventListener(
                'discfolio:collection-counts-refresh',
                collectionChanged,
            );
        };
    }, [albumId, savedAttempt]);

    function saved() {
        onChanged();
        cursor.current = { phase: 'cache', offset: 0 };
        setAttempt((value) => value + 1);
    }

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

    useEffect(() => {
        const controller = new AbortController();
        const expiresAt = Date.now() + discogsDataMaxAgeMs;
        let refreshScheduled = false;
        const refreshIfExpired = () => {
            if (refreshScheduled || Date.now() < expiresAt) return;
            refreshScheduled = true;
            controller.abort();
            musicBrainzLinksGeneration.current += 1;
            setDiscogsResults([]);
            setLinkedDiscogsReleases([]);
            setDiscogsAttempt((current) => current + 1);
        };
        const offline = () => {
            controller.abort();
            musicBrainzLinksGeneration.current += 1;
            setDiscogsResults([]);
            setLinkedDiscogsReleases([]);
            setDiscogsLoading(false);
            setDiscogsStatus('provider-failure');
            setDiscogsMessage('Discogs details are unavailable offline.');
        };
        const online = () => setDiscogsAttempt((current) => current + 1);
        const expirationTimer = window.setTimeout(
            refreshIfExpired,
            discogsDataMaxAgeMs,
        );
        window.addEventListener('focus', refreshIfExpired);
        document.addEventListener('visibilitychange', refreshIfExpired);
        window.addEventListener('offline', offline);
        window.addEventListener('online', online);
        void (async () => {
            checkedMusicBrainzLinks.current.clear();
            setDiscogsLoading(true);
            setDiscogsResults([]);
            setDiscogsPagination(null);
            setDiscogsStatus('available');
            setDiscogsMessage(null);
            setDiscogsIncomplete(false);
            setExplicitLinks([]);
            setLinkedDiscogsReleases([]);
            setExplicitLinksMessage(null);
            setExplicitLinksError(false);
            musicBrainzLinksGeneration.current += 1;
            try {
                const page = await requestDiscogsPage(
                    albumId,
                    1,
                    null,
                    controller.signal,
                );
                if (controller.signal.aborted) return;
                setDiscogsResults(page.results);
                setDiscogsPagination(page.pagination);
                setDiscogsStatus(page.status);
                setDiscogsMessage(page.message);
                setDiscogsIncomplete(page.incomplete);
            } catch (caught) {
                if (controller.signal.aborted) return;
                setDiscogsStatus('provider-failure');
                setDiscogsMessage(
                    caught instanceof Error
                        ? caught.message
                        : 'Discogs Release discovery failed. Please retry.',
                );
                setDiscogsIncomplete(true);
            } finally {
                if (!controller.signal.aborted) setDiscogsLoading(false);
            }
        })();
        return () => {
            window.clearTimeout(expirationTimer);
            window.removeEventListener('focus', refreshIfExpired);
            document.removeEventListener('visibilitychange', refreshIfExpired);
            window.removeEventListener('offline', offline);
            window.removeEventListener('online', online);
            controller.abort();
        };
    }, [albumId, discogsAttempt]);

    useEffect(() => {
        if (busy) return;
        const generation = musicBrainzLinksGeneration.current;
        const musicBrainzReleases = releases.filter(
            (release) => release.sourceIds?.musicbrainz,
        );
        const candidates = musicBrainzReleases.slice(0, 5);
        for (const release of candidates) {
            const releaseId = release.sourceIds?.musicbrainz;
            if (!releaseId || checkedMusicBrainzLinks.current.has(releaseId))
                continue;
            checkedMusicBrainzLinks.current.add(releaseId);
            void fetch(
                `/api/releases/${encodeURIComponent(releaseId)}/discogs-links`,
            )
                .then((response) =>
                    readLibraryResponse(response, 'Release relationships'),
                )
                .then((body) => {
                    const parsed =
                        musicBrainzDiscogsLinksSchema.safeParse(body);
                    if (
                        !parsed.success ||
                        generation !== musicBrainzLinksGeneration.current
                    )
                        return;
                    setExplicitLinks((current) => [
                        ...current.filter(
                            (item) => item.musicBrainzReleaseId !== releaseId,
                        ),
                        {
                            musicBrainzReleaseId: releaseId,
                            discogsReleaseIds: parsed.data.releaseIds,
                            ambiguous: parsed.data.ambiguous,
                        },
                    ]);
                    setLinkedDiscogsReleases((current) => {
                        const incoming = new Set(
                            parsed.data.releases.map((item) => item.id),
                        );
                        return [
                            ...current.filter((item) => !incoming.has(item.id)),
                            ...parsed.data.releases.map((item) => ({
                                ...item,
                                musicBrainzReleaseId: releaseId,
                            })),
                        ];
                    });
                    if (parsed.data.message)
                        setExplicitLinksMessage(parsed.data.message);
                    else if (parsed.data.incomplete)
                        setExplicitLinksMessage(
                            'Explicit MusicBrainz Release details may be incomplete.',
                        );
                    if (parsed.data.status !== 'available')
                        setExplicitLinksError(true);
                })
                .catch((caught: unknown) => {
                    if (generation !== musicBrainzLinksGeneration.current)
                        return;
                    setExplicitLinksError(true);
                    setExplicitLinksMessage(
                        caught instanceof Error
                            ? caught.message
                            : 'MusicBrainz Release relationships are unavailable.',
                    );
                });
        }
    }, [busy, discogsAttempt, releases]);

    async function loadMoreDiscogs() {
        const pagination = discogsPagination;
        if (!pagination?.nextPage || !pagination.nextUrl || discogsLoadingMore)
            return;
        setDiscogsLoadingMore(true);
        const generation = musicBrainzLinksGeneration.current;
        try {
            const page = await requestDiscogsPage(
                albumId,
                pagination.nextPage,
                pagination.nextUrl,
            );
            if (generation !== musicBrainzLinksGeneration.current) return;
            setDiscogsResults((current) => {
                const incoming = new Set(
                    page.results.map((release) => release.id),
                );
                return [
                    ...current.filter((release) => !incoming.has(release.id)),
                    ...page.results,
                ];
            });
            setDiscogsPagination(page.pagination);
            setDiscogsStatus(page.status);
            setDiscogsMessage(page.message);
            setDiscogsIncomplete((current) => current || page.incomplete);
        } catch (caught) {
            setDiscogsStatus('provider-failure');
            setDiscogsMessage(
                caught instanceof Error
                    ? caught.message
                    : 'Discogs Release discovery failed. Please retry.',
            );
            setDiscogsIncomplete(true);
        } finally {
            setDiscogsLoadingMore(false);
        }
    }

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
                                            <h3>
                                                {catalogReleaseValue(
                                                    release,
                                                    'title',
                                                    release.title,
                                                    discogsUrl,
                                                )}
                                            </h3>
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
                                            {release.status &&
                                                catalogReleaseValue(
                                                    release,
                                                    'status',
                                                    release.status,
                                                    discogsUrl,
                                                )}
                                            {release.status &&
                                                (release.country ||
                                                    release.date) &&
                                                ' · '}
                                            {release.country &&
                                                catalogReleaseValue(
                                                    release,
                                                    'country',
                                                    releaseRegionName(
                                                        release.country,
                                                    ),
                                                    discogsUrl,
                                                )}
                                            {release.country &&
                                                release.date &&
                                                ' · '}
                                            {release.date &&
                                                catalogReleaseValue(
                                                    release,
                                                    'date',
                                                    release.date,
                                                    discogsUrl,
                                                )}
                                            {!release.status &&
                                                !release.country &&
                                                !release.date &&
                                                'Catalog release'}
                                        </p>
                                        <p>
                                            {[
                                                'formats',
                                                'vinylSizes',
                                                'vinylCount',
                                                'lpCount',
                                            ].some(
                                                (field) =>
                                                    release.metadataSources?.[
                                                        field
                                                    ] === 'discogs',
                                            ) ? (
                                                <DiscogsValue url={discogsUrl}>
                                                    {releaseFormatSummary(
                                                        release,
                                                    )}
                                                </DiscogsValue>
                                            ) : (
                                                releaseFormatSummary(release)
                                            )}
                                        </p>
                                        {details.descriptions.map(
                                            (description, index) => (
                                                <p
                                                    className='muted'
                                                    key={`${index}-${description}`}
                                                >
                                                    Original source format:{' '}
                                                    {catalogReleaseValue(
                                                        release,
                                                        'formatDescriptions',
                                                        description,
                                                        discogsUrl,
                                                    )}
                                                </p>
                                            ),
                                        )}
                                        {details.packaging.length > 0 && (
                                            <p>
                                                Packaging:{' '}
                                                {catalogReleaseValue(
                                                    release,
                                                    'formatDescriptions',
                                                    details.packaging.join(
                                                        ', ',
                                                    ),
                                                    discogsUrl,
                                                )}
                                            </p>
                                        )}
                                        {details.editionSuggestions.length >
                                            0 && (
                                            <p>
                                                Edition suggestions:{' '}
                                                {catalogReleaseValue(
                                                    release,
                                                    'formatDescriptions',
                                                    details.editionSuggestions.join(
                                                        ', ',
                                                    ),
                                                    discogsUrl,
                                                )}{' '}
                                                (not assigned)
                                            </p>
                                        )}
                                        {details.notes && (
                                            <ReleaseNotes
                                                notes={details.notes}
                                                url={
                                                    release.metadataSources
                                                        ?.notes === 'discogs'
                                                        ? discogsUrl
                                                        : undefined
                                                }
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
                    <section
                        className='release-catalog-list'
                        aria-label='Discogs Release discovery'
                        aria-busy={discogsLoading || discogsLoadingMore}
                    >
                        <h3>Discogs Releases</h3>
                        {savedError && <p role='alert'>{savedError}</p>}
                        {savedDiscogs.some((item) => item.release === null) && (
                            <p role='alert'>
                                Some saved Discogs details are unavailable. Your
                                collection is preserved.
                            </p>
                        )}
                        {(savedError ||
                            savedDiscogs.some(
                                (item) => item.release === null,
                            )) && (
                            <button
                                type='button'
                                className='button secondary-button'
                                onClick={() =>
                                    setSavedAttempt((value) => value + 1)
                                }
                            >
                                Retry saved Discogs details
                            </button>
                        )}
                        {savedDiscogs.some((item) => item.release !== null) && (
                            <div
                                role='list'
                                aria-label='Saved Discogs Releases'
                            >
                                {savedDiscogs.map(
                                    (item) =>
                                        item.release && (
                                            <DiscogsReleaseCard
                                                key={item.localId}
                                                release={item.release}
                                                explicitLinks={explicitLinks}
                                                albumId={albumId}
                                                onSaved={saved}
                                            />
                                        ),
                                )}
                            </div>
                        )}
                        {discogsLoading && (
                            <p role='status'>Searching Discogs Releases...</p>
                        )}
                        {!discogsLoading && discogsStatus !== 'available' && (
                            <div role='alert'>
                                <p>
                                    {discogsMessage ??
                                        'Discogs Release discovery is unavailable.'}
                                </p>
                                <p className='muted'>
                                    MusicBrainz Releases and your saved
                                    collection remain available.
                                </p>
                            </div>
                        )}
                        {!discogsLoading &&
                            discogsStatus === 'available' &&
                            discogsResults.length === 0 && (
                                <p className='muted' role='status'>
                                    No Discogs Releases found for this Album.
                                </p>
                            )}
                        {discogsPagination?.capped && (
                            <p className='muted' role='status'>
                                Discogs results may be incomplete. Search
                                results are limited to the provider&apos;s first
                                10,000 matches.
                            </p>
                        )}
                        {explicitLinkStatusMessage && (
                            <p
                                className='muted'
                                role={explicitLinksError ? 'alert' : 'status'}
                            >
                                {explicitLinkStatusMessage}
                            </p>
                        )}
                        {explicitlyLinkedReleases.length > 0 && (
                            <div
                                className='release-catalog-list'
                                role='list'
                                aria-label='Explicitly linked Discogs Releases'
                            >
                                {explicitlyLinkedReleases.map((release) => (
                                    <DiscogsReleaseCard
                                        key={`${release.musicBrainzReleaseId}-${release.id}`}
                                        release={release}
                                        explicitLinks={explicitLinks}
                                        albumId={albumId}
                                        onSaved={saved}
                                    />
                                ))}
                            </div>
                        )}
                        {visibleDiscogsResults.length > 0 && (
                            <div
                                className='release-catalog-list'
                                role='list'
                                aria-label='Discogs Release results'
                            >
                                {visibleDiscogsResults.map((release) => (
                                    <DiscogsReleaseCard
                                        key={release.id}
                                        release={release}
                                        explicitLinks={explicitLinks}
                                        albumId={albumId}
                                        onSaved={saved}
                                    />
                                ))}
                            </div>
                        )}
                        {discogsPagination?.nextPage &&
                            discogsPagination.nextUrl && (
                                <button
                                    type='button'
                                    className='button secondary-button'
                                    disabled={discogsLoadingMore}
                                    onClick={() => void loadMoreDiscogs()}
                                >
                                    {discogsLoadingMore
                                        ? 'Loading Discogs Releases...'
                                        : 'Load more Discogs Releases'}
                                </button>
                            )}
                        {(discogsIncomplete ||
                            discogsStatus !== 'available' ||
                            explicitLinksError) && (
                            <button
                                type='button'
                                className='button secondary-button'
                                disabled={discogsLoading}
                                onClick={() =>
                                    setDiscogsAttempt((current) => current + 1)
                                }
                            >
                                Retry Discogs search
                            </button>
                        )}
                    </section>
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
