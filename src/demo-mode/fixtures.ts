import { realCatalogFixtures } from './real-catalog-fixtures.ts';

type OwnedFormat = 'vinyl' | 'cd' | 'digital' | 'cassette';

type PreviewReleaseCase =
    | 'standard'
    | 'deluxe'
    | 'limited-placeholder'
    | 'gatefold-placeholder'
    | 'box-set'
    | 'multiformat';

type PreviewArtExpectation = 'available' | 'missing';

export type PreviewAlbum = {
    id: string;
    title: string;
    firstReleaseDate: string;
    primaryType: 'Album';
    artistId: string | null;
    artistName: string;
    ownedFormat: OwnedFormat;
    wishlistFormats: OwnedFormat[];
    libraryReleaseId: string | null;
    wishlistReleaseId: string | null;
};

export type PreviewArtist = {
    id: string;
    name: string;
    disambiguation: string | null;
    type: string | null;
    country: string | null;
};

export type PreviewRelease = {
    id: string;
    albumId: string;
    title: string;
    status: string | null;
    date: string | null;
    country: string | null;
    formats: string[];
    /**
     * Per disc, in the order of `formats`: its title and the MusicBrainz
     * recordings on its tracks. Discs are listed without tracks when absent.
     */
    tracklist?: { title: string | null; recordings: string[] }[];
    /** What tells the Release apart, as MusicBrainz lists it; unknown when absent. */
    identification?: {
        packaging: string;
        disambiguation: string;
        barcode: string;
        labels: { name: string; catalogNumber: string | null }[];
        quality: 'low' | 'normal' | 'high';
    };
    case: PreviewReleaseCase;
    sourceUrl: string;
    artwork: PreviewArtExpectation;
};

const ownedFormats: OwnedFormat[] = ['vinyl', 'cd', 'digital', 'cassette'];
const rayeId = '8be564c3-dfba-440b-af8c-4ffbceeef45e';
// Recordings of THIS MUSIC MAY CONTAIN HOPE., as MusicBrainz lists them on
// its vinyl sides; every Release of the Album has the same 17.
const hopeActsOneAndTwo = [
    '87f2c4a5-38f0-4696-a209-9859c834b60e',
    '704af354-e3f0-45e2-92e9-7c84b5c66b04',
    '72ac3944-dcbe-4fd2-a486-934eef5ba9ae',
    '16c59191-53ab-42c7-9840-cb22b750e1f5',
    '8e5dd210-743f-4fd8-94c7-b2f23a7d8da6',
    '9359a321-0ab5-4d5b-b2c0-d315833db7a1',
    '4b71a192-ece1-4faf-8003-8b04643cac3a',
    '65593cc9-f3d4-4845-9e2b-aae16c4a21bd',
];
const hopeActsThreeAndFour = [
    '1bf257a3-ff32-4cde-a9a5-d37dd0c0b99d',
    'e7716dc1-66a2-4870-ac39-1553b76467fb',
    '78149772-074c-4bef-92ec-5fd8739f8d27',
    'ded96e06-6cb4-40f1-8fb4-1e86f62359f8',
    '8493b88b-faf1-4735-b329-2366ad52b955',
    '421ccc2b-98d8-426a-9bca-aa4902dd664b',
    'b08cf70d-03ab-410b-973b-731985502135',
    '10a0dfe7-ccf1-4921-a75e-c8cc6ab6fc36',
    '138ac86c-bad9-40b2-8064-27d1728bca0c',
];

// Recordings of Full Circle, as MusicBrainz lists them on its CD; the
// Deluxe digital Release adds "Take 1".
const fullCircleRecordings = [
    'bb3c484d-b34d-48dd-bc9a-355385f33858',
    '0d3dd361-3159-487c-915c-19e897caf246',
    '0f12dd38-1b71-4c2e-8645-16a4f4c30b23',
    'c6361244-b2db-4009-bf9e-8ec61bab1e4e',
    'd68a28b6-5095-4dfb-972d-db261efd2080',
    '897dce58-a9a8-4613-9f28-2c59f490c854',
    '02d0fc03-616f-4340-9bf1-72a63142bd96',
    '103ce3b2-a863-423d-b7fe-1d0ffbb7f7a8',
    '24aea253-5e95-4705-96a4-fc2d010af09a',
    'cce17215-8904-4773-8c76-5b87e3a4c64f',
    'f1eb58c5-df70-45a3-a729-0105ad004282',
];

