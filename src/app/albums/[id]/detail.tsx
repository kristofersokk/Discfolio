'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Album } from '@/catalog/musicbrainz-albums';
import {
    editionsResponseSchema,
    refreshCursorSchema,
    refreshResultSchema,
    type Edition,
    type CatalogRelease,
    type RefreshCursor,
    type RefreshResult,
} from '@/library/schemas';
import { albumHref } from '@/app/detail-navigation';
import { AlbumArtwork } from '@/app/album-artwork';
import { readableMessage } from '@/app/readable-error';
import { focusAfterRetry, retryAreaProps } from '@/app/retry-focus';
import { imageCache } from '@/lib/image-cache';
import { Skeleton } from '@/components/atoms/skeleton';
import { Button } from '@/components/atoms/button';
import { BackLink } from '@/components/molecules/back-link';
import { readAlbum, readCatalogResponse } from '@/app/catalog-response';
import { readLibraryResponse } from '@/app/library-response';
import { CatalogReleases } from './catalog-releases';
import { EditionSelections } from './edition-selections';
import { useToasts } from '@/app/toasts';
import { EditionCorrections } from './edition-corrections';

export function AlbumDetail({
    id,
    returnTo,
}: {
    id: string;
    /** The page to go back to, or null if there is none. */
    returnTo: string | null;
}) {
    const notify = useToasts();
    const [album, setAlbum] = useState<Album | null>(null);
    const [editions, setEditions] = useState<Edition[]>([]);
    const [editionRevision, setEditionRevision] = useState(0);
    const [releases, setReleases] = useState<CatalogRelease[]>([]);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const section = useRef<HTMLElement>(null);
    const [artworkRevision, setArtworkRevision] = useState(0);
    const [catalogRevision, setCatalogRevision] = useState(0);
    const [refreshing, setRefreshing] = useState(false);
    const [refreshProgress, setRefreshProgress] = useState('');
    const [releasesRefreshing, setReleasesRefreshing] = useState(true);
    const [releaseRefreshRequest, setReleaseRefreshRequest] = useState(0);
    const [refreshError, setRefreshError] = useState('');
    const refreshCursor = useRef<RefreshCursor | undefined>(undefined);
    const releasesRef = useRef(releases);
    useEffect(() => {
        releasesRef.current = releases;
    }, [releases]);
    // A new revision re-keys the covers on this page. The cached ones are
    // also forgotten, because the next mount (on any page) starts at
    // revision 0 again and must not find the old covers.
    const artworkChanged = useCallback(() => {
        const releaseSources = new Set(
            releasesRef.current.map(
                (release) =>
                    `/api/releases/${encodeURIComponent(release.id)}/artwork`,
            ),
        );
        const albumSource = `/api/albums/${encodeURIComponent(id)}/artwork?`;
        imageCache.forgetWhere((key) => {
            const source = key.slice(0, key.indexOf('\u0000'));
            return source.startsWith(albumSource) || releaseSources.has(source);
        });
        setArtworkRevision((value) => value + 1);
    }, [id]);
    // Each Editions update takes a number, and a response is shown only if
    // no later update started, so a slow fetch cannot undo a newer one.
    const editionsUpdate = useRef(0);
    // A correction returns the Editions it produced.
    const corrected = useCallback((updated: Edition[]) => {
        editionsUpdate.current += 1;
        setEditions(updated);
        setEditionRevision((value) => value + 1);
    }, []);
    /** Shows the Album's current Editions, and resolves to whether it did. */
    const reloadEditions = useCallback(async () => {
        const update = ++editionsUpdate.current;
        try {
            const updated = editionsResponseSchema.parse(
                await readLibraryResponse(
                    await fetch(
                        `/api/albums/${encodeURIComponent(id)}/editions`,
                    ),
                    'Editions',
                ),
            );
            if (update !== editionsUpdate.current) return false;
            setEditions(updated.editions);
            return true;
        } catch {
            // The stored Editions stay shown; the next load retries.
            return false;
        }
    }, [id]);
    // Release discovery derives the Album's Editions again.
    const releasesDiscovered = useCallback(() => {
        artworkChanged();
        void reloadEditions().then((shown) => {
            if (shown) setEditionRevision((value) => value + 1);
        });
    }, [artworkChanged, reloadEditions]);
    useEffect(() => {
        const controller = new AbortController();
        const update = ++editionsUpdate.current;
        void (async () => {
            setError('');
            try {
                const result = editionsResponseSchema.parse(
                    await readLibraryResponse(
                        await fetch(
                            `/api/albums/${encodeURIComponent(id)}/editions`,
                            { signal: controller.signal },
                        ),
                        'Editions',
                    ),
                );
                const current =
                    result.album ??
                    readAlbum(
                        await readCatalogResponse(
                            await fetch(
                                `/api/albums/${encodeURIComponent(id)}`,
                                { signal: controller.signal },
                            ),
                        ),
                    );
                if (!controller.signal.aborted) {
                    setAlbum(current);
                    if (update === editionsUpdate.current)
                        setEditions(result.editions);
                }
            } catch (caught) {
                if (!controller.signal.aborted) {
                    const message = readableMessage(
                        caught,
                        'The album could not be loaded. Please retry.',
                    );
                    setError(message);
                    notify('Could not load album.', 'error');
                }
            }
        })();
        return () => controller.abort();
    }, [id, attempt, notify]);

    async function refreshCatalog() {
        setRefreshing(true);
        setRefreshProgress('');
        setRefreshError('');
        const key = `discfolio-refresh:${id}`;
        let cursor = refreshCursor.current;
        try {
            try {
                const stored = sessionStorage.getItem(key);
                if (!cursor && stored) {
                    const parsed = refreshCursorSchema.safeParse(
                        JSON.parse(stored),
                    );
                    if (parsed.success) cursor = parsed.data;
                }
            } catch {}
            let result: RefreshResult;
            do {
                setRefreshProgress(
                    cursor?.phase === 'releases'
                        ? `Refreshing catalog releases from ${cursor.offset}...`
                        : cursor?.phase === 'eligibility'
                          ? `Checking release eligibility from ${cursor.offset}...`
                          : cursor?.phase === 'artwork'
                            ? `Refreshing artwork: ${cursor.processed} sources checked...`
                            : cursor?.phase === 'album-artwork'
                              ? 'Refreshing album artwork...'
                              : 'Refreshing catalog metadata...',
                );
                const response = await fetch(
                    `/api/albums/${encodeURIComponent(id)}/refresh`,
                    {
                        method: 'POST',
                        ...(cursor
                            ? {
                                  headers: {
                                      'Content-Type': 'application/json',
                                  },
                                  body: JSON.stringify(cursor),
                              }
                            : {}),
                    },
                );
                if (response.status === 409 && cursor) {
                    cursor = undefined;
                    refreshCursor.current = undefined;
                    try {
                        sessionStorage.removeItem(key);
                    } catch {}
                }
                result = refreshResultSchema.parse(
                    await readLibraryResponse(response, 'Catalog refresh'),
                );
                cursor = result.next ?? undefined;
                refreshCursor.current = cursor;
                try {
                    if (cursor)
                        sessionStorage.setItem(key, JSON.stringify(cursor));
                    else sessionStorage.removeItem(key);
                } catch {}
            } while (cursor);
            const update = ++editionsUpdate.current;
            const updated = editionsResponseSchema.parse(
                await readLibraryResponse(
                    await fetch(
                        `/api/albums/${encodeURIComponent(id)}/editions`,
                    ),
                    'Editions',
                ),
            );
            if (updated.album) setAlbum(updated.album);
            if (update === editionsUpdate.current) {
                setEditions(updated.editions);
                setEditionRevision((value) => value + 1);
            }
            setCatalogRevision((value) => value + 1);
            artworkChanged();
            if (result.retryable) {
                const message =
                    'Catalog refresh is incomplete. Some information could not be updated; please retry.';
                setRefreshProgress('');
                setRefreshError(message);
                notify('Catalog refresh incomplete.', 'error');
            } else if (result.incomplete) {
                setRefreshProgress(
                    'Catalog refresh finished, but some details from MusicBrainz could not be read.',
                );
                notify('Catalog refreshed. Some details could not be read.');
            } else {
                setRefreshProgress('');
                notify('Catalog metadata refreshed.');
            }
        } catch (caught) {
            setRefreshProgress('');
            if (cursor) {
                setCatalogRevision((value) => value + 1);
                artworkChanged();
            }
            const message = cursor
                ? `Catalog refresh is incomplete. Progress was saved; please retry. ${readableMessage(caught, '')}`.trim()
                : readableMessage(
                      caught,
                      'Catalog refresh failed. Please retry.',
                  );
            setRefreshError(message);
            notify(
                cursor
                    ? 'Catalog refresh incomplete.'
                    : 'Catalog refresh failed.',
                'error',
            );
        } finally {
            setRefreshing(false);
        }
    }

    return (
        <section
            ref={section}
            className='album-detail'
            {...retryAreaProps('Album', Boolean(error) || attempt > 0)}
        >
            <BackLink returnTo={returnTo} />
            {album ? (
                <EditionCorrections
                    albumId={id}
                    editions={editions}
                    onEditions={corrected}
                >
                    <EditionSelections
                        album={album}
                        ownPath={albumHref(id, returnTo)}
                        catalogReleases={releases}
                        editionRevision={editionRevision}
                        onEditionsOutdated={() => void reloadEditions()}
                        releaseRevision={artworkRevision}
                        onRefreshAlbumMetadata={() => void refreshCatalog()}
                        refreshingAlbumMetadata={refreshing}
                        onRefreshReleases={() =>
                            setReleaseRefreshRequest((value) => value + 1)
                        }
                        refreshingReleases={releasesRefreshing}
                    >
                        {(refreshing || refreshProgress || refreshError) && (
                            <div className='collection-form'>
                                {refreshProgress && (
                                    <p role='status'>{refreshProgress}</p>
                                )}
                                {refreshError && (
                                    <p role='alert'>{refreshError}</p>
                                )}
                            </div>
                        )}
                        <CatalogReleases
                            key={`${id}-${catalogRevision}`}
                            albumId={id}
                            editions={editions}
                            onChanged={releasesDiscovered}
                            onReleasesChanged={setReleases}
                            refreshRequest={releaseRefreshRequest}
                            onBusyChange={setReleasesRefreshing}
                            artworkRevision={artworkRevision}
                        />
                    </EditionSelections>
                </EditionCorrections>
            ) : error ? (
                <div className='search-status' role='alert'>
                    <p>{error}</p>
                    <Button
                        variant='outline'
                        className='mt-4'
                        type='button'
                        onClick={(event) => {
                            focusAfterRetry(
                                event.currentTarget,
                                section.current,
                            );
                            setAttempt((value) => value + 1);
                        }}
                    >
                        Retry
                    </Button>
                </div>
            ) : (
                <div className='album-hero' aria-busy='true'>
                    <AlbumArtwork
                        id={id}
                        title='this Album'
                        transition
                        revision={artworkRevision}
                    />
                    <div className='album-hero-content'>
                        <p className='sr-only' role='status'>
                            Loading album...
                        </p>
                        <div className='album-hero-skeleton-title'>
                            <Skeleton />
                        </div>
                        <div className='album-hero-skeleton-meta'>
                            <Skeleton />
                        </div>
                        <div className='album-hero-actions'>
                            {['library', 'wishlist', 'actions'].map(
                                (action) => (
                                    <span
                                        key={action}
                                        className='album-hero-skeleton-action'
                                    >
                                        <Skeleton />
                                    </span>
                                ),
                            )}
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}
