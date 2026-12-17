export const previewArtist = {
    id: '00000000-0000-4000-8000-000000000090',
    name: 'The Quiet Orbit',
    disambiguation: 'Synthetic preview artist',
    type: 'Group',
    country: 'IS',
};

export const previewAlbums = [
    {
        id: '00000000-0000-4000-8000-000000000001',
        title: 'Antenna Bloom',
        firstReleaseDate: '2018-04-20',
        primaryType: 'Album',
        artistId: previewArtist.id,
        artistName: previewArtist.name,
    },
    {
        id: '00000000-0000-4000-8000-000000000002',
        title: 'Silent Geometry',
        firstReleaseDate: '2021-09-10',
        primaryType: 'Album',
        artistId: previewArtist.id,
        artistName: previewArtist.name,
    },
    {
        id: '00000000-0000-4000-8000-000000000003',
        title: 'Weather for Satellites',
        firstReleaseDate: '2024-02-16',
        primaryType: 'Album',
        artistId: previewArtist.id,
        artistName: previewArtist.name,
    },
    {
        id: '00000000-0000-4000-8000-000000000004',
        title: 'Night Signal',
        firstReleaseDate: '2023-06-02',
        primaryType: 'EP',
        artistId: previewArtist.id,
        artistName: previewArtist.name,
    },
] as const;

export const previewReleaseGroups = previewAlbums.map((album) => ({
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
    count: 1,
    releases: [{ status: 'Official' }],
}));

export const previewEditionIds = {
    antennaBloomStandard: '00000000-0000-4000-8000-000000000201',
    antennaBloomAnniversary: '00000000-0000-4000-8000-000000000210',
    silentGeometryStandard: '00000000-0000-4000-8000-000000000202',
    weatherStandard: '00000000-0000-4000-8000-000000000203',
} as const;

export const previewReleaseIds = {
    antennaBloomCd: '00000000-0000-4000-8000-000000000101',
    antennaBloomVinyl: '00000000-0000-4000-8000-000000000102',
    silentGeometryCassette: '00000000-0000-4000-8000-000000000103',
    weatherDigital: '00000000-0000-4000-8000-000000000104',
} as const;

export const previewNamedEditionId = previewEditionIds.antennaBloomAnniversary;

export const previewReleases = [
    {
        id: previewReleaseIds.antennaBloomCd,
        albumId: previewAlbums[0].id,
        title: 'Antenna Bloom - CD',
        status: 'Official',
        date: '2018-04-20',
        country: 'IS',
        format: 'CD',
        formats: ['cd'],
        vinylSizes: [],
        vinylCount: null,
        lpCount: null,
        mediaKnown: true,
        classifications: [{ name: 'Album', appliesTo: 'album-group' }],
        editionId: null,
        standard: true,
    },
    {
        id: previewReleaseIds.antennaBloomVinyl,
        albumId: previewAlbums[0].id,
        title: 'Antenna Bloom - Anniversary Vinyl',
        status: 'Official',
        date: '2023-04-20',
        country: 'IS',
        format: '12" Vinyl LP',
        formats: ['vinyl'],
        vinylSizes: ['12-inch'],
        vinylCount: 1,
        lpCount: 1,
        mediaKnown: true,
        classifications: [{ name: 'Album', appliesTo: 'album-group' }],
        editionId: previewNamedEditionId,
        standard: false,
    },
    {
        id: previewReleaseIds.silentGeometryCassette,
        albumId: previewAlbums[1].id,
        title: 'Silent Geometry - Cassette',
        status: 'Official',
        date: '2021-09-10',
        country: 'IS',
        format: 'Cassette',
        formats: ['cassette'],
        vinylSizes: [],
        vinylCount: null,
        lpCount: null,
        mediaKnown: true,
        classifications: [{ name: 'Album', appliesTo: 'album-group' }],
        editionId: null,
        standard: true,
    },
    {
        id: previewReleaseIds.weatherDigital,
        albumId: previewAlbums[2].id,
        title: 'Weather for Satellites - Digital',
        status: 'Official',
        date: '2024-02-16',
        country: 'IS',
        format: 'Digital Media',
        formats: ['digital'],
        vinylSizes: [],
        vinylCount: null,
        lpCount: null,
        mediaKnown: true,
        classifications: [{ name: 'Album', appliesTo: 'album-group' }],
        editionId: null,
        standard: true,
    },
] as const;

export const previewImage =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l3sAAAAASUVORK5CYII=';