export const previewReleases: PreviewRelease[] = [
    {
        id: 'ef2dba2a-e41f-4ba3-bff8-8287534facf0',
        albumId: 'ae1ff272-3682-4e39-8f9b-2a9eb30eddc3',
        title: 'THIS MUSIC MAY CONTAIN HOPE.',
        status: 'Official',
        date: '2026-03-27',
        country: 'XE',
        formats: ['12" Vinyl', '12" Vinyl'],
        tracklist: [
            {
                title: 'Act I (Autumn) / Act II (Winter)',
                recordings: hopeActsOneAndTwo,
            },
            {
                title: 'Act III (Spring) / Act IV (Summer)',
                recordings: hopeActsThreeAndFour,
            },
        ],
        identification: {
            packaging: 'Gatefold Cover',
            disambiguation: 'marigold yellow vinyl',
            barcode: '199806983331',
            labels: [{ name: 'Human Re Sources', catalogNumber: 'TMMCHLP01' }],
            quality: 'normal',
        },
        case: 'standard',
        sourceUrl:
            'https://musicbrainz.org/release/ef2dba2a-e41f-4ba3-bff8-8287534facf0',
        artwork: 'available',
    },
    {
        id: 'f7d8f88a-752d-4a93-b5d1-520018ba8891',
        albumId: 'ae1ff272-3682-4e39-8f9b-2a9eb30eddc3',
        title: 'THIS MUSIC MAY CONTAIN HOPE.',
        status: 'Official',
        date: '2026-03-27',
        country: 'XE',
        formats: ['CD'],
        tracklist: [
            {
                title: null,
                recordings: [...hopeActsOneAndTwo, ...hopeActsThreeAndFour],
            },
        ],
        identification: {
            packaging: 'Jewel Case',
            disambiguation: '',
            barcode: '199806975411',
            labels: [{ name: 'Human Re Sources', catalogNumber: '[none]' }],
            quality: 'normal',
        },
        case: 'standard',
        sourceUrl:
            'https://musicbrainz.org/release/f7d8f88a-752d-4a93-b5d1-520018ba8891',
        artwork: 'available',
    },
    {
        id: '8a503784-648b-4638-98f6-6d3ba624d198',
        albumId: 'e6c09cdc-f128-4c56-a00e-a1a1872947fb',
        title: 'Full Circle',
        status: 'Official',
        date: '2026-03-27',
        country: 'XW',
        formats: ['CD'],
        tracklist: [{ title: null, recordings: fullCircleRecordings }],
        case: 'standard',
        sourceUrl:
            'https://musicbrainz.org/release/8a503784-648b-4638-98f6-6d3ba624d198',
        artwork: 'available',
    },
    {
        id: '85915680-f469-4ab7-bcc5-5c7a4fe7c50c',
        albumId: 'e6c09cdc-f128-4c56-a00e-a1a1872947fb',
        title: 'Full Circle (Deluxe)',
        status: 'Official',
        date: '2026-03-27',
        country: 'XW',
        formats: ['Digital Media'],
        tracklist: [
            {
                title: null,
                recordings: [
                    ...fullCircleRecordings,
                    'fb823aba-e6e2-475d-912e-ebc1b71cd2d5',
                ],
            },
        ],
        case: 'deluxe',
        sourceUrl:
            'https://musicbrainz.org/release/85915680-f469-4ab7-bcc5-5c7a4fe7c50c',
        artwork: 'available',
    },
    // MusicBrainz lists this Release's tracks, but the demo leaves them out
    // so that Full Circle also has an Unknown edition.
    {
        id: 'd52ac20b-83c9-4786-9a88-36f3e60307a0',
        albumId: 'e6c09cdc-f128-4c56-a00e-a1a1872947fb',
        title: 'Full Circle',
        status: 'Official',
        date: '2026-03-27',
        country: 'XW',
        formats: ['Digital Media'],
        case: 'standard',
        sourceUrl:
            'https://musicbrainz.org/release/d52ac20b-83c9-4786-9a88-36f3e60307a0',
        artwork: 'available',
    },
    {
        id: '97b09a29-2740-4af8-86b1-d6750830681a',
        albumId: '565bc302-648b-4f0e-a866-1794d6fa2211',
        title: 'GIMME SOME TRUTH.',
        status: 'Official',
        date: '2020-10-09',
        country: 'US',
        formats: ['CD', 'CD'],
        case: 'multiformat',
        sourceUrl:
            'https://musicbrainz.org/release/97b09a29-2740-4af8-86b1-d6750830681a',
        artwork: 'available',
    },
    {
        id: '6c5a4490-af82-4ab7-840f-e65e6c922bc0',
        albumId: '565bc302-648b-4f0e-a866-1794d6fa2211',
        title: 'GIMME SOME TRUTH.',
        status: 'Official',
        date: '2020-10-09',
        country: 'XE',
        formats: ['CD', 'CD', 'Blu-ray'],
        case: 'multiformat',
        sourceUrl:
            'https://musicbrainz.org/release/6c5a4490-af82-4ab7-840f-e65e6c922bc0',
        artwork: 'available',
    },
    {
        id: 'ad793144-8175-4b82-89d2-fafab76389c5',
        albumId: '86b4651b-a6ea-3ac2-ba99-dcac079938d2',
        title: 'No Jacket Required',
        status: 'Official',
        date: '1985',
        country: 'AU',
        formats: ['Vinyl'],
        case: 'standard',
        sourceUrl:
            'https://musicbrainz.org/release/ad793144-8175-4b82-89d2-fafab76389c5',
        artwork: 'available',
    },
    {
        id: '1f197be5-5b40-478d-b285-710d95b466aa',
        albumId: '7cbaea0a-8eec-4c97-8557-3aee4a99f9c8',
        title: 'McCartney III',
        status: 'Official',
        date: '2020-12-18',
        country: 'US',
        formats: ['12" Vinyl'],
        case: 'limited-placeholder',
        sourceUrl:
            'https://musicbrainz.org/release/1f197be5-5b40-478d-b285-710d95b466aa',
        artwork: 'available',
    },
    {
        id: '93b4391e-5036-470d-8b3e-b319c11c116a',
        albumId: '7cbaea0a-8eec-4c97-8557-3aee4a99f9c8',
        title: 'McCartney III',
        status: 'Promotion',
        date: '2020-10-01',
        country: 'US',
        formats: ['12" Vinyl'],
        case: 'limited-placeholder',
        sourceUrl:
            'https://musicbrainz.org/release/93b4391e-5036-470d-8b3e-b319c11c116a',
        artwork: 'available',
    },
    {
        id: '3bd2012f-318d-4c83-9350-f52f1c4b1646',
        albumId: '8e80e964-cfe8-4ccb-98df-b02b26243b57',
        title: 'Archives, Vol. II: 1972–1976',
        status: 'Official',
        date: '2020-11-21',
        country: 'CA',
        formats: ['CD', 'CD', 'CD', 'CD', 'CD', 'CD', 'CD', 'CD', 'CD', 'CD'],
        case: 'box-set',
        sourceUrl:
            'https://musicbrainz.org/release/3bd2012f-318d-4c83-9350-f52f1c4b1646',
        artwork: 'missing',
    },
    {
        id: '303383be-c7ef-46a2-b97e-75eae9a455b3',
        albumId: 'ac1c9562-2bb6-4465-924b-edd71a16f01c',
        title: 'Live From The Forum MMXVIII',
        status: 'Official',
        date: '2020-10-16',
        country: 'XE',
        formats: ['CD', 'CD', 'Blu-ray'],
        case: 'gatefold-placeholder',
        sourceUrl:
            'https://musicbrainz.org/release/303383be-c7ef-46a2-b97e-75eae9a455b3',
        artwork: 'available',
    },
    {
        id: 'ee45da69-b883-3949-9027-4052b9da0218',
        albumId: 'ead21b33-dc38-32da-95ba-99dc5247189a',
        title: 'What a Wonderful World',
        status: 'Official',
        date: '1996',
        country: 'DE',
        formats: ['CD'],
        case: 'standard',
        sourceUrl:
            'https://musicbrainz.org/release/ee45da69-b883-3949-9027-4052b9da0218',
        artwork: 'missing',
    },
];

