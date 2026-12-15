import { MikroORM } from '@mikro-orm/sqlite';
import { CatalogError, getAlbumForRefresh } from '../catalog/musicbrainz.ts';
import { createDatabaseConfig } from '../db/config.ts';
import { AlbumEntity } from '../db/entities.ts';
import { refreshArtwork } from './artwork.ts';
import { listCatalogReleases } from './editions.ts';
import { LibraryError } from './store.ts';

export async function refreshSavedAlbum(id: string): Promise<{
    incomplete: boolean;
}> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const albums = orm.em.fork().getRepository(AlbumEntity);
        if (!(await albums.findOne({ id })))
            throw new LibraryError(
                'Save this album before refreshing it.',
                404,
            );
        const { album: source, creditsComplete } = await getAlbumForRefresh(id);
        await orm.em.fork().transactional(async (em) => {
            const album = await em.getRepository(AlbumEntity).findOne({ id });
            if (!album)
                throw new LibraryError('This album no longer exists.', 404);
            if (source.title) album.title = source.title;
            if (creditsComplete) album.artist = source.artist;
            if (source.year) album.year = source.year;
            if (creditsComplete) album.credits = source.credits;
            await em.flush();
        });
        let incomplete = !creditsComplete;
        try {
            let offset: number | null = 0;
            do {
                const page = await listCatalogReleases(id, offset, true);
                incomplete ||= page.incomplete;
                offset = page.nextOffset;
            } while (offset !== null);
        } catch (error) {
            if (!(error instanceof CatalogError)) throw error;
            incomplete = true;
        }
        if (!(await refreshArtwork(id))) incomplete = true;
        return { incomplete };
    } finally {
        await orm.close();
    }
}
