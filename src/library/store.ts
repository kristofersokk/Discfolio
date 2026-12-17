import { MikroORM, type EntityManager } from '@mikro-orm/sqlite';
import { getAlbum } from '../catalog/musicbrainz.ts';
import { createDatabaseConfig } from '../db/config.ts';
import {
    AlbumEntity,
    NamedEditionEntity,
    StandardEditionEntity,
    WishlistEntryEntity,
} from '../db/entities.ts';
import {
    albumMetadataFields,
    metadataProvenance,
    newSavedAlbumData,
} from './metadata.ts';
import type { OwnedFormat, SavedAlbum, WishedAlbum } from './schemas.ts';

export class LibraryError extends Error {
    readonly status: number;

    constructor(message: string, status: number) {
        super(message);
        this.status = status;
    }
}

export async function hasEditionFirstMembership(
    em: EntityManager,
    albumId: string,
): Promise<boolean> {
    const tables = await em.execute(
        "select name from sqlite_master where type = 'table' and name = 'copies'",
    );
    if (!tables.length) return false;
    const entries = await em.execute(
        'select id from copies where album_id = ? union all select id from wishlist_selections where album_id = ? limit 1',
        [albumId, albumId],
    );
    return entries.length > 0;
}

async function withDatabase<T>(
    work: (orm: MikroORM) => Promise<T>,
): Promise<T> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        return await work(orm);
    } finally {
        await orm.close();
    }
}

export async function listLibrary(): Promise<SavedAlbum[]> {
    return withDatabase(async (orm) => {
        const em = orm.em.fork();
        const editions = await em.getRepository(StandardEditionEntity).findAll({
            populate: ['album'],
        });
        const named = await em
            .getRepository(NamedEditionEntity)
            .findAll({ populate: ['album'] });
        return [
            ...editions.map(({ album, formats, dateAdded }) => ({
                id: album.id,
                title: album.title,
                artist: album.artist,
                year: album.year ?? null,
                credits: album.credits,
                metadataSources: metadataProvenance(
                    album.metadataValues,
                    albumMetadataFields,
                ),
                formats,
                hasUnknownFormat: false,
                dateAdded,
            })),
            ...named.flatMap(
                ({ id, name, album, libraryFormats, libraryDateAdded }) =>
                    libraryFormats == null
                        ? []
                        : [
                              {
                                  id: album.id,
                                  title: album.title,
                                  artist: album.artist,
                                  year: album.year ?? null,
                                  credits: album.credits,
                                  metadataSources: metadataProvenance(
                                      album.metadataValues,
                                      albumMetadataFields,
                                  ),
                                  formats: libraryFormats,
                                  hasUnknownFormat: false,
                                  editionId: id,
                                  editionName: name,
                                  dateAdded: libraryDateAdded,
                              },
                          ],
            ),
        ].sort(
            (a, b) =>
                a.title.localeCompare(b.title) || a.id.localeCompare(b.id),
        );
    });
}

export async function findSavedAlbum(id: string): Promise<SavedAlbum | null> {
    return withDatabase(async (orm) => {
        const edition = await orm.em
            .fork()
            .getRepository(StandardEditionEntity)
            .findOne({ album: id }, { populate: ['album'] });
        if (!edition) return null;
        const { album, formats, dateAdded } = edition;
        return {
            id: album.id,
            title: album.title,
            artist: album.artist,
            year: album.year ?? null,
            credits: album.credits,
            metadataSources: metadataProvenance(
                album.metadataValues,
                albumMetadataFields,
            ),
            formats,
            hasUnknownFormat: false,
            dateAdded,
        };
    });
}

