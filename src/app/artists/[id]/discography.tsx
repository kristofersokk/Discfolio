'use client';

import { collectionListLabels } from '@/library/release-collection';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
    useCallback,
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState,
    type MouseEvent,
} from 'react';
import { flushSync } from 'react-dom';
import { z } from 'zod';
import type { AlbumDetail, Artist } from '@/catalog/musicbrainz';
import type { ArtistDescription } from '@/catalog/artist-description';
import { albumIdSchema } from '@/catalog/schemas';
import {
    filterDiscography,
    sortDiscography,
    type DiscographySort,
} from '@/app/artists/discography-utils';
import { albumHref, artistHref } from '@/app/detail-navigation';
import {
    addDiscographyPage,
    DISCOGRAPHY_FRESH_FOR,
    replaceDiscography,
    type DiscographyContents,
} from '@/library/discography-pages';
import {
    albumMetadataSchema,
    type SavedAlbum,
    type WishedAlbum,
} from '@/library/schemas';
import { FilterField, SortField } from '@/components/molecules/browse-field';
import { AlbumArtwork } from '@/app/album-artwork';
import {
    BrowseCardSkeletons,
    SavedStatusSkeleton,
} from '@/app/browse-card-skeleton';
import { Button } from '@/components/atoms/button';
import { BackLink } from '@/components/molecules/back-link';
import { ArtistCredits } from '@/components/molecules/artist-credits';
import { isCardInteractiveTarget } from '@/app/card-navigation';
import { readCatalogResponse } from '@/app/catalog-response';
import { usePausableListAnimation } from '@/app/list-animation';
import { focusAfterRetry } from '@/app/retry-focus';
import { RefreshMenuItem } from '@/app/catalog-source-menu';
import { useToasts } from '@/app/toasts';
import {
    readLibrary,
    readLibraryResponse,
    readWishlist,
} from '@/app/library-response';
import { ArtistCard } from './artist-card';

const artistSchema = z.object({
    id: albumIdSchema,
    name: z.string(),
    disambiguation: z.string().nullable(),
    type: z.string().nullable(),
    country: z.string().nullable(),
});
const descriptionSchema = z.object({
    text: z.string(),
    title: z.string(),
    url: z.url().startsWith('https://en.wikipedia.org/wiki/'),
});
/** The Artist with what the server has stored, or with a new load's ID. */
const openedArtistSchema = artistSchema.extend({
    discography: z
        .object({
            albums: z.array(albumMetadataSchema),
            ineligibleIds: z.array(albumIdSchema),
            pseudoOnlyIds: z.array(albumIdSchema),
            lostAlbums: z.boolean(),
            freshFor: z.number().nonnegative(),
        })
        .optional(),
    load: z.string().optional(),
    description: descriptionSchema.nullish(),
    descriptionDue: z.boolean().default(false),
});
const descriptionAnswerSchema = z.object({
    description: descriptionSchema.nullable(),
});
const discographySortOptions = [
    { value: 'year-desc', label: 'Newest year first' },
    { value: 'year-asc', label: 'Oldest year first' },
    { value: 'title', label: 'Title A–Z' },
] as const;
const discographyFilterSchema = z.string().max(200);
const pageSchema = z.object({
    albums: z.array(albumMetadataSchema),
    ineligibleIds: z.array(albumIdSchema),
    pseudoOnlyIds: z.array(albumIdSchema).default([]),
    eligibleIds: z.array(albumIdSchema).default([]),
    eligibilityError: z.boolean().default(false),
    nextOffset: z.number().int().nonnegative().nullable(),
    total: z.number().int().nonnegative(),
    incomplete: z.boolean().default(false),
    /** On the last page: an Album came or went meanwhile, so one may miss. */
    changed: z.boolean().default(false),
});
type Discography = DiscographyContents & {
    artist: Artist | null;
    /** Null when the Artist has none, undefined while that is not known. */
    description: ArtistDescription | null | undefined;
    /** Whether the server has to look for the description. */
    descriptionDue: boolean;
    /**
     * Whether a Skeleton stands for it. Kept with the rest, so that the page has
     * the height it was left with when it is returned to.
     */
    descriptionPending: boolean;
    staleAlbums: AlbumDetail[];
    eligibilityKnown: boolean;
    /** Whether the load asks MusicBrainz also when a discography is stored. */
    refresh: boolean;
    /** Whether the Artist was answered, so that the pages can follow. */
    started: boolean;
    /** The server's ID of this load, under which it keeps the pages. */
    load: string | null;
    offset: number;
    total: number | null;
    /** Whether every page has loaded. */
    complete: boolean;
    /** When a complete one needs an update, by this browser's clock. */
    staleAt: number;
    scroll: number;
};
type SavedEligibility = { ineligibleIds: string[]; eligibleIds: string[] };
type SavedState<T> = { items: T[]; pending: boolean; error: string };
const eligibilitySchema = z.object({
    ineligibleIds: z.array(albumIdSchema),
    eligibleIds: z.array(albumIdSchema).default([]),
});
const catalogFailure = 'The catalog request failed. Please retry.';
const eligibilityFailure =
    'Saved album eligibility could not be loaded. Please retry.';