/** A preview Release's media as MusicBrainz lists them with recordings. */
export function previewReleaseMedia(release: PreviewRelease) {
    return release.formats.map((format, index) => {
        const disc = release.tracklist?.[index];
        const recordings = disc?.recordings ?? [];
        return {
            position: index + 1,
            format,
            title: disc?.title ?? '',
            'track-count': recordings.length,
            tracks: recordings.map((id, track) => ({
                position: track + 1,
                number: String(track + 1),
                recording: { id },
            })),
        };
    });
}

const humanReSourcesId = 'c4f89a2b-8b94-4557-947a-75dc25b0a655';

/**
 * A preview Release's Packaging, disambiguation, barcode, labels, release
 * events and data quality as MusicBrainz lists them. A Release without
 * `identification` has them unknown, apart from its one release event.
 */
export function previewReleaseIdentification(release: PreviewRelease) {
    const details = release.identification;
    return {
        packaging: details?.packaging ?? null,
        disambiguation: details?.disambiguation ?? '',
        barcode: details?.barcode ?? null,
        'label-info': (details?.labels ?? []).map((label) => ({
            'catalog-number': label.catalogNumber,
            label: { id: humanReSourcesId, name: label.name },
        })),
        'release-events':
            release.country || release.date
                ? [
                      {
                          ...(release.date ? { date: release.date } : {}),
                          area: release.country
                              ? { 'iso-3166-1-codes': [release.country] }
                              : null,
                      },
                  ]
                : [],
        ...(details ? { quality: details.quality } : {}),
    };
}

