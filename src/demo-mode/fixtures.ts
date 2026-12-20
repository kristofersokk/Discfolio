import { realCatalogFixtures } from './real-catalog-fixtures.ts';

export type PreviewAlbum = {
    id: string;
    title: string;
    firstReleaseDate: string;
    primaryType: 'Album';
    artistId: string | null;
    artistName: string;
};

const realAlbums: PreviewAlbum[] = realCatalogFixtures.map((album) => ({
    id: album.releaseGroupId,
    title: album.title,
    firstReleaseDate: album.firstReleaseDate,
    primaryType: 'Album',
    artistId: album.artistId,
    artistName: album.artistName,
}));

export const previewArtist = {
    id: '8be564c3-dfba-440b-af8c-4ffbceeef45e',
    name: 'RAYE',
    disambiguation: 'English singer Rachel Keen',
    type: 'Person',
    country: 'GB',
};

export const previewAlbums = realAlbums.slice(0, 100);
export const previewWishlistAlbums = realAlbums.slice(100, 150);

export const previewReleaseGroups = realAlbums.map((album) => ({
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

export const previewReleases: [] = [];

export const previewImage =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l3sAAAAASUVORK5CYII=';