export async function listWishlist(): Promise<WishedAlbum[]> {
    return withDatabase(async (orm) => {
        const em = orm.em.fork();
        const entries = await em
            .getRepository(WishlistEntryEntity)
            .findAll({ populate: ['album'] });
        const named = await em
            .getRepository(NamedEditionEntity)
            .findAll({ populate: ['album'] });
        return [
            ...entries.map(({ album, formats, dateAdded }) => ({
                id: album.id,
                title: album.title,
                artist: album.artist,
                year: album.year ?? null,
                credits: album.credits,
                metadataSources: metadataProvenance(
                    album.metadataValues,
                    albumMetadataFields,
                ),
                formats,
                dateAdded,
            })),
            ...named.flatMap(
                ({ id, name, album, wishlistFormats, wishlistDateAdded }) =>
                    wishlistFormats == null
                        ? []
                        : [
                              {
                                  id: album.id,
                                  title: album.title,
                                  artist: album.artist,
                                  year: album.year ?? null,
                                  credits: album.credits,
                                  metadataSources: metadataProvenance(
                                      album.metadataValues,
                                      albumMetadataFields,
                                  ),
                                  formats: wishlistFormats,
                                  editionId: id,
                                  editionName: name,
                                  dateAdded: wishlistDateAdded,
                              },
                          ],
            ),
        ].sort(
            (a, b) =>
                a.title.localeCompare(b.title) || a.id.localeCompare(b.id),
        );
    });
}

export async function findWishedAlbum(id: string): Promise<WishedAlbum | null> {
    return withDatabase(async (orm) => {
        const entry = await orm.em
            .fork()
            .getRepository(WishlistEntryEntity)
            .findOne({ album: id }, { populate: ['album'] });
        if (!entry) return null;
        const { album, formats, dateAdded } = entry;
        return {
            id: album.id,
            title: album.title,
            artist: album.artist,
            year: album.year ?? null,
            credits: album.credits,
            metadataSources: metadataProvenance(
                album.metadataValues,
                albumMetadataFields,
            ),
            formats,
            dateAdded,
        };
    });
}

export async function changeLibrary(
    id: string,
    change: {
        mode: 'add' | 'replace';
        formats: OwnedFormat[];
        confirmRemoval?: boolean | undefined;
    },
): Promise<SavedAlbum | null> {
    const [existing, wished] = await Promise.all([
        findSavedAlbum(id),
        findWishedAlbum(id),
    ]);
    if (!existing && change.mode === 'replace') {
        throw new LibraryError('This album is not in your Library.', 404);
    }
    const locallySaved =
        existing ||
        wished ||
        (await withDatabase(async (orm) =>
            Boolean(
                await orm.em.fork().getRepository(AlbumEntity).findOne({ id }),
            ),
        ));
    const catalogAlbum = locallySaved ? null : await getAlbum(id);

    return withDatabase((orm) =>
        orm.em.fork().transactional(async (em) => {
            const editions = em.getRepository(StandardEditionEntity);
            let edition = await editions.findOne(
                { album: id },
                { populate: ['album'] },
            );
            if (!edition) {
                if (change.mode === 'replace') {
                    throw new LibraryError(
                        'This album is not in your Library.',
                        404,
                    );
                }
                const albums = em.getRepository(AlbumEntity);
                let album = await albums.findOne({ id });
                if (!album && !catalogAlbum) {
                    throw new LibraryError(
                        'This album changed. Please reload and try again.',
                        409,
                    );
                }
                if (!album && catalogAlbum) {
                    album = albums.create(newSavedAlbumData(catalogAlbum));
                    em.persist(album);
                }
                if (!album) throw new LibraryError('Album unavailable.', 409);
                edition = editions.create({
                    album,
                    formats: change.formats,
                    dateAdded: new Date().toISOString(),
                });
                em.persist(edition);
            } else {
                const formats =
                    change.mode === 'add'
                        ? [...new Set([...edition.formats, ...change.formats])]
                        : change.formats;
                if (formats.length === 0) {
                    const wish = await em
                        .getRepository(WishlistEntryEntity)
                        .findOne({ album: id });
                    const named = await em
                        .getRepository(NamedEditionEntity)
                        .find({ album: id });
                    const hasNamedEntry = named.some(
                        (item) =>
                            item.libraryFormats != null ||
                            item.wishlistFormats != null,
                    );
                    const hasNewEntry = await hasEditionFirstMembership(em, id);
                    if (
                        !wish &&
                        !hasNamedEntry &&
                        !hasNewEntry &&
                        !change.confirmRemoval
                    ) {
                        throw new LibraryError(
                            'Confirm removal of this album and its locally stored metadata and corrections. Cached artwork will remain.',
                            409,
                        );
                    }
                    em.remove(
                        wish || hasNamedEntry || hasNewEntry
                            ? edition
                            : edition.album,
                    );
                    await em.flush();
                    return null;
                }
                edition.formats = formats;
            }
            await em.flush();
            const { album, formats, dateAdded } = edition;
            return {
                id: album.id,
                title: album.title,
                artist: album.artist,
                year: album.year ?? null,
                credits: album.credits,
                metadataSources: metadataProvenance(
                    album.metadataValues,
                    albumMetadataFields,
                ),
                formats,
                hasUnknownFormat: false,
                dateAdded,
            };
        }),
    );
}