const releasesByAlbum = previewReleases.reduce((map, release) => {
    const values = map.get(release.albumId) ?? [];
    values.push(release);
    map.set(release.albumId, values);
    return map;
}, new Map<string, PreviewRelease[]>());
const releaseById = new Map(
    previewReleases.map((release) => [release.id, release]),
);
const libraryReleaseByAlbum = new Map<string, string>([
    [
        'ae1ff272-3682-4e39-8f9b-2a9eb30eddc3',
        'ef2dba2a-e41f-4ba3-bff8-8287534facf0',
    ],
    [
        'e6c09cdc-f128-4c56-a00e-a1a1872947fb',
        '8a503784-648b-4638-98f6-6d3ba624d198',
    ],
    [
        '565bc302-648b-4f0e-a866-1794d6fa2211',
        '97b09a29-2740-4af8-86b1-d6750830681a',
    ],
    [
        '86b4651b-a6ea-3ac2-ba99-dcac079938d2',
        'ad793144-8175-4b82-89d2-fafab76389c5',
    ],
    [
        '7cbaea0a-8eec-4c97-8557-3aee4a99f9c8',
        '1f197be5-5b40-478d-b285-710d95b466aa',
    ],
    [
        '8e80e964-cfe8-4ccb-98df-b02b26243b57',
        '3bd2012f-318d-4c83-9350-f52f1c4b1646',
    ],
    [
        'ac1c9562-2bb6-4465-924b-edd71a16f01c',
        '303383be-c7ef-46a2-b97e-75eae9a455b3',
    ],
]);

const allAlbums: PreviewAlbum[] = realCatalogFixtures.map((album, index) => {
    const format = ownedFormats[index % ownedFormats.length] ?? 'vinyl';
    const wishlistFormat =
        ownedFormats[(index + 1) % ownedFormats.length] ?? 'cd';
    return {
        id: album.releaseGroupId,
        title: album.title,
        firstReleaseDate: album.firstReleaseDate,
        primaryType: 'Album',
        artistId: album.artistId,
        artistName: album.artistName,
        ownedFormat: format,
        wishlistFormats: index % 6 === 0 ? [] : [wishlistFormat],
        libraryReleaseId:
            libraryReleaseByAlbum.get(album.releaseGroupId) ?? null,
        wishlistReleaseId: null,
    };
});

export const previewAlbums = allAlbums.slice(0, 100);
export const previewWishlistAlbums = allAlbums.slice(100, 150);
const previewAlbumById = new Map(
    allAlbums.map((album) => [album.id.toLowerCase(), album]),
);

