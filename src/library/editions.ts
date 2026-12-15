import { randomUUID } from 'node:crypto';
import { UniqueConstraintViolationException } from '@mikro-orm/core';
import { MikroORM } from '@mikro-orm/sqlite';
import { getAlbum } from '../catalog/musicbrainz.ts';
import { createDatabaseConfig } from '../db/config.ts';
import {
    AlbumEntity,
    NamedEditionEntity,
    StandardEditionEntity,
    WishlistEntryEntity,
} from '../db/entities.ts';
import {
    editionNameConflictMessage,
    type NamedEdition,
    type OwnedFormat,
} from './schemas.ts';
import type { AlbumDetail } from '../catalog/musicbrainz.ts';
import { LibraryError } from './store.ts';

function normalizeEditionName(name: string): string {
    // Unicode case-insensitive matching equates final sigma and similar variants.
    return Array.from(name.toLowerCase(), (character) => {
        const folded = character.toUpperCase().toLowerCase();
        return Array.from(folded).length > 1 ||
            new RegExp(`^${RegExp.escape(character)}$`, 'iu').test(folded)
            ? folded
            : character;
    }).join('');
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

export async function listNamedEditions(id: string): Promise<{
    album: AlbumDetail | null;
    userFormats: OwnedFormat[];
    editions: NamedEdition[];
}> {
    return withDatabase(async (orm) => {
        const em = orm.em.fork();
        const album = await em.getRepository(AlbumEntity).findOne({ id });
        const editions = await em
            .getRepository(NamedEditionEntity)
            .find({ album: id }, { orderBy: { name: 'asc' } });
        return {
            album: album
                ? {
                      id: album.id,
                      title: album.title,
                      artist: album.artist,
                      year: album.year ?? null,
                      credits: album.credits,
                  }
                : null,
            userFormats: album?.userFormats ?? [],
            editions: editions.map(
                ({
                    id,
                    name,
                    libraryFormats,
                    wishlistFormats,
                    userFormats,
                }) => ({
                    id,
                    name,
                    libraryFormats: libraryFormats ?? null,
                    wishlistFormats: wishlistFormats ?? null,
                    userFormats,
                }),
            ),
        };
    });
}

export async function createNamedEdition(
    id: string,
    change: {
        name: string;
        list: 'library' | 'wishlist';
        formats: OwnedFormat[];
    },
): Promise<NamedEdition> {
    const exists = await withDatabase(async (orm) =>
        Boolean(await orm.em.fork().getRepository(AlbumEntity).findOne({ id })),
    );
    const catalogAlbum = exists ? null : await getAlbum(id);
    try {
        return await withDatabase((orm) =>
            orm.em.fork().transactional(async (em) => {
                const albums = em.getRepository(AlbumEntity);
                let album = await albums.findOne({ id });
                if (!album && catalogAlbum) {
                    album = albums.create(catalogAlbum);
                    em.persist(album);
                }

                if (!album)
                    throw new LibraryError(
                        'This album changed. Please reload and try again.',
                        409,
                    );
                const editions = em.getRepository(NamedEditionEntity);
                const normalizedName = normalizeEditionName(change.name);
                if (await editions.findOne({ album: id, normalizedName })) {
                    throw new LibraryError(editionNameConflictMessage, 409);
                }

                const edition = editions.create({
                    id: randomUUID(),
                    album,
                    name: change.name,
                    normalizedName,
                    libraryFormats:
                        change.list === 'library' ? change.formats : null,
                    wishlistFormats:
                        change.list === 'wishlist' ? change.formats : null,
                    userFormats: [],
                });
                em.persist(edition);
                await em.flush();
                return {
                    id: edition.id,
                    name: edition.name,
                    libraryFormats: edition.libraryFormats ?? null,
                    wishlistFormats: edition.wishlistFormats ?? null,
                    userFormats: edition.userFormats,
                };
            }),
        );
    } catch (error) {
        if (error instanceof UniqueConstraintViolationException) {
            throw new LibraryError(editionNameConflictMessage, 409);
        }
        throw error;
    }
}

export async function updateNamedEdition(
    albumId: string,
    change:
        | { action: 'rename'; id: string; name: string }
        | { action: 'evidence'; id: string | null; formats: OwnedFormat[] }
        | {
              action: 'save';
              id: string;
              list: 'library' | 'wishlist';
              formats: OwnedFormat[];
              confirmRemoval?: boolean | undefined;
          }
        | {
              action: 'remove';
              id: string;
              list: 'library' | 'wishlist';
              confirmRemoval?: boolean | undefined;
          },
): Promise<NamedEdition | OwnedFormat[] | null> {
    try {
        return await withDatabase((orm) =>
            orm.em.fork().transactional(async (em) => {
                if (change.action === 'evidence' && change.id === null) {
                    const album = await em
                        .getRepository(AlbumEntity)
                        .findOne({ id: albumId });
                    if (!album)
                        throw new LibraryError(
                            'Save this album to Library or Wishlist before recording format evidence.',
                            409,
                        );
                    album.userFormats = change.formats;
                    await em.flush();
                    return change.formats;
                }
                const editions = em.getRepository(NamedEditionEntity);
                const edition = await editions.findOne(
                    { id: change.id, album: albumId },
                    { populate: ['album'] },
                );
                if (!edition)
                    throw new LibraryError(
                        'This edition no longer exists.',
                        404,
                    );
                if (change.action === 'evidence') {
                    edition.userFormats = change.formats;
                } else if (change.action === 'rename') {
                    const normalizedName = normalizeEditionName(change.name);
                    const existing = await editions.findOne({
                        album: albumId,
                        normalizedName,
                    });
                    if (existing && existing.id !== edition.id) {
                        throw new LibraryError(editionNameConflictMessage, 409);
                    }
                    edition.name = change.name;
                    edition.normalizedName = normalizedName;
                } else if (
                    change.action === 'remove' ||
                    (change.list === 'library' && change.formats.length === 0)
                ) {
                    if (
                        (change.list === 'library'
                            ? edition.libraryFormats
                            : edition.wishlistFormats) == null
                    )
                        throw new LibraryError(
                            change.action === 'save'
                                ? 'Choose at least one owned format.'
                                : 'This edition is not on that list.',
                            change.action === 'save' ? 400 : 404,
                        );
                    const named = await editions.find({ album: albumId });
                    const remainingNamed = named.some((item) =>
                        item.id === edition.id
                            ? (change.list === 'library'
                                  ? item.wishlistFormats
                                  : item.libraryFormats) != null
                            : item.libraryFormats != null ||
                              item.wishlistFormats != null,
                    );
                    const standard = await em
                        .getRepository(StandardEditionEntity)
                        .findOne({ album: albumId });
                    const wish = await em
                        .getRepository(WishlistEntryEntity)
                        .findOne({ album: albumId });
                    if (!remainingNamed && !standard && !wish) {
                        if (!change.confirmRemoval)
                            throw new LibraryError(
                                'Confirm removal of this album and its locally stored metadata and corrections.',
                                409,
                            );
                        em.remove(edition.album);
                        await em.flush();
                        return null;
                    }
                    if (change.list === 'library')
                        edition.libraryFormats = null;
                    else edition.wishlistFormats = null;
                } else if (change.list === 'library') {
                    edition.libraryFormats = change.formats;
                } else {
                    edition.wishlistFormats = change.formats;
                }
                await em.flush();
                return {
                    id: edition.id,
                    name: edition.name,
                    libraryFormats: edition.libraryFormats ?? null,
                    wishlistFormats: edition.wishlistFormats ?? null,
                    userFormats: edition.userFormats,
                };
            }),
        );
    } catch (error) {
        if (error instanceof UniqueConstraintViolationException) {
            throw new LibraryError(editionNameConflictMessage, 409);
        }
        throw error;
    }
}