export async function changeWishlist(
    id: string,
    change:
        | { action: 'save'; formats: OwnedFormat[] }
        | { action: 'remove'; confirmRemoval?: boolean | undefined },
): Promise<WishedAlbum | null> {
    const [existing, owned] = await Promise.all([
        findWishedAlbum(id),
        findSavedAlbum(id),
    ]);
    if (!existing && change.action === 'remove') {
        throw new LibraryError('This album is not on your Wishlist.', 404);
    }
    const locallySaved =
        existing ||
        owned ||
        (await withDatabase(async (orm) =>
            Boolean(
                await orm.em.fork().getRepository(AlbumEntity).findOne({ id }),
            ),
        ));
    const catalogAlbum =
        locallySaved || change.action === 'remove' ? null : await getAlbum(id);

    return withDatabase((orm) =>
        orm.em.fork().transactional(async (em) => {
            const entries = em.getRepository(WishlistEntryEntity);
            let entry = await entries.findOne(
                { album: id },
                { populate: ['album'] },
            );
            if (change.action === 'remove') {
                if (!entry) {
                    throw new LibraryError(
                        'This album is not on your Wishlist.',
                        404,
                    );
                }
                const libraryEntry = await em
                    .getRepository(StandardEditionEntity)
                    .findOne({ album: id });
                const named = await em
                    .getRepository(NamedEditionEntity)
                    .find({ album: id });
                const hasNamedEntry = named.some(
                    (item) =>
                        item.libraryFormats != null ||
                        item.wishlistFormats != null,
                );
                const hasNewEntry = await hasEditionFirstMembership(em, id);
                if (
                    !libraryEntry &&
                    !hasNamedEntry &&
                    !hasNewEntry &&
                    !change.confirmRemoval
                ) {
                    throw new LibraryError(
                        'Confirm removal of this album and its locally stored metadata and corrections. Cached artwork will remain.',
                        409,
                    );
                }
                em.remove(
                    libraryEntry || hasNamedEntry || hasNewEntry
                        ? entry
                        : entry.album,
                );
                await em.flush();
                return null;
            }
            if (!entry) {
                const albums = em.getRepository(AlbumEntity);
                let album = await albums.findOne({ id });
                if (!album && !catalogAlbum) {
                    throw new LibraryError(
                        'This album changed. Please reload and try again.',
                        409,
                    );
                }
                if (!album && catalogAlbum) {
                    album = albums.create(newSavedAlbumData(catalogAlbum));
                    em.persist(album);
                }
                if (!album) throw new LibraryError('Album unavailable.', 409);
                entry = entries.create({
                    album,
                    formats: change.formats,
                    dateAdded: new Date().toISOString(),
                });
                em.persist(entry);
            } else {
                entry.formats = change.formats;
            }
            await em.flush();
            const { album, formats, dateAdded } = entry;
            return {
                id: album.id,
                title: album.title,
                artist: album.artist,
                year: album.year ?? null,
                credits: album.credits,
                metadataSources: metadataProvenance(
                    album.metadataValues,
                    albumMetadataFields,
                ),
                formats,
                dateAdded,
            };
        }),
    );
}