const previewArtistMetadata: Record<
    string,
    Pick<PreviewArtist, 'disambiguation' | 'type' | 'country'>
> = {
    '8be564c3-dfba-440b-af8c-4ffbceeef45e': {
        disambiguation: 'English singer Rachel Keen',
        type: 'Person',
        country: 'GB',
    },
    'fc3e8983-1f51-4c80-b2b5-146bf2162dc2': {
        disambiguation: 'English singer-songwriter and producer',
        type: 'Person',
        country: 'GB',
    },
    '4d5447d7-c61c-4120-ba1b-d7f471d385b9': {
        disambiguation: 'English singer-songwriter and member of The Beatles',
        type: 'Person',
        country: 'GB',
    },
};

export const previewArtists: PreviewArtist[] = [
    ...allAlbums.reduce((map, album) => {
        if (!album.artistId || map.has(album.artistId)) return map;
        const extra = previewArtistMetadata[album.artistId];
        map.set(album.artistId, {
            id: album.artistId,
            name: album.artistName,
            disambiguation: extra?.disambiguation ?? null,
            type: extra?.type ?? null,
            country: extra?.country ?? null,
        });
        return map;
    }, new Map<string, PreviewArtist>()),
]
    .map(([, artist]) => artist)
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));

export const previewArtist = previewArtists.find(
    (artist) => artist.id === rayeId,
) ?? {
    id: rayeId,
    name: 'RAYE',
    disambiguation: 'English singer Rachel Keen',
    type: 'Person',
    country: 'GB',
};

export const previewReleaseGroups = allAlbums.map((album) => {
    const releases = releasesByAlbum.get(album.id) ?? [];
    return {
        id: album.id,
        title: album.title,
        'primary-type': album.primaryType,
        'first-release-date': album.firstReleaseDate,
        'artist-credit': [
            {
                artist: {
                    id: album.artistId,
                    name: album.artistName,
                },
                joinphrase: '',
            },
        ],
        count: Math.max(1, releases.length),
        releases: releases.length
            ? releases.map((release) => ({
                  status: release.status ?? 'Official',
              }))
            : [{ status: 'Official' }],
    };
});
const previewReleaseGroupById = new Map(
    previewReleaseGroups.map((group) => [group.id.toLowerCase(), group]),
);

type Paged<T> = {
    items: T[];
    total: number;
    nextOffset: number | null;
};

function normalized(value: string) {
    return value.trim().toLowerCase();
}

function matchTerms(value: string, terms: string[]) {
    const text = normalized(value);
    return terms.every((term) => text.includes(term));
}

function parseFieldTerms(query: string, fields: string[]) {
    const names = new Set(fields.map((field) => field.toLowerCase()));
    const terms = new Set<string>();
    for (const match of query.toLowerCase().matchAll(/([a-z-]+):([^\s)]+)/gu)) {
        const [_, field = '', rawValue = ''] = match;
        if (!names.has(field)) continue;
        const term = rawValue
            .replace(/\*+$/u, '')
            .replace(/\\(.)/gu, '$1')
            .trim();
        if (term) terms.add(term);
    }
    return [...terms];
}

function parsePlainTerms(query: string) {
    const terms = new Set<string>();
    for (const token of query.toLowerCase().split(/[\s()]+/u)) {
        if (!token || token.includes(':')) continue;
        const cleaned = token
            .replace(/\*+$/u, '')
            .replace(/\\(.)/gu, '$1')
            .replace(/^"+|"+$/gu, '')
            .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
            .trim();
        if (
            !cleaned ||
            cleaned === 'and' ||
            cleaned === 'or' ||
            cleaned === 'not'
        ) {
            continue;
        }
        terms.add(cleaned);
    }
    return [...terms];
}

function allTerms(...groups: string[][]) {
    return [...new Set(groups.flat())];
}

function page<T>(items: readonly T[], offset: number, limit: number): Paged<T> {
    const safeOffset = Number.isSafeInteger(offset) && offset > 0 ? offset : 0;
    const safeLimit = Number.isSafeInteger(limit) && limit > 0 ? limit : 25;
    const chunk = items.slice(safeOffset, safeOffset + safeLimit);
    const next = safeOffset + chunk.length;
    return {
        items: chunk,
        total: items.length,
        nextOffset: chunk.length > 0 && next < items.length ? next : null,
    };
}

