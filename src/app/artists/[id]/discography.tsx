'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import type { AlbumDetail, Artist } from '../../../catalog/musicbrainz';
import { albumIdSchema } from '../../../catalog/schemas';
import {
    filterDiscography,
    sortDiscography,
    type DiscographySort,
} from '../discography-utils';
import { albumHref } from '../../album-navigation';
import {
    albumMetadataSchema,
    type SavedAlbum,
    type WishedAlbum,
} from '../../../library/schemas';
import { AlbumArtwork } from '../../album-artwork';
import { ArtistCredits } from '../../artist-credits';
import { ArtistImage } from '../../artist-image';
import {
    discogsAlbumUrl,
    DisplayedDiscogsFieldAttribution,
    DisplayedDiscogsValue,
} from '../../discogs-attribution';
import { isCardInteractiveTarget } from '../../card-navigation';
import { readCatalogResponse } from '../../catalog-response';
import { useListAnimation } from '../../list-animation';
import { CatalogSourceMenu } from '../../catalog-source-menu';
import { musicBrainzUrl } from '../../catalog-actions';
import {
    readLibrary,
    readLibraryResponse,
    readWishlist,
} from '../../library-response';

const artistSchema = z.object({
    id: albumIdSchema,
    name: z.string(),
    disambiguation: z.string().nullable(),
    type: z.string().nullable(),
    country: z.string().nullable(),
});
const discographySortSchema = z.enum(['year-desc', 'year-asc', 'title']);
const discographyFilterSchema = z.string().max(200);
const pageSchema = z.object({
    albums: z.array(albumMetadataSchema),
    ineligibleIds: z.array(albumIdSchema),
    pseudoOnlyIds: z.array(albumIdSchema).default([]),
    eligibleIds: z.array(albumIdSchema).default([]),
    eligibilityError: z.boolean().default(false),
    nextOffset: z.number().int().nonnegative().nullable(),
    total: z.number().int().nonnegative(),
});
type Discography = {
    artist: Artist | null;
    albums: AlbumDetail[];
    staleAlbums: AlbumDetail[];
    eligibilityKnown: boolean;
    ineligibleIds: string[];
    pseudoOnlyIds: string[];
    offset: number;
    total: number | null;
    complete: boolean;
    scroll: number;
};
type SavedState<T> = { items: T[]; pending: boolean; error: string };
const cache = new Map<string, Discography>();
const savedCache = new Map<
    string,
    { library: SavedAlbum[]; wishlist: WishedAlbum[] }
>();

function initial(id: string): Discography {
    return (
        cache.get(id) ?? {
            artist: null,
            albums: [],
            staleAlbums: [],
            eligibilityKnown: false,
            ineligibleIds: [],
            pseudoOnlyIds: [],
            offset: 0,
            total: null,
            complete: false,
            scroll: 0,
        }
    );
}

