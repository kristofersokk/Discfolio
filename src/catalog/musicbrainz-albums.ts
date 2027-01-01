import { albumIdSchema, albumSearchSchema } from './schemas.ts';
import { z } from 'zod';
import {
    zArtistCredit,
    zBrowseReleasesResponse,
    zMbid,
    zRelease,
    zReleaseGroup,
    zSearchReleaseGroupsResponse,
} from './musicbrainz-schemas.gen.ts';
import { lostItems, lostParts, receivedCount } from './musicbrainz-response.ts';
import {
    albumMetadataFields,
    metadataProvenance,
    metadataValuesForAlbum,
    type MetadataProvenance,
    type MetadataValues,
    type SourceIdentifiers,
} from '@/library/metadata';
import type { artistCreditSchema } from '@/library/schemas';
import { CatalogError } from './catalog-error.ts';
import {
    PAGE_SIZE,
    REFRESH_REQUEST_BUDGET,
    type MusicBrainzRequest,
    requestValidated,
    count,
    terms,
} from './musicbrainz-request.ts';

export type Album = {
    id: string;
    title: string;
    artist: string;
    year: string | null;
    credits?: z.infer<typeof artistCreditSchema>[];
    metadataSources?: MetadataProvenance | undefined;
    metadataValues?: MetadataValues | undefined;
    sourceIds?: SourceIdentifiers | undefined;
};

export type AlbumDetail = Album & {
    credits: z.infer<typeof artistCreditSchema>[];
};

export type AlbumSearchPage = {
    albums: Album[];
    nextOffset: number | null;
    /**
     * Whether parsing dropped an Album of this page. A page saved before this
     * was recorded lacks it.
     */
    incomplete?: boolean;
    cacheState?: 'live' | 'fresh' | 'stale';
    cachedAt?: string;
};

type ArtistCredits = z.output<typeof zArtistCredit>[] | undefined;

// A Release of a Release Group, as Release Group searches and `inc=releases`
// list them.
export const groupReleaseSchema = zRelease.pick({ status: true });

type GroupReleases = z.output<typeof groupReleaseSchema>[] | undefined;

const albumSchema = zReleaseGroup.extend({
    id: zMbid,
    title: z.string(),
    'primary-type': z.string(),
    releases: z.array(groupReleaseSchema).optional(),
});

type AlbumGroup = z.output<typeof albumSchema>;

export const albumWithCreditsSchema = albumSchema.extend({
    'artist-credit': z.array(zArtistCredit),
});

function artistCredit(credits: ArtistCredits): string {
    const names = (credits ?? []).map(
        (credit) =>
            (credit.name ?? credit.artist?.name ?? '') +
            (credit.joinphrase ?? ''),
    );
    return names.join('') || 'Unknown artist';
}

export function artistCredits(credits: ArtistCredits): AlbumDetail['credits'] {
    return (credits ?? []).flatMap((credit) => {
        const name = credit.name ?? credit.artist?.name ?? '';
        if (!name) return [];
        return [
            {
                id: credit.artist?.id ?? null,
                name,
                joinPhrase: credit.joinphrase ?? '',
            },
        ];
    });
}

export function isPseudoOnly(group: {
    count?: number | undefined;
    releases?: GroupReleases;
}): boolean {
    const releases = group.releases;
    return (
        releases !== undefined &&
        releases.length > 0 &&
        group.count === releases.length &&
        releases.every((release) => release.status === 'Pseudo-Release')
    );
}

export function parseAlbum(
    group: AlbumGroup & { 'artist-credit'?: ArtistCredits },
): Album {
    const date = group['first-release-date'];
    const credits = artistCredits(group['artist-credit']);
    const album = {
        id: group.id,
        title: group.title,
        artist: artistCredit(group['artist-credit']),
        year:
            date !== undefined && /^\d{4}/u.test(date)
                ? date.slice(0, 4)
                : null,
        ...(credits.some((credit) => credit.id !== null) ? { credits } : {}),
    };
    return {
        ...album,
        metadataSources: metadataProvenance(
            metadataValuesForAlbum(album, 'musicbrainz'),
            albumMetadataFields,
        ),
    };
}

const albumLookup = {
    inc: 'artist-credits',
    schema: albumWithCreditsSchema,
    label: 'Release Group',
    invalid: 'MusicBrainz returned an invalid album. Please retry.',
} satisfies MusicBrainzRequest<z.ZodType>;