export function searchPreviewArtists(
    query: string,
    offset = 0,
    limit = 25,
): Paged<PreviewArtist> {
    const terms = allTerms(
        parseFieldTerms(query, ['artist', 'alias']),
        parsePlainTerms(query),
    );
    const artists =
        terms.length === 0
            ? previewArtists
            : previewArtists.filter((artist) =>
                  matchTerms(
                      `${artist.name} ${artist.disambiguation ?? ''}`,
                      terms,
                  ),
              );
    return page(artists, offset, limit);
}

export function previewArtistById(id: string) {
    return previewArtists.find((artist) => artist.id === id) ?? null;
}

export function searchPreviewReleaseGroups(
    query: string,
    offset = 0,
    limit = 25,
): Paged<(typeof previewReleaseGroups)[number]> {
    const artistTerms = parseFieldTerms(query, ['artist']);
    const titleTerms = parseFieldTerms(query, ['releasegroup']);
    const plainTerms = parsePlainTerms(query);
    const groups = previewReleaseGroups.filter((group) => {
        const artistValue = group['artist-credit']
            .map((credit) => credit.artist.name)
            .join(' ');
        const combinedValue = `${group.title} ${artistValue}`;
        return (
            (artistTerms.length === 0 ||
                matchTerms(artistValue, artistTerms)) &&
            (titleTerms.length === 0 || matchTerms(group.title, titleTerms)) &&
            (plainTerms.length === 0 || matchTerms(combinedValue, plainTerms))
        );
    });
    return page(groups, offset, limit);
}

export function browsePreviewReleaseGroupsByArtist(
    artistId: string,
    offset = 0,
    limit = 25,
): Paged<(typeof previewReleaseGroups)[number]> {
    const groups = previewReleaseGroups.filter((group) =>
        group['artist-credit'].some((credit) => credit.artist.id === artistId),
    );
    return page(groups, offset, limit);
}

export function previewReleaseGroup(id: string) {
    return previewReleaseGroupById.get(id.toLowerCase()) ?? null;
}

type SearchReleaseInput = {
    releaseGroupId?: string;
    artistId?: string;
    query?: string;
};

export function searchPreviewReleases(
    input: SearchReleaseInput,
    offset = 0,
    limit = 25,
): Paged<PreviewRelease> {
    const query = input.query ?? '';
    const releaseTerms = parseFieldTerms(query, ['release']);
    const releaseGroupTerms = parseFieldTerms(query, ['releasegroup']);
    const artistTerms = parseFieldTerms(query, ['artist']);
    const dateTerms = parseFieldTerms(query, ['date']);
    const plainTerms = parsePlainTerms(query);
    let releases = previewReleases.slice();
    if (input.releaseGroupId)
        releases = releases.filter(
            (release) => release.albumId === input.releaseGroupId,
        );
    if (input.artistId) {
        releases = releases.filter((release) => {
            const album = previewAlbumById.get(release.albumId.toLowerCase());
            return album?.artistId === input.artistId;
        });
    }
    if (query) {
        const rgid = /(?:^|\s)rgid:([0-9a-f-]{36})(?:$|\s)/iu.exec(query)?.[1];
        if (rgid)
            releases = releases.filter((release) => release.albumId === rgid);
    }
    if (
        releaseTerms.length > 0 ||
        releaseGroupTerms.length > 0 ||
        artistTerms.length > 0 ||
        dateTerms.length > 0 ||
        plainTerms.length > 0
    ) {
        releases = releases.filter((release) => {
            const album = previewAlbumById.get(release.albumId.toLowerCase());
            const albumTitle = album?.title ?? '';
            const artistName = album?.artistName ?? '';
            const date = release.date ?? '';
            return (
                (releaseTerms.length === 0 ||
                    matchTerms(
                        `${release.title} ${albumTitle}`,
                        releaseTerms,
                    )) &&
                (releaseGroupTerms.length === 0 ||
                    matchTerms(albumTitle, releaseGroupTerms)) &&
                (artistTerms.length === 0 ||
                    matchTerms(artistName, artistTerms)) &&
                (dateTerms.length === 0 || matchTerms(date, dateTerms)) &&
                (plainTerms.length === 0 ||
                    matchTerms(
                        `${release.title} ${albumTitle} ${artistName} ${date}`,
                        plainTerms,
                    ))
            );
        });
    }
    return page(releases, offset, limit);
}

