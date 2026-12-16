'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import type { Album } from '../../../catalog/musicbrainz';
import {
    namedEditionsResponseSchema,
    refreshCursorSchema,
    type NamedEdition,
    type CatalogRelease,
    type RefreshCursor,
} from '../../../library/schemas';
import { AlbumArtwork } from '../../album-artwork';
import { ArtistCredits } from '../../artist-credits';
import { readAlbum, readCatalogResponse } from '../../catalog-response';
import { readLibraryResponse } from '../../library-response';
import { CatalogReleases } from './catalog-releases';
import { EditionSelections } from './edition-selections';

export function AlbumDetail({
    id,
    fromArtist,
}: {
    id: string;
    fromArtist: string | null;
}) {
    const [album, setAlbum] = useState<Album | null>(null);
    const [editions, setEditions] = useState<NamedEdition[]>([]);
    const [releases, setReleases] = useState<CatalogRelease[]>([]);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [hasMembership, setHasMembership] = useState(false);
    const [artworkRevision, setArtworkRevision] = useState(0);
    const [catalogRevision, setCatalogRevision] = useState(0);
    const [refreshing, setRefreshing] = useState(false);
    const [refreshMessage, setRefreshMessage] = useState('');
    const [refreshError, setRefreshError] = useState('');
    const refreshCursor = useRef<RefreshCursor | undefined>(undefined);
    const artworkChanged = useCallback(
        () => setArtworkRevision((value) => value + 1),
        [],
    );
    const membershipChanged = useCallback(
        (value: boolean) => setHasMembership(value),
        [],
    );

    useEffect(() => {
        const controller = new AbortController();
        void (async () => {
            setError('');
            try {
                const result = namedEditionsResponseSchema.parse(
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
                    setEditions(result.editions);
                }
            } catch (caught) {
                if (!controller.signal.aborted)
                    setError(
                        caught instanceof Error
                            ? caught.message
                            : 'The album could not be loaded. Please retry.',
                    );
            }
        })();
        return () => controller.abort();
    }, [id, attempt]);

    async function refreshCatalog() {
        setRefreshing(true);
        setRefreshMessage('');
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
            let result: { incomplete: boolean; next: RefreshCursor | null };
            do {
                setRefreshMessage(
                    cursor?.phase === 'releases'
                        ? `Refreshing catalog releases from ${cursor.offset}...`
                        : cursor?.phase === 'eligibility'
                          ? `Checking release eligibility from ${cursor.offset}...`
                          : cursor?.phase === 'artwork'
                            ? `Refreshing artwork: ${cursor.processed} sources checked...`
                            : cursor?.phase === 'album-artwork'
                              ? 'Refreshing album artwork...'
                              : 'Refreshing album metadata...',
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
                result = z
                    .object({
                        incomplete: z.boolean(),
                        next: refreshCursorSchema.nullable(),
                    })
                    .parse(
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
            const updated = namedEditionsResponseSchema.parse(
                await readLibraryResponse(
                    await fetch(
                        `/api/albums/${encodeURIComponent(id)}/editions`,
                    ),
                    'Editions',
                ),
            );
            if (updated.album) setAlbum(updated.album);
            setEditions(updated.editions);
            setCatalogRevision((value) => value + 1);
            artworkChanged();
            setRefreshMessage(
                result.incomplete
                    ? 'Catalog refresh is incomplete. Some information could not be updated; please retry.'
                    : 'Catalog metadata refreshed.',
            );
        } catch (caught) {
            if (cursor) {
                setCatalogRevision((value) => value + 1);
                artworkChanged();
            }
            setRefreshError(
                `${cursor ? 'Catalog refresh is incomplete. Progress was saved; please retry. ' : ''}${caught instanceof Error ? caught.message : 'Catalog refresh failed. Please retry.'}`,
            );
        } finally {
            setRefreshing(false);
        }
    }

    return (
        <section className='album-detail'>
            {fromArtist && (
                <>
                    <Link
                        className='back-link'
                        href={`/artists/${fromArtist}`}
                        scroll={false}
                    >
                        Back to artist
                    </Link>
                    {' · '}
                </>
            )}
            <Link className='back-link' href='/search'>
                Back to search
            </Link>
            {' · '}
            <Link className='back-link' href='/'>
                Library
            </Link>
            {' · '}
            <Link className='back-link' href='/wishlist'>
                Wishlist
            </Link>
            {(album || !error) && (
                <AlbumArtwork
                    id={id}
                    transition
                    saved={hasMembership}
                    revision={artworkRevision}
                />
            )}
            {album ? (
                <>
                    <h1>{album.title}</h1>
                    <p className='muted'>
                        <ArtistCredits
                            credits={album.credits}
                            fallback={album.artist}
                        />
                        {album.year ? ` · ${album.year}` : ''}
                    </p>
                    <EditionSelections
                        album={album}
                        catalog={editions}
                        catalogReleases={releases}
                        releaseRevision={artworkRevision}
                        onMembershipChange={membershipChanged}
                    />
                    {hasMembership && (
                        <div className='collection-form'>
                            <button
                                type='button'
                                className='button secondary-button'
                                disabled={refreshing}
                                onClick={() => void refreshCatalog()}
                            >
                                Refresh catalog metadata
                            </button>
                            {refreshing && (
                                <p role='status'>
                                    Refreshing catalog metadata...
                                </p>
                            )}
                            {refreshMessage && (
                                <p role='status'>{refreshMessage}</p>
                            )}
                            {refreshError && <p role='alert'>{refreshError}</p>}
                        </div>
                    )}
                    <CatalogReleases
                        key={`${id}-${catalogRevision}`}
                        albumId={id}
                        editions={editions}
                        onChanged={artworkChanged}
                        onReleasesChanged={setReleases}
                    />
                </>
            ) : error ? (
                <div className='search-status' role='alert'>
                    <p>{error}</p>
                    <button
                        className='button secondary-button mt-4'
                        type='button'
                        onClick={() => setAttempt((value) => value + 1)}
                    >
                        Retry
                    </button>
                </div>
            ) : (
                <p className='search-status' role='status'>
                    Loading album...
                </p>
            )}
        </section>
    );
}