export function ArtistDiscography({ id }: { id: string }) {
    const router = useRouter();
    const pathname = usePathname();
    const [data, setData] = useState<Discography>(() => initial(id));
    const [error, setError] = useState('');
    const [eligibilityError, setEligibilityError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [filter, setFilter] = useState('');
    const [sort, setSort] = useState<DiscographySort>('year-desc');
    const [eligibilityPending, setEligibilityPending] = useState(
        () => !data.eligibilityKnown,
    );
    const [eligibilityChecking, setEligibilityChecking] = useState(
        () => !data.eligibilityKnown,
    );
    const [library, setLibrary] = useState<SavedState<SavedAlbum>>(() => ({
        items: savedCache.get(id)?.library ?? [],
        pending: true,
        error: '',
    }));
    const [wishlist, setWishlist] = useState<SavedState<WishedAlbum>>(() => ({
        items: savedCache.get(id)?.wishlist ?? [],
        pending: true,
        error: '',
    }));
    const scrollToRestore = useRef<number | null>(data.scroll || null);
    const previousPathname = useRef(pathname);
    const resumeOffset = useRef<number | null>(null);
    const listRef = useListAnimation<HTMLUListElement>();

    const resumeIncompleteDiscovery = useCallback(() => {
        const current = cache.get(id);
        if (
            !current ||
            current.complete ||
            current.offset === resumeOffset.current
        )
            return;
        resumeOffset.current = current.offset;
        setAttempt((value) => value + 1);
    }, [id]);

    useEffect(() => {
        const cancel = () => {
            scrollToRestore.current = null;
        };
        const timer = window.setTimeout(() => {
            if (scrollToRestore.current !== null)
                window.scrollTo(0, scrollToRestore.current);
        }, 50);
        window.addEventListener('wheel', cancel, { passive: true });
        window.addEventListener('touchstart', cancel, { passive: true });
        window.addEventListener('pointerdown', cancel, { passive: true });
        window.addEventListener('keydown', cancel);
        return () => {
            window.clearTimeout(timer);
            window.removeEventListener('wheel', cancel);
            window.removeEventListener('touchstart', cancel);
            window.removeEventListener('pointerdown', cancel);
            window.removeEventListener('keydown', cancel);
        };
    }, [id]);

    useEffect(() => {
        const returnedToArtist =
            previousPathname.current !== pathname &&
            pathname === `/artists/${id}`;
        previousPathname.current = pathname;
        if (pathname !== `/artists/${id}`) {
            resumeOffset.current = null;
            return;
        }
        if (returnedToArtist) resumeIncompleteDiscovery();
        const scroll = cache.get(id)?.scroll;
        if (scroll === undefined) return;
        scrollToRestore.current = scroll;
        const timer = window.setTimeout(() => {
            if (scrollToRestore.current !== scroll) return;
            window.scrollTo(0, scroll);
        }, 50);
        return () => window.clearTimeout(timer);
    }, [pathname, id, resumeIncompleteDiscovery]);

    useEffect(() => {
        const handlePopState = () => {
            if (window.location.pathname === `/artists/${id}`)
                resumeIncompleteDiscovery();
        };
        window.addEventListener('popstate', handlePopState);
        return () => window.removeEventListener('popstate', handlePopState);
    }, [id, resumeIncompleteDiscovery]);

    useEffect(() => {
        if (
            library.pending ||
            wishlist.pending ||
            scrollToRestore.current === null
        )
            return;
        const timer = window.setTimeout(() => {
            if (scrollToRestore.current === null) return;
            window.scrollTo(0, scrollToRestore.current);
            scrollToRestore.current = null;
        }, 50);
        return () => window.clearTimeout(timer);
    }, [library.pending, wishlist.pending]);

    useEffect(() => {
        if (!data.complete || scrollToRestore.current === null) return;
        const timer = window.setTimeout(() => {
            if (scrollToRestore.current !== null)
                window.scrollTo(0, scrollToRestore.current);
        }, 50);
        return () => window.clearTimeout(timer);
    }, [data.complete]);

    useEffect(() => {
        const controller = new AbortController();
        async function loadSaved<T extends SavedAlbum | WishedAlbum>(
            list: 'library' | 'wishlist',
            read: (value: unknown) => T[],
            set: (value: SavedState<T>) => void,
            previous: T[],
        ) {
            set({ items: previous, pending: true, error: '' });
            try {
                const response = await fetch(`/api/${list}`, {
                    signal: controller.signal,
                });
                const values = read(
                    await readLibraryResponse(
                        response,
                        list === 'library' ? 'Library' : 'Wishlist',
                    ),
                );
                if (!controller.signal.aborted) {
                    savedCache.set(id, {
                        library: savedCache.get(id)?.library ?? [],
                        wishlist: savedCache.get(id)?.wishlist ?? [],
                        [list]: values.filter((album) =>
                            album.credits.some((credit) => credit.id === id),
                        ),
                    });
                    set({ items: values, pending: false, error: '' });
                }
            } catch (caught) {
                if (!controller.signal.aborted) {
                    set({
                        items: previous,
                        pending: false,
                        error:
                            caught instanceof Error
                                ? caught.message
                                : 'Saved albums could not be loaded. Please retry.',
                    });
                }
            }
        }
        void loadSaved(
            'library',
            readLibrary,
            setLibrary,
            savedCache.get(id)?.library ?? [],
        );
        void loadSaved(
            'wishlist',
            readWishlist,
            setWishlist,
            savedCache.get(id)?.wishlist ?? [],
        );
        return () => controller.abort();
    }, [id, attempt]);

    useEffect(() => {
        const controller = new AbortController();
        let current =
            attempt === 0 ? initial(id) : (cache.get(id) ?? initial(id));
        cache.set(id, current);
        const observedCatalogIds = new Set<string>();
        async function load() {
            setError('');
            setEligibilityError('');
            setEligibilityChecking(true);
            if (!current.eligibilityKnown) setEligibilityPending(true);
            void (async () => {
                try {
                    const evidenceResponse = await fetch(
                        `/api/artists/${id}/eligibility`,
                        {
                            signal: AbortSignal.any([
                                controller.signal,
                                AbortSignal.timeout(3000),
                            ]),
                        },
                    );
                    const evidence = z
                        .object({
                            ineligibleIds: z.array(albumIdSchema),
                            eligibleIds: z.array(albumIdSchema).default([]),
                        })
                        .parse(
                            await readLibraryResponse(
                                evidenceResponse,
                                'Saved album eligibility',
                            ),
                        );
                    if (controller.signal.aborted) return;
                    const eligibleIds = evidence.eligibleIds.filter(
                        (albumId) => !observedCatalogIds.has(albumId),
                    );
                    const ineligibleIds = evidence.ineligibleIds.filter(
                        (albumId) => !observedCatalogIds.has(albumId),
                    );
                    current = {
                        ...current,
                        eligibilityKnown: true,
                        pseudoOnlyIds: [
                            ...new Set([
                                ...current.pseudoOnlyIds.filter(
                                    (albumId) => !eligibleIds.includes(albumId),
                                ),
                                ...ineligibleIds,
                            ]),
                        ],
                        ineligibleIds: [
                            ...new Set([
                                ...current.ineligibleIds.filter(
                                    (albumId) => !eligibleIds.includes(albumId),
                                ),
                                ...ineligibleIds,
                            ]),
                        ],
                    };
                    cache.set(id, current);
                    setData(current);
                    setEligibilityPending(false);
                    setEligibilityChecking(false);
                } catch (caught) {
                    if (controller.signal.aborted) return;
                    setEligibilityPending(false);
                    setEligibilityChecking(false);
                    setEligibilityError(
                        caught instanceof Error
                            ? caught.message
                            : 'Saved album eligibility could not be loaded. Please retry.',
                    );
                }
            })();
            try {
                if (!current.artist) {
                    const response = await fetch(`/api/artists/${id}`, {
                        signal: controller.signal,
                    });
                    const parsed = artistSchema.safeParse(
                        await readCatalogResponse(response),
                    );
                    if (!parsed.success)
                        throw new Error(
                            'The catalog returned an invalid artist. Please retry.',
                        );
                    if (controller.signal.aborted) return;
                    current = { ...current, artist: parsed.data };
                    cache.set(id, current);
                    setData(current);
                }
                while (!current.complete) {
                    const response = await fetch(
                        `/api/artists/${id}/albums?offset=${current.offset}`,
                        { signal: controller.signal },
                    );
                    const parsed = pageSchema.safeParse(
                        await readCatalogResponse(response),
                    );
                    if (
                        !parsed.success ||
                        (parsed.data.nextOffset !== null &&
                            parsed.data.nextOffset <= current.offset)
                    )
                        throw new Error(
                            'The catalog returned an invalid discography page. Please retry.',
                        );
                    const page = parsed.data;
                    if (controller.signal.aborted) return;
                    for (const albumId of [
                        ...page.eligibleIds,
                        ...page.ineligibleIds,
                    ])
                        observedCatalogIds.add(albumId);
                    if (page.eligibilityError)
                        setEligibilityError(
                            'Saved album eligibility could not be saved. Please retry.',
                        );
                    const ids = new Set(
                        current.albums.map((album) => album.id),
                    );
                    const pseudoOnlyIds = [
                        ...new Set([
                            ...current.pseudoOnlyIds.filter(
                                (albumId) =>
                                    !page.eligibleIds.includes(albumId),
                            ),
                            ...page.pseudoOnlyIds,
                        ]),
                    ];
                    current = {
                        ...current,
                        albums: [
                            ...current.albums,
                            ...page.albums.filter(
                                (album) => !ids.has(album.id),
                            ),
                        ],
                        ineligibleIds: [
                            ...current.ineligibleIds.filter(
                                (albumId) =>
                                    !page.eligibleIds.includes(albumId) &&
                                    (!page.albums.some(
                                        (album) => album.id === albumId,
                                    ) ||
                                        pseudoOnlyIds.includes(albumId)),
                            ),
                            ...page.ineligibleIds,
                        ],
                        pseudoOnlyIds,
                        offset: page.nextOffset ?? page.total,
                        total: page.total,
                        complete: page.nextOffset === null,
                        staleAlbums:
                            page.nextOffset === null ? [] : current.staleAlbums,
                    };
                    cache.set(id, current);
                    setData(current);
                }
            } catch (caught) {
                if (!controller.signal.aborted)
                    setError(
                        caught instanceof Error
                            ? caught.message
                            : 'Discography could not be loaded. Please retry.',
                    );
            }
        }
        void load();
        return () => controller.abort();
    }, [id, attempt]);

    const savedEntries = [...library.items, ...wishlist.items];
    const savedAlbums = (eligibilityPending ? [] : savedEntries).filter(
        (album) => album.credits.some((credit) => credit.id === id),
    );
    const savedArtistName = savedAlbums
        .flatMap((album) => album.credits)
        .find((credit) => credit.id === id)?.name;
    const catalogIds = new Set(data.albums.map((album) => album.id));
    const ineligibleIds = new Set(data.ineligibleIds);
    const merged = new Map(
        [...data.staleAlbums, ...data.albums]
            .filter((album) => !ineligibleIds.has(album.id))
            .map((album) => [album.id, album]),
    );
    for (const album of savedAlbums)
        if (!merged.has(album.id) && !ineligibleIds.has(album.id))
            merged.set(album.id, album);
    const albums = sortDiscography([...merged.values()], sort);
    const visibleAlbums = filterDiscography(albums, filter);

    function refreshDiscography() {
        const current = cache.get(id) ?? data;
        const staleAlbums = [
            ...new Map(
                [...current.staleAlbums, ...current.albums].map((album) => [
                    album.id,
                    album,
                ]),
            ).values(),
        ];
        const refreshed = {
            ...current,
            albums: [],
            staleAlbums,
            offset: 0,
            total: null,
            complete: false,
        };
        cache.set(id, refreshed);
        setData(refreshed);
        setAttempt((value) => value + 1);
    }

    function rememberScrollPosition() {
        cache.set(id, { ...data, scroll: window.scrollY });
    }

    return (
        <section className='browse-page artist-discography'>
            <Link className='back-link' href='/search'>
                Back to search
            </Link>
            {(data.artist?.name || savedArtistName) && (
                <ArtistImage
                    id={id}
                    name={data.artist?.name ?? savedArtistName ?? ''}
                />
            )}
            {data.artist && (
                <>
                    <div className='artist-heading'>
                        <h1>{data.artist.name}</h1>
                        <CatalogSourceMenu
                            label={`Artist actions for ${data.artist.name}`}
                            metadata={{
                                title: 'Artist metadata',
                                values: {
                                    Name: { musicbrainz: data.artist.name },
                                    ...(data.artist.disambiguation
                                        ? {
                                              Disambiguation: {
                                                  musicbrainz:
                                                      data.artist
                                                          .disambiguation,
                                              },
                                          }
                                        : {}),
                                    ...(data.artist.type
                                        ? {
                                              Type: {
                                                  musicbrainz: data.artist.type,
                                              },
                                          }
                                        : {}),
                                    ...(data.artist.country
                                        ? {
                                              Country: {
                                                  musicbrainz:
                                                      data.artist.country,
                                              },
                                          }
                                        : {}),
                                },
                            }}
                            actions={[
                                {
                                    label: 'View Artist in MusicBrainz',
                                    href: musicBrainzUrl(
                                        'artist',
                                        data.artist.id,
                                    ),
                                },
                            ]}
                        />
                    </div>
                    <p className='muted'>
                        {[
                            data.artist.disambiguation,
                            data.artist.type,
                            data.artist.country,
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </p>
                </>
            )}
            {!data.artist && savedArtistName && (
                <div className='artist-heading'>
                    <h1>{savedArtistName}</h1>
                    <CatalogSourceMenu
                        label={`Artist actions for ${savedArtistName}`}
                        metadata={{
                            title: 'Artist metadata',
                            values: { Name: { unknown: savedArtistName } },
                        }}
                        actions={[]}
                    />
                </div>
            )}
            <h2>Discography</h2>
            <p className='search-status' role='status' aria-live='polite'>
                {error
                    ? `Discography incomplete. The last request failed. ${data.total === null ? 'Loading catalog...' : `Loaded ${data.offset} of ${data.total} catalog entries.`}`
                    : data.complete && eligibilityChecking
                      ? 'Catalog complete. Checking saved album eligibility...'
                      : data.complete && eligibilityError
                        ? 'Catalog complete. Saved album eligibility could not be verified.'
                        : data.complete
                          ? albums.length
                              ? 'Discography complete.'
                              : library.pending || wishlist.pending
                                ? 'Discography complete. Checking saved albums...'
                                : library.error || wishlist.error
                                  ? 'No catalog albums found. Saved albums could not be verified.'
                                  : 'No albums found.'
                          : `Discography incomplete. ${data.total === null ? 'Loading catalog...' : `Loaded ${data.offset} of ${data.total} catalog entries.`}`}
            </p>
            <div className='discography-controls'>
                <label className='search-field'>
                    Filter discography
                    <input
                        type='search'
                        value={filter}
                        maxLength={200}
                        onChange={(event) => {
                            const parsed = discographyFilterSchema.safeParse(
                                event.target.value,
                            );
                            if (parsed.success) setFilter(parsed.data);
                        }}
                        aria-label='Filter discography'
                    />
                </label>
                <label className='search-field'>
                    Sort discography
                    <select
                        value={sort}
                        onChange={(event) => {
                            const parsed = discographySortSchema.safeParse(
                                event.target.value,
                            );
                            if (parsed.success) setSort(parsed.data);
                        }}
                        aria-label='Sort discography'
                    >
                        <option value='year-desc'>Newest year first</option>
                        <option value='year-asc'>Oldest year first</option>
                        <option value='title'>Title A–Z</option>
                    </select>
                </label>
                <button
                    type='button'
                    className='button secondary-button'
                    onClick={refreshDiscography}
                >
                    Refresh discography
                </button>
            </div>
            {error && (
                <div role='alert'>
                    <p>{error}</p>
                    <button
                        type='button'
                        className='button secondary-button'
                        onClick={() => setAttempt((value) => value + 1)}
                    >
                        Retry
                    </button>
                </div>
            )}
            {eligibilityError && (
                <div role='alert'>
                    <p>{eligibilityError}</p>
                    <button
                        type='button'
                        className='button secondary-button'
                        onClick={() => setAttempt((value) => value + 1)}
                    >
                        Retry eligibility
                    </button>
                </div>
            )}
            {(library.pending || wishlist.pending) && (
                <p aria-live='polite'>Checking saved album status...</p>
            )}
            {(library.error || wishlist.error) && (
                <div role='alert'>
                    {library.error && <p>{library.error}</p>}
                    {wishlist.error && <p>{wishlist.error}</p>}
                    <button
                        type='button'
                        className='button secondary-button'
                        onClick={() => setAttempt((value) => value + 1)}
                    >
                        Retry saved albums
                    </button>
                </div>
            )}
            {visibleAlbums.length > 0 && (
                <ul
                    ref={listRef}
                    className='results browse-results'
                    aria-label='Discography'
                >
                    {visibleAlbums.map((album) => (
                        <li key={album.id}>
                            <div
                                className='album-card clickable-card'
                                onClick={(event) => {
                                    if (isCardInteractiveTarget(event.target))
                                        return;
                                    rememberScrollPosition();
                                    router.push(
                                        albumHref(
                                            album.id,
                                            `/artists/${id}`,
                                            id,
                                        ),
                                    );
                                }}
                            >
                                <AlbumArtwork
                                    id={album.id}
                                    transition
                                    edition={
                                        savedEntries.find(
                                            (item) => item.id === album.id,
                                        )?.editionId ?? 'standard'
                                    }
                                />
                                <span>
                                    <Link
                                        className='card-primary-link'
                                        href={albumHref(
                                            album.id,
                                            `/artists/${id}`,
                                            id,
                                        )}
                                        onPointerDown={rememberScrollPosition}
                                        onClick={(event) => {
                                            if (event.detail === 0)
                                                rememberScrollPosition();
                                        }}
                                    >
                                        <strong>{album.title}</strong>
                                    </Link>{' '}
                                    <DisplayedDiscogsFieldAttribution
                                        sources={album.metadataSources}
                                        field='title'
                                        url={discogsAlbumUrl(
                                            album.sourceIds?.discogs,
                                        )}
                                    />
                                    <span className='muted block'>
                                        <DisplayedDiscogsValue
                                            sources={album.metadataSources}
                                            field={
                                                album.credits?.length
                                                    ? 'credits'
                                                    : 'artist'
                                            }
                                            url={discogsAlbumUrl(
                                                album.sourceIds?.discogs,
                                            )}
                                        >
                                            <ArtistCredits
                                                credits={album.credits}
                                                fallback={album.artist}
                                                currentArtistId={id}
                                            />
                                        </DisplayedDiscogsValue>
                                        {album.year ? ' · ' : ''}
                                        {album.year && (
                                            <DisplayedDiscogsValue
                                                sources={album.metadataSources}
                                                field='year'
                                                url={discogsAlbumUrl(
                                                    album.sourceIds?.discogs,
                                                )}
                                            >
                                                {album.year}
                                            </DisplayedDiscogsValue>
                                        )}
                                    </span>
                                    {!library.pending &&
                                        library.items.some(
                                            (item) => item.id === album.id,
                                        ) && (
                                            <span className='browse-badge'>
                                                In Library
                                            </span>
                                        )}
                                    {!wishlist.pending &&
                                        wishlist.items.some(
                                            (item) => item.id === album.id,
                                        ) && (
                                            <span className='browse-badge'>
                                                On Wishlist
                                            </span>
                                        )}
                                    {data.complete &&
                                        !eligibilityChecking &&
                                        !eligibilityError &&
                                        !catalogIds.has(album.id) &&
                                        ((!library.pending &&
                                            library.items.some(
                                                (item) => item.id === album.id,
                                            )) ||
                                            (!wishlist.pending &&
                                                wishlist.items.some(
                                                    (item) =>
                                                        item.id === album.id,
                                                ))) && (
                                            <span className='browse-badge'>
                                                Saved-only
                                            </span>
                                        )}
                                </span>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
            {visibleAlbums.length === 0 && filter.trim() && (
                <p>No albums match this filter.</p>
            )}
        </section>
    );
}
