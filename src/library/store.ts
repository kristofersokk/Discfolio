import { MikroORM } from '@mikro-orm/sqlite';
import { getAlbum } from '../catalog/musicbrainz.ts';
import { createDatabaseConfig } from '../db/config.ts';
import { AlbumEntity, StandardEditionEntity } from '../db/entities.ts';
import type { OwnedFormat, SavedAlbum } from './schemas.ts';

export class LibraryError extends Error {
    readonly status: number;

    constructor(message: string, status: number) {
        super(message);
        this.status = status;
    }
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
        const editions = await orm.em
            .fork()
            .getRepository(StandardEditionEntity)
            .findAll({
                populate: ['album'],
            });
        return editions
            .map(({ album, formats }) => ({
                id: album.id,
                title: album.title,
                artist: album.artist,
                year: album.year ?? null,
                credits: album.credits,
                formats,
            }))
            .sort(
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
        const { album, formats } = edition;
        return {
            id: album.id,
            title: album.title,
            artist: album.artist,
            year: album.year ?? null,
            credits: album.credits,
            formats,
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
    const existing = await findSavedAlbum(id);
    if (!existing && change.mode === 'replace') {
        throw new LibraryError('This album is not in your Library.', 404);
    }
    const catalogAlbum = existing ? null : await getAlbum(id);

    return withDatabase((orm) =>
        orm.em.fork().transactional(async (em) => {
            const editions = em.getRepository(StandardEditionEntity);
            let edition = await editions.findOne(
                { album: id },
                { populate: ['album'] },
            );
            if (!edition) {
                if (!catalogAlbum) {
                    throw new LibraryError(
                        'This album changed. Please reload and try again.',
                        409,
                    );
                }
                const album = em
                    .getRepository(AlbumEntity)
                    .create(catalogAlbum);
                edition = editions.create({ album, formats: change.formats });
                em.persist([album, edition]);
            } else {
                const formats =
                    change.mode === 'add'
                        ? [...new Set([...edition.formats, ...change.formats])]
                        : change.formats;
                if (formats.length === 0) {
                    if (!change.confirmRemoval) {
                        throw new LibraryError(
                            'Confirm removal of this album and its locally stored metadata and corrections.',
                            409,
                        );
                    }
                    em.remove(edition.album);
                    await em.flush();
                    return null;
                }
                edition.formats = formats;
            }
            await em.flush();
            const { album, formats } = edition;
            return {
                id: album.id,
                title: album.title,
                artist: album.artist,
                year: album.year ?? null,
                credits: album.credits,
                formats,
            };
        }),
    );
}