export async function getAlbumForRefresh(
    id: string,
    bounded = false,
): Promise<{
    album: AlbumDetail;
    /**
     * Whether the credits can replace stored ones: parsing dropped no part of
     * them, and each has a name and an Artist ID, also when MusicBrainz is
     * what left it out.
     */
    creditsComplete: boolean;
}> {
    const parsed = albumIdSchema.safeParse(id);
    if (!parsed.success) throw new CatalogError('Invalid album ID.', 400);
    id = parsed.data;
    const data = await requestValidated(
        `release-group/${id}`,
        new URLSearchParams({ fmt: 'json' }),
        albumLookup,
        bounded ? REFRESH_REQUEST_BUDGET : undefined,
    );
    const album = parseAlbum(data);
    if (data['primary-type'] !== 'Album' || album.id !== id) {
        throw new CatalogError('Album not found in MusicBrainz.', 404);
    }
    const rawCredits = data['artist-credit'];
    const credits = artistCredits(rawCredits);
    return {
        album: { ...album, credits },
        creditsComplete:
            rawCredits.length > 0 &&
            !lostParts(rawCredits) &&
            rawCredits.length === credits.length &&
            credits.every(
                (credit) => credit.id !== null && credit.name.trim().length > 0,
            ),
    };
}

export async function getAlbum(id: string): Promise<AlbumDetail> {
    return (await getAlbumForRefresh(id)).album;
}

const releaseEligibilityBrowse = {
    schema: zBrowseReleasesResponse.pick({ 'release-count': true }).extend({
        'release-count': count,
        releases: z.array(groupReleaseSchema),
    }),
    label: 'Release browse',
    invalid: 'MusicBrainz returned an incomplete release page. Please retry.',
} satisfies MusicBrainzRequest<z.ZodType>;

export async function browseReleaseEligibilityPage(
    id: string,
    offset: number,
    bounded = false,
): Promise<{
    eligible: boolean;
    sawPseudo: boolean;
    unknown: boolean;
    nextOffset: number | null;
}> {
    const data = await requestValidated(
        'release',
        new URLSearchParams({
            'release-group': id,
            fmt: 'json',
            limit: '100',
            offset: String(offset),
        }),
        releaseEligibilityBrowse,
        bounded ? REFRESH_REQUEST_BUDGET : undefined,
    );
    const received = receivedCount(data.releases);
    if (received === 0 && offset < data['release-count'])
        throw new CatalogError(releaseEligibilityBrowse.invalid, 502);
    let eligible = false;
    let sawPseudo = false;
    // A dropped Release may be the one that makes the Album eligible.
    let unknown = received === 0 || received > data.releases.length;
    for (const release of data.releases) {
        if (!release.status?.trim()) {
            unknown = true;
            continue;
        }
        if (release.status !== 'Pseudo-Release') eligible = true;
        else sawPseudo = true;
    }
    const next = offset + received;
    return {
        eligible,
        sawPseudo,
        unknown,
        nextOffset: next < data['release-count'] ? next : null,
    };
}

export async function releaseEligibility(
    id: string,
): Promise<'eligible' | 'ineligible' | 'unknown'> {
    let offset = 0;
    let sawPseudo = false;
    let unknown = false;
    for (;;) {
        const page = await browseReleaseEligibilityPage(id, offset);
        if (page.eligible) return 'eligible';
        sawPseudo ||= page.sawPseudo;
        unknown ||= page.unknown;
        if (page.nextOffset === null)
            return sawPseudo && !unknown ? 'ineligible' : 'unknown';
        offset = page.nextOffset;
    }
}

const albumSearch = {
    schema: zSearchReleaseGroupsResponse.pick({ count: true }).extend({
        count,
        'release-groups': z.array(
            albumSchema.extend({
                // Search results only: how many Releases the Release Group has.
                count: z.int().optional(),
            }),
        ),
    }),
    label: 'Release Group search',
    invalid: 'MusicBrainz returned an invalid search response. Please retry.',
} satisfies MusicBrainzRequest<z.ZodType>;

export async function searchAlbums(
    input: unknown,
    signal?: AbortSignal,
): Promise<AlbumSearchPage> {
    const parsed = albumSearchSchema.safeParse(input);
    if (!parsed.success) {
        throw new CatalogError(
            parsed.error.issues[0]?.message ?? 'Invalid search input.',
            400,
        );
    }
    const search = parsed.data;
    const clauses = [
        ...terms(search.query, ['artist', 'releasegroup']),
        ...terms(search.artist, ['artist']),
        ...terms(search.album, ['releasegroup']),
    ];
    const data = await requestValidated(
        'release-group',
        new URLSearchParams({
            query: `primarytype:album AND ${clauses.join(' AND ')}`,
            fmt: 'json',
            limit: String(PAGE_SIZE),
            offset: String(search.offset),
        }),
        albumSearch,
        undefined,
        signal,
    );
    const groups = data['release-groups'];
    const received = receivedCount(groups);
    if (groups.length === 0 && search.offset < data.count) {
        throw new CatalogError(
            'MusicBrainz returned an incomplete search page. Please retry.',
            502,
        );
    }
    const albums: Album[] = [];
    for (const group of groups) {
        const album = parseAlbum(group);
        if (group['primary-type'] !== 'Album' || isPseudoOnly(group)) continue;
        albums.push(album);
    }

    const next = search.offset + received;
    return {
        albums,
        nextOffset: received > 0 && next < data.count ? next : null,
        incomplete: lostItems(groups),
    };
}