/** How long a Skeleton stands for a description that may not come. */
const DESCRIPTION_SKELETON_FOR = 3000;
const cache = new Map<string, Discography>();
const savedCache = new Map<
    string,
    { library: SavedAlbum[]; wishlist: WishedAlbum[] }
>();

function initial(id: string): Discography {
    return (
        cache.get(id) ?? {
            artist: null,
            description: undefined,
            descriptionDue: false,
            descriptionPending: false,
            albums: [],
            staleAlbums: [],
            eligibilityKnown: false,
            ineligibleIds: [],
            pseudoOnlyIds: [],
            lostAlbums: false,
            refresh: false,
            started: false,
            load: null,
            offset: 0,
            total: null,
            complete: false,
            staleAt: 0,
            scroll: 0,
        }
    );
}

/**
 * A request that says in a sentence that it got no answer, because the page
 * shows the message of what is thrown and the browser's own is no help.
 */
async function request(
    url: string,
    signal: AbortSignal,
    failure: string,
): Promise<Response> {
    try {
        return await fetch(url, { signal });
    } catch {
        throw new Error(failure);
    }
}

/** The same discography before its first page, still showing its Albums. */
function startedOver(current: Discography): Discography {
    return {
        ...current,
        albums: [],
        staleAlbums: [
            ...new Map(
                [...current.staleAlbums, ...current.albums].map((album) => [
                    album.id,
                    album,
                ]),
            ).values(),
        ],
        lostAlbums: false,
        descriptionPending: false,
        started: false,
        load: null,
        offset: 0,
        total: null,
        complete: false,
    };
}

/** What is known of saved Albums' eligibility, applied to the discography. */
function withSavedEligibility<T extends DiscographyContents>(
    contents: T,
    saved: SavedEligibility,
): T {
    const update = (ids: string[]) => [
        ...new Set([
            ...ids.filter((albumId) => !saved.eligibleIds.includes(albumId)),
            ...saved.ineligibleIds,
        ]),
    ];
    return {
        ...contents,
        ineligibleIds: update(contents.ineligibleIds),
        pseudoOnlyIds: update(contents.pseudoOnlyIds),
    };
}

