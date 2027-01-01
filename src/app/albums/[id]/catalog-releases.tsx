'use client';

import { Button } from '@/components/atoms/button';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
    catalogReleasePageSchema,
    formatLabels,
    type CatalogRelease,
    type Edition,
} from '@/library/schemas';
import { readLibraryResponse } from '@/app/library-response';
import { useListAnimation } from '@/app/list-animation';
import { ReadableError } from '@/app/readable-error';
import { focusAfterRetry, retryAreaProps } from '@/app/retry-focus';
import { FilterField, SortField } from '@/components/molecules/browse-field';
import { filterAndSortReleases } from '@/library/release-order';
import { releaseDateLabels, releaseGroups } from '@/library/release-groups';
import { notifyError, useToasts } from '@/app/toasts';
import {
    FormatSelector,
    FormatSelectorPanel,
    formatFilterOptions,
    type FormatFilter,
} from '@/components/molecules/format-selector';
import { ReleaseGroupSection } from './release-group';
import { ReleaseRow } from './release-row';
import { MoveReleaseDialog } from './edition-corrections';
import { ReleaseListSkeleton } from './release-list-skeleton';

const releaseFormats = formatFilterOptions(true);

const releaseSortOptions = [
    { value: 'date', label: 'Newest first' },
    { value: 'title', label: 'Title A to Z' },
] as const;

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

export function CatalogReleases({
    albumId,
    editions,
    onChanged,
    onReleasesChanged,
    refreshRequest,
    onBusyChange,
    artworkRevision,
}: {
    albumId: string;
    editions: Edition[];
    onChanged: () => void;
    onReleasesChanged: (releases: CatalogRelease[]) => void;
    refreshRequest: number;
    onBusyChange: (busy: boolean) => void;
    artworkRevision: number;
}) {
    const notify = useToasts();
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
    const statusArea = useRef<HTMLDivElement>(null);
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
    // A Release moved to another Edition, or back, is drawn again in that
    // group, so its new menu button takes the focus the old one had.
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
                        throw new ReadableError(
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
                            setIncomplete(parsed.data.incomplete);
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
                        'Catalog releases could not be loaded. Please retry.',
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
                                <FilterField
                                    label='Filter Releases'
                                    placeholder='Title, country, or date'
                                    value={filter}
                                    onValueChange={setFilter}
                                />
                                <SortField
                                    options={releaseSortOptions}
                                    value={sort}
                                    onValueChange={setSort}
                                />
                            </div>
                            {visibleReleases.length === 0 &&
                                hasReleaseFilters && (
                                    <p className='muted' role='status'>
                                        {emptyReleasesMessage(format, filter)}
                                    </p>
                                )}
                            <div className='release-groups' ref={releasesRef}>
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
                                            {group.releases.map((release) => (
                                                <ReleaseRow
                                                    key={release.id}
                                                    release={release}
                                                    artworkRevision={
                                                        artworkRevision
                                                    }
                                                    edition={group.edition}
                                                    date={dates.get(release.id)}
                                                    menuTriggerRef={menuTriggerRef(
                                                        release.id,
                                                    )}
                                                    menuTrigger={() =>
                                                        menuTriggers.current.get(
                                                            release.id,
                                                        ) ?? null
                                                    }
                                                    moveError={
                                                        moveErrors[release.id]
                                                    }
                                                    onMove={() =>
                                                        setMoving(release)
                                                    }
                                                    onMoveUndone={() => {
                                                        refocusRelease.current =
                                                            release.id;
                                                    }}
                                                    onMoveError={(message) =>
                                                        setMoveErrors(
                                                            (current) => ({
                                                                ...current,
                                                                [release.id]:
                                                                    message,
                                                            }),
                                                        )
                                                    }
                                                />
                                            ))}
                                        </ReleaseGroupSection>
                                    );
                                })}
                            </div>
                            {busy && (
                                <ReleaseListSkeleton
                                    continued={groups.length > 0}
                                />
                            )}
                        </FormatSelectorPanel>
                    </>
                )}
            </FormatSelector>
            <div
                ref={statusArea}
                {...retryAreaProps(
                    'Releases status',
                    Boolean(error) || incomplete || attempt > 0,
                )}
            >
                <p className='sr-only' role='status'>
                    {busy
                        ? 'Loading releases...'
                        : !error && releases.length > 0
                          ? 'Releases loaded.'
                          : ''}
                </p>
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
                    <Button
                        type='button'
                        variant='outline'
                        onClick={(event) => {
                            focusAfterRetry(
                                event.currentTarget,
                                statusArea.current,
                            );
                            if (!error) discoveryPartial.current = false;
                            setAttempt((current) => current + 1);
                        }}
                    >
                        Retry
                    </Button>
                )}
            </div>
        </section>
    );
}