export function browsePreviewReleasesByArtist(
    artistId: string,
    offset = 0,
    limit = 100,
) {
    return searchPreviewReleases({ artistId }, offset, limit);
}

export function previewReleaseById(id: string) {
    return releaseById.get(id.toLowerCase()) ?? null;
}

export function hasPreviewArtwork(
    source: 'release-group' | 'release',
    id: string,
) {
    const key = id.toLowerCase();
    if (source === 'release-group') {
        const album = previewAlbumById.get(key);
        if (!album) return false;
        return key !== 'ead21b33-dc38-32da-95ba-99dc5247189a';
    }
    return previewReleaseById(key)?.artwork === 'available';
}

function markdown(value: string) {
    return value.replaceAll('|', '\\|').replaceAll('\n', ' ');
}

type DemoVisualReviewRow = {
    releaseId: string;
    characteristic: string;
    sourceDetail: string;
};

export const demoVisualReviewRows: DemoVisualReviewRow[] = [
    {
        releaseId: 'ef2dba2a-e41f-4ba3-bff8-8287534facf0',
        characteristic: 'Standard',
        sourceDetail: 'Required RAYE example with 2x12" vinyl release detail',
    },
    {
        releaseId: '8a503784-648b-4638-98f6-6d3ba624d198',
        characteristic: 'Standard',
        sourceDetail: 'Required Tom Misch example with CD release detail',
    },
    {
        releaseId: '85915680-f469-4ab7-bcc5-5c7a4fe7c50c',
        characteristic: 'Deluxe',
        sourceDetail: 'Source title includes Deluxe',
    },
    {
        releaseId: '1f197be5-5b40-478d-b285-710d95b466aa',
        characteristic: 'Limited (placeholder)',
        sourceDetail:
            'Source confirms official vinyl; limited treatment remains a user-owned placeholder',
    },
    {
        releaseId: '303383be-c7ef-46a2-b97e-75eae9a455b3',
        characteristic: 'Gatefold (placeholder)',
        sourceDetail:
            'Source confirms multiformat release; gatefold packaging remains a user-owned placeholder',
    },
    {
        releaseId: '3bd2012f-318d-4c83-9350-f52f1c4b1646',
        characteristic: 'Box set',
        sourceDetail: '10-disc CD box-set case from source media',
    },
    {
        releaseId: 'ee45da69-b883-3949-9027-4052b9da0218',
        characteristic: 'Standard',
        sourceDetail: 'Explicit missing-artwork placeholder case',
    },
];

export const demoVisualReviewTableMarkers = {
    begin: '<!-- BEGIN:demo-visual-review-table -->',
    end: '<!-- END:demo-visual-review-table -->',
} as const;

export function renderDemoVisualReviewTable() {
    const header =
        '| Album | Artist | MusicBrainz release | Verified source formats | Review characteristic | Artwork behavior | Verification |\n' +
        '| --- | --- | --- | --- | --- | --- | --- |';
    const rows = demoVisualReviewRows.map((row) => {
        const release = previewReleaseById(row.releaseId);
        if (!release)
            throw new Error(
                `Missing representative release fixture for ${row.releaseId}.`,
            );
        const album = previewAlbumById.get(release.albumId.toLowerCase());
        if (!album)
            throw new Error(
                `Missing representative album fixture for ${release.albumId}.`,
            );
        const artwork = hasPreviewArtwork('release', release.id)
            ? 'Unverified in offline demo (404 placeholder)'
            : 'Missing in source fixture (404 placeholder)';
        const source = `[MusicBrainz](${release.sourceUrl})`;
        return `| ${markdown(album.title)} | ${markdown(album.artistName)} | \`${release.id}\` | ${markdown(release.formats.join(' + '))} | ${markdown(row.characteristic)} | ${artwork} | ${markdown(`${row.sourceDetail}. ${source}`)} |`;
    });
    return [header, ...rows].join('\n');
}