export function ArtistDiscography({
    id,
    returnTo,
}: {
    id: string;
    /** The page to go back to, or null if there is none. */
    returnTo: string | null;
}) {
    const ownPath = artistHref(id, returnTo);
    const router = useRouter();
    const pathname = usePathname();
    const notify = useToasts();
    const [data, setData] = useState<Discography>(() => initial(id));
    const [error, setError] = useState('');
    const [eligibilityError, setEligibilityError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [refreshing, setRefreshing] = useState(false);
    // Counts the updates and refreshes, which look again for a missing image.
    const [imageLook, setImageLook] = useState(0);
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
    // Set until a refresh completes, across loads that another action restarts
    // and across failures, so that a Retry reports like the refresh.
    const refreshToReport = useRef(false);
    const [listRef, withoutListAnimation] =
        usePausableListAnimation<HTMLUListElement>();
    const statusLine = useRef<HTMLParagraphElement>(null);
    const sectionRef = useRef<HTMLElement>(null);
    const discographyHeading = useId();

    // Loads what is missing again. An unfinished refresh goes on as one.
    const restartLoad = useCallback(() => {
        if (refreshToReport.current) {
            // The new load clears the error too, but a refresh ends on an
            // error, so it must not see the previous one.
            setError('');
            setRefreshing(true);
        }
        setAttempt((value) => value + 1);
    }, []);

    const resumeIncompleteDiscovery = useCallback(() => {
        const current = cache.get(id);
        if (
            !current ||
            current.complete ||
            current.offset === resumeOffset.current
        )
            return;
        resumeOffset.current = current.offset;
        restartLoad();
    }, [id, restartLoad]);

    // Restore before React measures entering view transitions, which runs
    // after layout effects: a shared Album artwork outside the viewport at
    // that point loses its view-transition-name.
    useLayoutEffect(() => {
        window.scrollTo(0, cache.get(id)?.scroll ?? 0);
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

    // Keep the remembered position while the page settles: the Artist image,
    // saved album status, eligibility and list animations all change the
    // page height at unpredictable times after the return. Reapplying after
    // every resize, until the person scrolls, clicks or types, leaves the
    // page where it was left once it has settled.
    useEffect(() => {
        const section = sectionRef.current;
        if (!section) return;
        const observer = new ResizeObserver(() => {
            const scroll = scrollToRestore.current;
            if (scroll !== null && window.scrollY !== scroll)
                window.scrollTo(0, scroll);
        });
        observer.observe(section);
        return () => observer.disconnect();
    }, [id]);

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
                const label = collectionListLabels[list];
                const response = await request(
                    `/api/${list}`,
                    controller.signal,
                    `${label} request failed. Please retry.`,
                );
                const values = read(await readLibraryResponse(response, label));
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
        let savedEligibility: SavedEligibility | null = null;

        function observe(page: z.infer<typeof pageSchema>) {
            for (const albumId of [...page.eligibleIds, ...page.ineligibleIds])
                observedCatalogIds.add(albumId);
        }

        async function fetchArtist(refresh: boolean) {
            const response = await request(
                `/api/artists/${id}${refresh ? '?refresh=1' : ''}`,
                controller.signal,
                catalogFailure,
            );
            const parsed = openedArtistSchema.safeParse(
                await readCatalogResponse(response),
            );
            if (!parsed.success)
                throw new Error(
                    'The catalog returned an invalid artist. Please retry.',
                );
            if (refresh && !controller.signal.aborted)
                setImageLook((value) => value + 1);
            const {
                discography,
                load = null,
                description,
                descriptionDue,
                ...artist
            } = parsed.data;
            // What is shown stays when the server does not know it.
            const known =
                description === undefined ? current.description : description;
            return {
                discography,
                load,
                opened: {
                    artist,
                    description: known,
                    descriptionDue,
                    descriptionPending: descriptionDue && known === undefined,
                },
            };
        }

        /** The page at an offset, or null when the server lost the load. */
        async function fetchPage(offset: number, load: string | null) {
            const response = await request(
                `/api/artists/${id}/albums?offset=${offset}${load === null ? '' : `&load=${encodeURIComponent(load)}`}`,
                controller.signal,
                catalogFailure,
            );
            if (response.status === 409) return null;
            const parsed = pageSchema.safeParse(
                await readCatalogResponse(response),
            );
            if (
                !parsed.success ||
                (parsed.data.nextOffset !== null &&
                    parsed.data.nextOffset <= offset)
            )
                throw new Error(
                    'The catalog returned an invalid discography page. Please retry.',
                );
            return parsed.data;
        }

        /**
         * Shows an update. When the list begins above the window, the Albums in
         * view stay where they are, and otherwise the changes are animated.
         * Returns how far the page was scrolled for that.
         */
        function inPlace(update: () => void): number {
            const cards = [
                ...(sectionRef.current?.querySelectorAll(
                    '.browse-results .album-card',
                ) ?? []),
            ].map((card) => ({ card, box: card.getBoundingClientRect() }));
            if (!cards[0] || cards[0].box.top >= 0) {
                update();
                return 0;
            }
            let moved = 0;
            withoutListAnimation(() => {
                flushSync(update);
                const kept = cards.find(
                    ({ card, box }) => box.bottom > 0 && card.isConnected,
                );
                if (!kept) return;
                moved = kept.card.getBoundingClientRect().top - kept.box.top;
                window.scrollBy({ top: moved, behavior: 'instant' });
                if (scrollToRestore.current !== null)
                    scrollToRestore.current = window.scrollY;
            });
            return moved;
        }

        /** Shows what changed without the visitor asking for it. */
        function showChanged(changed: Discography) {
            const moved = inPlace(() => setData(changed));
            // An Album may have been opened just now.
            const scroll = cache.get(id)?.scroll ?? 0;
            current = { ...changed, scroll: scroll && scroll + moved };
            cache.set(id, current);
        }

        /**
         * Shows the description once the server has found it. A failure changes
         * and says nothing: it stays due, so the next visit tries again.
         */
        async function lookForDescription() {
            if (!current.descriptionDue) return;
            // The page is gone from the window a moment before its requests are
            // stopped. A change then could not keep the remembered position right.
            const left = () =>
                controller.signal.aborted || !sectionRef.current?.isConnected;
            const removeSkeleton = () => {
                if (current.descriptionPending && !left())
                    showChanged({ ...current, descriptionPending: false });
            };
            const timer = window.setTimeout(
                removeSkeleton,
                DESCRIPTION_SKELETON_FOR,
            );
            try {
                const response = await fetch(`/api/artists/${id}/description`, {
                    signal: controller.signal,
                });
                if (!response.ok) {
                    // An unread body would keep the request open.
                    await response.body?.cancel();
                    throw new Error('No description.');
                }
                const { description } = descriptionAnswerSchema.parse(
                    await response.json(),
                );
                if (left()) return;
                showChanged({
                    ...current,
                    description,
                    descriptionDue: false,
                    descriptionPending: false,
                });
            } catch {
                removeSkeleton();
            } finally {
                window.clearTimeout(timer);
            }
        }

        /**
         * Replaces an old stored discography once all of it has arrived. A
         * failure changes and says nothing: it stays old, so the next visit
         * tries again.
         */
        async function updateInBackground() {
            try {
                const { opened, load } = await fetchArtist(true);
                if (controller.signal.aborted) return;
                current = {
                    ...current,
                    ...opened,
                    artist: current.artist,
                    descriptionPending: current.descriptionPending,
                };
                void lookForDescription();
                const pages: z.infer<typeof pageSchema>[] = [];
                for (let offset: number | null = 0; offset !== null;) {
                    const page = await fetchPage(offset, load);
                    if (!page) return;
                    pages.push(page);
                    offset = page.nextOffset;
                }
                if (pages.at(-1)?.changed) return;
                if (controller.signal.aborted) return;
                pages.forEach(observe);
                showChanged({
                    ...current,
                    ...replaceDiscography(current, pages),
                    artist: opened.artist,
                    staleAt: Date.now() + DISCOGRAPHY_FRESH_FOR,
                });
            } catch {
                // What is shown stays.
            }
        }

        async function load() {
            setError('');
            setEligibilityError('');
            setEligibilityChecking(true);
            if (!current.eligibilityKnown) setEligibilityPending(true);
            void (async () => {
                try {
                    const parsed = eligibilitySchema.safeParse(
                        await readLibraryResponse(
                            await request(
                                `/api/artists/${id}/eligibility`,
                                AbortSignal.any([
                                    controller.signal,
                                    AbortSignal.timeout(3000),
                                ]),
                                eligibilityFailure,
                            ),
                            'Saved album eligibility',
                        ),
                    );
                    if (!parsed.success) throw new Error(eligibilityFailure);
                    const evidence = parsed.data;
                    if (controller.signal.aborted) return;
                    const unobserved = (albumId: string) =>
                        !observedCatalogIds.has(albumId);
                    savedEligibility = {
                        ineligibleIds:
                            evidence.ineligibleIds.filter(unobserved),
                        eligibleIds: evidence.eligibleIds.filter(unobserved),
                    };
                    current = {
                        ...withSavedEligibility(current, savedEligibility),
                        eligibilityKnown: true,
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
                            : eligibilityFailure,
                    );
                }
            })();
            // Otherwise the Artist is asked for first, and says whether to look.
            if (current.started || current.complete) void lookForDescription();
            try {
                let lostLoad = false;
                while (!current.complete) {
                    if (!current.started) {
                        const { opened, discography, load } = await fetchArtist(
                            current.refresh,
                        );
                        if (controller.signal.aborted) return;
                        if (discography) {
                            const { freshFor, ...contents } = discography;
                            current = {
                                ...current,
                                ...contents,
                                ...opened,
                                staleAlbums: [],
                                complete: true,
                                staleAt: Date.now() + freshFor,
                            };
                            if (savedEligibility)
                                current = withSavedEligibility(
                                    current,
                                    savedEligibility,
                                );
                        } else
                            current = {
                                ...current,
                                ...opened,
                                load,
                                started: true,
                            };
                        cache.set(id, current);
                        setData(current);
                        void lookForDescription();
                        continue;
                    }
                    const page = await fetchPage(current.offset, current.load);
                    if (controller.signal.aborted) return;
                    if (!page) {
                        if (lostLoad)
                            throw new Error(
                                'Discography could not be loaded. Please retry.',
                            );
                        lostLoad = true;
                        current = startedOver(current);
                        cache.set(id, current);
                        setData(current);
                        continue;
                    }
                    observe(page);
                    if (page.eligibilityError)
                        setEligibilityError(
                            'Saved album eligibility could not be saved. Please retry.',
                        );
                    current = {
                        ...current,
                        ...addDiscographyPage(current, page),
                        offset: page.nextOffset ?? page.total,
                        total: page.total,
                        complete: page.nextOffset === null,
                        // One that may miss an Album is updated at once, and
                        // if that fails too, at the next visit.
                        staleAt: page.changed
                            ? 0
                            : Date.now() + DISCOGRAPHY_FRESH_FOR,
                        staleAlbums:
                            page.nextOffset === null ? [] : current.staleAlbums,
                    };
                    cache.set(id, current);
                    setData(current);
                }
                if (refreshToReport.current && !controller.signal.aborted) {
                    refreshToReport.current = false;
                    notify(
                        current.lostAlbums
                            ? 'Discography refreshed. Some albums could not be read.'
                            : 'Discography refreshed.',
                    );
                }
                if (Date.now() >= current.staleAt) await updateInBackground();
            } catch (caught) {
                if (controller.signal.aborted) return;
                setError(
                    caught instanceof Error
                        ? caught.message
                        : 'Discography could not be loaded. Please retry.',
                );
                if (refreshToReport.current)
                    notify('Discography refresh failed.', 'error');
            }
        }
        void load();
        return () => controller.abort();
    }, [id, attempt, notify, withoutListAnimation]);

    // A refresh runs until the catalog is complete again or a request fails.
    if (refreshing && (data.complete || error)) setRefreshing(false);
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
    const savedPending = library.pending || wishlist.pending;
    // One that lost an Album has loaded, but is not complete.
    const done = data.lostAlbums ? 'loaded' : 'complete';
    const lostNote = data.lostAlbums
        ? ' Some albums from MusicBrainz could not be read.'
        : '';
    const statusText = error
        ? `Discography incomplete. The last request failed.${data.total === null ? '' : ` Loaded ${data.offset} of ${data.total} catalog entries.`}`
        : data.complete && eligibilityChecking
          ? `Catalog ${done}. Checking saved album eligibility...`
          : data.complete && eligibilityError
            ? `Catalog ${done}. Saved album eligibility could not be verified.${lostNote}`
            : data.complete
              ? albums.length
                  ? `Discography ${done}.${lostNote}`
                  : savedPending
                    ? `Discography ${done}. Checking saved albums...`
                    : library.error || wishlist.error
                      ? `No catalog albums found. Saved albums could not be verified.${lostNote}`
                      : `No albums found.${lostNote}`
              : `Discography incomplete. ${data.total === null ? 'Loading catalog...' : `Loaded ${data.offset} of ${data.total} catalog entries.`}`;
    const loadingCatalog = !data.complete && !error;
    // Loading messages are announced but not shown, and so is the status of a
    // complete discography, which needs no line. Results and failures are shown.
    const statusUnseen =
        !error &&
        (loadingCatalog ||
            eligibilityChecking ||
            (!eligibilityError &&
                (albums.length ? !data.lostAlbums : savedPending)));
    const refreshText = !(refreshing && loadingCatalog)
        ? null
        : data.total === null
          ? 'Refreshing discography...'
          : `Refreshing discography: ${data.offset} of ${data.total} catalog entries loaded...`;

    function refreshDiscography() {
        const refreshed = {
            ...startedOver(cache.get(id) ?? data),
            refresh: true,
        };
        cache.set(id, refreshed);
        setData(refreshed);
        refreshToReport.current = true;
        restartLoad();
    }

    function retry(event: MouseEvent<HTMLElement>) {
        focusAfterRetry(event.currentTarget, statusLine.current);
        restartLoad();
    }

    function rememberScrollPosition() {
        cache.set(id, { ...data, scroll: window.scrollY });
    }

    return (
        <section ref={sectionRef} className='browse-page artist-discography'>
            <BackLink returnTo={returnTo} />
            <ArtistCard
                id={id}
                artist={data.artist}
                savedName={savedArtistName}
                loading={loadingCatalog}
                description={data.description}
                descriptionPending={data.descriptionPending}
                imageLook={imageLook}
            >
                <RefreshMenuItem
                    label='Refresh discography'
                    refreshing={loadingCatalog}
                    onClick={refreshDiscography}
                />
            </ArtistCard>
            <section
                className='discography-card'
                aria-labelledby={discographyHeading}
            >
                <h2 id={discographyHeading}>Discography</h2>
                <p
                    ref={statusLine}
                    className='search-status'
                    role='status'
                    aria-live='polite'
                    tabIndex={-1}
                >
                    {refreshText ??
                        (statusUnseen ? (
                            <span className='sr-only'>{statusText}</span>
                        ) : (
                            statusText
                        ))}
                </p>
                <div className='discography-controls'>
                    <FilterField
                        label='Filter discography'
                        placeholder='Title or artist'
                        value={filter}
                        maxLength={200}
                        onValueChange={(value) => {
                            const parsed =
                                discographyFilterSchema.safeParse(value);
                            if (parsed.success) setFilter(parsed.data);
                        }}
                    />
                    <SortField
                        options={discographySortOptions}
                        value={sort}
                        onValueChange={setSort}
                    />
                </div>
                {error && (
                    <div role='alert'>
                        <p>{error}</p>
                        <Button type='button' variant='filled' onClick={retry}>
                            Retry
                        </Button>
                    </div>
                )}
                {eligibilityError && (
                    <div role='alert'>
                        <p>{eligibilityError}</p>
                        <Button type='button' variant='filled' onClick={retry}>
                            Retry eligibility
                        </Button>
                    </div>
                )}
                <p className='sr-only' aria-live='polite'>
                    {savedPending
                        ? 'Checking saved album status...'
                        : library.error || wishlist.error
                          ? ''
                          : 'Saved album status checked.'}
                </p>
                {(library.error || wishlist.error) && (
                    <div role='alert'>
                        {library.error && <p>{library.error}</p>}
                        {wishlist.error && <p>{wishlist.error}</p>}
                        <Button type='button' variant='filled' onClick={retry}>
                            Retry saved albums
                        </Button>
                    </div>
                )}
                {(visibleAlbums.length > 0 || loadingCatalog) && (
                    <ul
                        ref={listRef}
                        className='results browse-results'
                        aria-label='Discography'
                        aria-busy={loadingCatalog}
                        // Before any link or card in the list opens its page.
                        onClickCapture={rememberScrollPosition}
                    >
                        {visibleAlbums.map((album) => (
                            <li key={album.id}>
                                <div
                                    className='album-card clickable-card'
                                    onClick={(event) => {
                                        if (
                                            isCardInteractiveTarget(
                                                event.target,
                                            )
                                        )
                                            return;
                                        router.push(
                                            albumHref(album.id, ownPath),
                                        );
                                    }}
                                >
                                    <AlbumArtwork
                                        id={album.id}
                                        title={album.title}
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
                                            href={albumHref(album.id, ownPath)}
                                        >
                                            <strong>{album.title}</strong>
                                        </Link>
                                        <AlbumCardDetails
                                            album={album}
                                            artistId={id}
                                            ownPath={ownPath}
                                        />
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
                                            !data.lostAlbums &&
                                            !eligibilityChecking &&
                                            !eligibilityError &&
                                            !catalogIds.has(album.id) &&
                                            ((!library.pending &&
                                                library.items.some(
                                                    (item) =>
                                                        item.id === album.id,
                                                )) ||
                                                (!wishlist.pending &&
                                                    wishlist.items.some(
                                                        (item) =>
                                                            item.id ===
                                                            album.id,
                                                    ))) && (
                                                <span className='browse-badge'>
                                                    Saved-only
                                                </span>
                                            )}
                                        {savedPending && (
                                            <SavedStatusSkeleton />
                                        )}
                                    </span>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
                {loadingCatalog && (
                    <BrowseCardSkeletons
                        count={visibleAlbums.length ? 3 : 6}
                        continued={visibleAlbums.length > 0}
                    />
                )}
                {visibleAlbums.length === 0 && filter.trim() && (
                    <p>No albums match this filter.</p>
                )}
            </section>
        </section>
    );
}

/**
 * The Artists and year under an Album's title. An Album by the page's Artist
 * alone leaves the name out; one by several Artists names them all.
 */
function AlbumCardDetails({
    album,
    artistId,
    ownPath,
}: {
    album: AlbumDetail;
    artistId: string;
    ownPath: string;
}) {
    const byArtistAlone =
        album.credits.length === 1 && album.credits[0]?.id === artistId;
    if (byArtistAlone && !album.year) return null;
    return (
        <span className='muted block' data-slot='card-artist'>
            {byArtistAlone ? (
                album.year
            ) : (
                <ArtistCredits
                    credits={album.credits}
                    fallback={album.artist}
                    year={album.year}
                    currentArtistId={artistId}
                    ownPath={ownPath}
                />
            )}
        </span>
    );
}
