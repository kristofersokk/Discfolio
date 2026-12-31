import { randomUUID } from 'node:crypto';
import { MikroORM, type EntityManager } from '@mikro-orm/sqlite';
import type { InferEntity } from '@mikro-orm/core';
import type { z } from 'zod';
import { createDatabaseConfig } from '@/db/config';
import {
    AlbumEntity,
    CatalogReleaseEntity,
    CopyEntity,
    EditionEntity,
    WishlistSelectionEntity,
} from '@/db/entities';
import { queueWrite } from '@/db/write-queue';
import { hiddenEditionIds } from './edition-derivation.ts';
import { newSavedAlbumData } from './metadata.ts';
import { releaseElsewhereText } from './release-collection.ts';
import {
    compareEditions,
    editionDisplayName,
    ownedFormatSchema,
    ownedFormats,
    sameEditions,
    standardEditionName,
    unknownEditionName,
    type editionSelectionsChangeSchema,
    type releaseCollectionChangeSchema,
    type scopedCollectionRemovalSchema,
    type wishSaveSchema,
    type AlbumLink,
    type OwnedFormat,
} from './schemas.ts';
import { EditionsChangedError, LibraryError } from './store.ts';

type Change = z.infer<typeof editionSelectionsChangeSchema>;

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

/** The Formats the Edition's Releases come in, in Format order. */
export function editionFormats(
    releases: InferEntity<typeof CatalogReleaseEntity>[],
    editionId: string,
): OwnedFormat[] {
    const formats = new Set(
        releases
            .filter((release) => release.edition?.id === editionId)
            .flatMap((release) => release.formats),
    );
    return ownedFormats.filter((format) => formats.has(format));
}

/**
 * The Releases of the Album, or only the given one, that Copies and wishes in
 * other Albums name, with those Albums. MusicBrainz moved such a Release here,
 * and its entries wait in the old Album until the collector moves them.
 */
async function releasesElsewhere(
    em: EntityManager,
    albumId: string,
    releaseId?: string,
) {
    const where = {
        album: { $ne: albumId },
        release: { album: albumId, ...(releaseId && { id: releaseId }) },
    };
    const options = {
        populate: ['album'],
        orderBy: { album: { title: 'asc', id: 'asc' } },
    } as const;
    const copies = await em.getRepository(CopyEntity).find(where, options);
    const wishes = await em
        .getRepository(WishlistSelectionEntity)
        .find(where, options);
    const found = new Map<
        string,
        { releaseId: string; library: AlbumLink[]; wishlist: AlbumLink[] }
    >();
    for (const [list, entries] of [
        ['library', copies],
        ['wishlist', wishes],
    ] as const)
        for (const { release, album } of entries) {
            if (!release) continue;
            const entry = found.get(release.id) ?? {
                releaseId: release.id,
                library: [],
                wishlist: [],
            };
            found.set(release.id, entry);
            if (!entry[list].some(({ id }) => id === album.id))
                entry[list].push({ id: album.id, title: album.title });
        }
    return [...found.values()];
}

/**
 * The Album's Editions with their Copies and wishes, without the hidden ones
 * (see `hiddenEditionIds`), such as one whose last Copy was just removed.
 */
export async function listEditionSelections(albumId: string) {
    return withDatabase(async (orm) => {
        const em = orm.em.fork();
        const hidden = await hiddenEditionIds(em, albumId);
        const editions = await em
            .getRepository(EditionEntity)
            .find(
                { album: albumId, id: { $nin: [...hidden] } },
                { orderBy: { id: 'asc' } },
            );
        const allCopies = await em
            .getRepository(CopyEntity)
            .find({ album: albumId }, { populate: ['release.album'] });
        const allWishes = await em
            .getRepository(WishlistSelectionEntity)
            .find({ album: albumId }, { populate: ['release.album'] });
        const movedReleases = (editionId: string) => {
            const moved = new Map<
                string,
                { copies: number; wishes: number; album: AlbumLink }
            >();
            for (const [kind, entries] of [
                ['copies', allCopies],
                ['wishes', allWishes],
            ] as const)
                for (const { edition, release } of entries) {
                    if (
                        !release ||
                        edition?.id !== editionId ||
                        release.album.id === albumId
                    )
                        continue;
                    const { id, title } = release.album;
                    const entry = moved.get(release.id) ?? {
                        copies: 0,
                        wishes: 0,
                        album: { id, title },
                    };
                    entry[kind] += 1;
                    moved.set(release.id, entry);
                }
            return [...moved.values()];
        };
        const releases = await em
            .getRepository(CatalogReleaseEntity)
            .find({ album: albumId });
        const copies = allCopies.filter((copy) => copy.release == null);
        const wishes = allWishes.filter((wish) => wish.release == null);
        const albumWish = allWishes.find((wish) => wish.edition == null);
        return {
            hasLibrary: allCopies.length > 0,
            hasWishlist: allWishes.length > 0,
            albumWishFormats: albumWish?.formats ?? null,
            libraryReleaseIds: [
                ...new Set(
                    allCopies.flatMap((copy) =>
                        copy.release ? [copy.release.id] : [],
                    ),
                ),
            ],
            libraryReleaseCopyCounts: [
                ...allCopies.reduce((counts, copy) => {
                    if (copy.release)
                        counts.set(
                            copy.release.id,
                            (counts.get(copy.release.id) ?? 0) + 1,
                        );
                    return counts;
                }, new Map<string, number>()),
            ].map(([releaseId, count]) => ({ releaseId, count })),
            wishlistReleaseIds: allWishes.flatMap((wish) =>
                wish.release ? [wish.release.id] : [],
            ),
            releasesElsewhere: await releasesElsewhere(em, albumId),
            editions: editions.toSorted(compareEditions).map((edition) => {
                const owned = copies.filter(
                    (copy) => copy.edition.id === edition.id,
                );
                const wish = wishes.find(
                    (entry) => entry.edition?.id === edition.id,
                );
                return {
                    id: edition.id,
                    kind: edition.kind,
                    name: editionDisplayName(edition),
                    derivedName: edition.name,
                    formats: editionFormats(releases, edition.id),
                    movedReleases: movedReleases(edition.id),
                    copies: allCopies
                        .filter((copy) => copy.edition.id === edition.id)
                        .map(({ release, format }) => ({
                            releaseId: release?.id ?? null,
                            formats:
                                release?.formats ??
                                (format === null ? [] : [format]),
                        })),
                    libraryFormats: owned.length
                        ? [
                              ...new Set(
                                  owned.map((copy) =>
                                      ownedFormatSchema.parse(copy.format),
                                  ),
                              ),
                          ]
                        : null,
                    libraryCopyCount: owned.length,
                    wishlistFormats: wish?.formats ?? null,
                    libraryCount: allCopies.filter(
                        (copy) => copy.edition.id === edition.id,
                    ).length,
                    wishlistCount: allWishes.filter(
                        (entry) => entry.edition?.id === edition.id,
                    ).length,
                };
            }),
        };
    });
}

/**
 * Removes a list's entries of the Album's Editions, or of one of them. The
 * Album wish names no Edition and stays (see `removeAlbumWish`).
 */
export async function removeScopedCollection(
    albumId: string,
    change: z.infer<typeof scopedCollectionRemovalSchema>,
) {
    await withDatabase((orm) =>
        queueWrite(orm, async (em) => {
            const copies = await em
                .getRepository(CopyEntity)
                .find({ album: albumId });
            const wishes = await em
                .getRepository(WishlistSelectionEntity)
                .find({ album: albumId });
            const inScope = ({
                edition,
            }: Pick<(typeof wishes)[number], 'edition'>) =>
                edition != null &&
                (change.editionId === undefined ||
                    edition.id === change.editionId);
            const scoped =
                change.list === 'library'
                    ? copies.filter(inScope)
                    : wishes.filter(inScope);
            const total = copies.length + wishes.length;
            if (
                scoped.length &&
                (scoped.length > 1 || scoped.length === total) &&
                !change.confirmRemoval
            )
                throw new LibraryError(
                    'Confirm removal of multiple entries or the last collection entry.',
                    409,
                );
            for (const entry of scoped) em.remove(entry);
            await em.flush();
        }),
    );
    return listEditionSelections(albumId);
}

export async function listSelectedAlbums(
    list: 'library' | 'wishlist',
    albumId?: string,
) {
    return withDatabase(async (orm) => {
        const em = orm.em.fork();
        const table = list === 'library' ? 'copies' : 'wishlist_selections';
        const present = await em
            .getConnection()
            .execute(
                "select name from sqlite_master where type = 'table' and name = ?",
                [table],
            );
        if (!present.length) return [];
        const rows =
            list === 'library'
                ? await em
                      .getRepository(CopyEntity)
                      .find(albumId ? { album: albumId } : {}, {
                          populate: ['album', 'edition'],
                      })
                : await em
                      .getRepository(WishlistSelectionEntity)
                      .find(albumId ? { album: albumId } : {}, {
                          populate: ['album', 'edition'],
                      });
        const grouped = new Map<
            string,
            {
                id: string;
                title: string;
                artist: string;
                year: string | null;
                credits: (typeof rows)[number]['album']['credits'];
                formats: OwnedFormat[];
                dateAdded: string | null;
                hasUnknownFormat?: boolean;
                anyEdition?: boolean;
                editionId?: string;
                editionName?: string;
            }
        >();
        for (const row of rows) {
            const { edition } = row;
            const key = `${row.album.id}:${edition?.id}`;
            let entry = grouped.get(key);
            if (!entry) {
                entry = {
                    id: row.album.id,
                    title: row.album.title,
                    artist: row.album.artist,
                    year: row.album.year ?? null,
                    credits: row.album.credits,
                    formats: [],
                    dateAdded: row.dateAdded ?? null,
                    ...(list === 'library' ? { hasUnknownFormat: false } : {}),
                    ...(!edition
                        ? { anyEdition: true }
                        : edition.kind === 'standard' &&
                            editionDisplayName(edition) === standardEditionName
                          ? {}
                          : {
                                editionId: edition.id,
                                editionName: editionDisplayName(edition),
                            }),
                };
                grouped.set(key, entry);
            }
            if (
                row.dateAdded &&
                (!entry.dateAdded ||
                    Date.parse(row.dateAdded) > Date.parse(entry.dateAdded))
            )
                entry.dateAdded = row.dateAdded;
            const formats =
                'formats' in row
                    ? row.formats
                    : row.format
                      ? [ownedFormatSchema.parse(row.format)]
                      : [];
            entry.formats = [...new Set([...entry.formats, ...formats])];
            if (
                list === 'library' &&
                !('formats' in row) &&
                row.format === null
            )
                entry.hasUnknownFormat = true;
        }
        return [...grouped.values()];
    });
}

/**
 * The selected Edition; null is the Album's Unknown edition, created while
 * the Album shows none, such as before its Releases are discovered. A hidden
 * one is used then.
 */
function selectedEdition(
    em: EntityManager,
    album: InferEntity<typeof AlbumEntity>,
    editions: InferEntity<typeof EditionEntity>[],
    hidden: ReadonlySet<string>,
    id: string | null,
): InferEntity<typeof EditionEntity> {
    if (id === null) {
        const shown = editions.filter((edition) => !hidden.has(edition.id));
        const stored = (shown.length ? shown : editions).find(
            (edition) => edition.kind === 'unknown',
        );
        if (stored) return stored;
        // The editor offers a new Unknown edition only while the Album has no
        // Editions; once some are derived, the editor must show them first.
        if (shown.length)
            throw new LibraryError(
                'This Album has Editions now. Reload and try again.',
                409,
            );
        const unknown = em.create(EditionEntity, {
            id: randomUUID(),
            album,
            kind: 'unknown',
            name: unknownEditionName,
            trackCount: null,
        });
        editions.push(unknown);
        return unknown;
    }
    const edition = editions.find(
        (item) => item.id === id && !hidden.has(item.id),
    );
    if (!edition)
        throw new LibraryError(
            'This Edition no longer exists. Reload and try again.',
            409,
        );
    return edition;
}

/** The saved Album, saved now from its details if this is its first entry. */
async function savedAlbum(
    em: EntityManager,
    albumId: string,
    details: Change['album'],
): Promise<InferEntity<typeof AlbumEntity>> {
    const albums = em.getRepository(AlbumEntity);
    let album = await albums.findOne({ id: albumId });
    if (!album && details?.id === albumId) {
        album = albums.create(newSavedAlbumData(details));
        em.persist(album);
    }
    if (!album)
        throw new LibraryError(
            'Album details are unavailable. Reload and retry.',
            409,
        );
    return album;
}

/**
 * Refuses a wish for an exact Release that is in the Library: a Release is
 * never both owned and wanted.
 */
async function refuseOwnedWish(
    em: EntityManager,
    albumId: string,
    releaseId: string,
) {
    const copies = await em
        .getRepository(CopyEntity)
        .count({ album: albumId, release: releaseId });
    if (copies)
        throw new LibraryError('This Release is already in your Library.', 409);
}

/**
 * Refuses to add or wish for a Release that a Copy or wish in another Album
 * names: that entry is moved here instead (see `moveReleaseEntries`).
 */
async function refuseSavedElsewhere(
    em: EntityManager,
    albumId: string,
    releaseId: string,
) {
    const [elsewhere] = await releasesElsewhere(em, albumId, releaseId);
    if (elsewhere)
        throw new LibraryError(
            `This Release is already saved: ${releaseElsewhereText(elsewhere)}. Move it here instead.`,
            409,
        );
}

/**
 * Moves every Copy and the wish that name the Release from the Albums that
 * listed it before to its Edition in this one, with their dates. The wish is
 * removed when there is a Copy, as a Release is never both owned and wanted.
 * Repeating the move changes nothing.
 */
export async function moveReleaseEntries(albumId: string, releaseId: string) {
    await withDatabase((orm) =>
        queueWrite(orm, async (em) => {
            const release = await em
                .getRepository(CatalogReleaseEntity)
                .findOne(
                    { id: releaseId, album: albumId },
                    { populate: ['album', 'edition'] },
                );
            if (!release)
                throw new LibraryError(
                    'This Release is not in this Album. Reload and try again.',
                    409,
                );
            const { album, edition } = release;
            if (!edition)
                throw new LibraryError(
                    'Choose an Edition for this Release first.',
                    409,
                );
            const copies = await em
                .getRepository(CopyEntity)
                .find({ release: releaseId });
            const wishes = await em
                .getRepository(WishlistSelectionEntity)
                .find({ release: releaseId });
            if (!copies.length && !wishes.length)
                throw new LibraryError(
                    'This Release is no longer in your Library or on your Wishlist.',
                    409,
                );
            // Wishes in several Albums become one, with the earliest date.
            const [wish] = copies.length
                ? []
                : wishes.toSorted(
                      (a, b) =>
                          (a.dateAdded ? Date.parse(a.dateAdded) : Infinity) -
                              (b.dateAdded
                                  ? Date.parse(b.dateAdded)
                                  : Infinity) || 0,
                  );
            for (const entry of [...copies, ...(wish ? [wish] : [])]) {
                entry.album = album;
                entry.edition = edition;
            }
            for (const other of wishes) if (other !== wish) em.remove(other);
            await em.flush();
        }),
    );
    return listEditionSelections(albumId);
}

/**
 * Applies a Release row's change to one exact Release. It names only that
 * Release, so a row whose view of the other selections is out of date can
 * never replace or delete them.
 */
export async function changeReleaseCollection(
    albumId: string,
    change: z.infer<typeof releaseCollectionChangeSchema>,
) {
    await withDatabase((orm) =>
        queueWrite(orm, async (em) => {
            const release = await em
                .getRepository(CatalogReleaseEntity)
                .findOne({ id: change.releaseId, album: albumId });
            if (!release)
                throw new LibraryError(
                    'This Release is not in this Album. Reload and try again.',
                    409,
                );
            const wishes = await em
                .getRepository(WishlistSelectionEntity)
                .find({ album: albumId, release: change.releaseId });
            const edition = release.edition;
            if (!edition)
                throw new LibraryError(
                    'Choose an Edition for this Release first.',
                    409,
                );
            const album = await savedAlbum(em, albumId, change.album);
            const dateAdded = new Date().toISOString();
            if (change.list === 'library') {
                const copies = await em
                    .getRepository(CopyEntity)
                    .count({ album: albumId, release: change.releaseId });
                if (!copies) {
                    await refuseSavedElsewhere(em, albumId, change.releaseId);
                    // Adding an exact Release to the Library removes its
                    // exact wish; a wish for the whole Edition is kept.
                    for (const wish of wishes) em.remove(wish);
                    em.create(CopyEntity, {
                        id: randomUUID(),
                        album,
                        edition,
                        release,
                        format: null,
                        dateAdded,
                    });
                }
            } else {
                await refuseOwnedWish(em, albumId, change.releaseId);
                if (!wishes.length) {
                    await refuseSavedElsewhere(em, albumId, change.releaseId);
                    em.create(WishlistSelectionEntity, {
                        id: randomUUID(),
                        album,
                        edition,
                        release,
                        formats: [],
                        dateAdded,
                    });
                }
            }
            await em.flush();
        }),
    );
    return listEditionSelections(albumId);
}

/**
 * Wishes for the Album in any Edition, in the Formats, or in any without one.
 * The Album has one such wish: if it exists, its Formats change and its date
 * stays. Neither this nor removing it touches the Album's other wishes.
 */
export async function saveAlbumWish(
    albumId: string,
    { formats: chosen, album: details }: z.infer<typeof wishSaveSchema>,
) {
    const formats = ownedFormats.filter((format) => chosen.includes(format));
    await withDatabase((orm) =>
        queueWrite(orm, async (em) => {
            const album = await savedAlbum(em, albumId, details);
            const wish = await em
                .getRepository(WishlistSelectionEntity)
                .findOne({ album: albumId, edition: null });
            if (wish) wish.formats = formats;
            else
                em.create(WishlistSelectionEntity, {
                    id: randomUUID(),
                    album,
                    edition: null,
                    release: null,
                    formats,
                    dateAdded: new Date().toISOString(),
                });
            await em.flush();
        }),
    );
    return listEditionSelections(albumId);
}

/** Removes the Album wish; see `saveAlbumWish`. */
export async function removeAlbumWish(albumId: string) {
    await withDatabase((orm) =>
        queueWrite(orm, (em) =>
            em.nativeDelete(WishlistSelectionEntity, {
                album: albumId,
                edition: null,
            }),
        ),
    );
    return listEditionSelections(albumId);
}

/**
 * Saves a collection dialog's draft, which replaces the list's whole-Edition
 * Copies or wishes. It is refused when the Album's shown Editions are not the
 * ones the draft was made from.
 */
export async function saveEditionSelections(albumId: string, change: Change) {
    await withDatabase((orm) =>
        queueWrite(orm, async (em) => {
            const album = await savedAlbum(em, albumId, change.album);

            const editions = await em
                .getRepository(EditionEntity)
                .find({ album: albumId });
            const hidden = await hiddenEditionIds(em, albumId);
            if (
                !sameEditions(
                    editions.filter((edition) => !hidden.has(edition.id)),
                    change.draftEditions,
                )
            )
                throw new EditionsChangedError();
            const dateAdded = new Date().toISOString();
            if (change.removeReleaseIds.length) {
                if (change.list === 'library') {
                    const copies = await em.getRepository(CopyEntity).find({
                        album: albumId,
                        release: { $in: change.removeReleaseIds },
                    });
                    if (copies.length && !change.confirmRemoval)
                        throw new LibraryError(
                            'Confirm removal of all Copies of the selected Releases.',
                            409,
                        );
                    for (const copy of copies) em.remove(copy);
                } else {
                    const wishes = await em
                        .getRepository(WishlistSelectionEntity)
                        .find({
                            album: albumId,
                            release: { $in: change.removeReleaseIds },
                        });
                    for (const wish of wishes) em.remove(wish);
                }
            }
            const selected = new Map<string, OwnedFormat[]>();
            const matchingWishesToRemove = new Set<string>();
            for (const selection of change.selections) {
                const edition = selectedEdition(
                    em,
                    album,
                    editions,
                    hidden,
                    selection.editionId,
                );
                if (selection.formats !== null)
                    selected.set(edition.id, selection.formats);
                if (change.list === 'library' && selection.removeWish)
                    matchingWishesToRemove.add(edition.id);
                for (const releaseId of selection.releaseIds) {
                    const release = await em
                        .getRepository(CatalogReleaseEntity)
                        .findOne({ id: releaseId, album: albumId });
                    if (!release || release.edition?.id !== edition.id)
                        throw new LibraryError(
                            'Release does not belong to this Edition.',
                            400,
                        );
                    if (change.list === 'library') {
                        const copies = await em.getRepository(CopyEntity).find({
                            album: albumId,
                            release: releaseId,
                        });
                        if (!copies.length)
                            await refuseSavedElsewhere(em, albumId, releaseId);
                        // Adding an exact Release to the Library removes its
                        // exact wish; a Release owned before this rule may
                        // still have one, removed only on request. A wish for
                        // the whole Edition is kept.
                        if (
                            !copies.length ||
                            selection.removeWishReleaseIds.includes(releaseId)
                        ) {
                            const wishes = await em
                                .getRepository(WishlistSelectionEntity)
                                .find({ album: albumId, release: releaseId });
                            for (const wish of wishes) em.remove(wish);
                        }
                        if (!copies.length)
                            em.create(CopyEntity, {
                                id: randomUUID(),
                                album,
                                edition,
                                release,
                                format: null,
                                dateAdded,
                            });
                    } else {
                        const wish = await em
                            .getRepository(WishlistSelectionEntity)
                            .findOne({ album: albumId, release: releaseId });
                        if (!wish) {
                            await refuseOwnedWish(em, albumId, releaseId);
                            await refuseSavedElsewhere(em, albumId, releaseId);
                            em.create(WishlistSelectionEntity, {
                                id: randomUUID(),
                                album,
                                edition,
                                release,
                                formats: [],
                                dateAdded,
                            });
                        }
                    }
                }
            }
            if (change.list === 'library') {
                const copies = await em
                    .getRepository(CopyEntity)
                    .find({ album: albumId, release: null });
                const removed = copies.filter(
                    (copy) =>
                        !selected
                            .get(copy.edition.id)
                            ?.includes(ownedFormatSchema.parse(copy.format)),
                );
                if (removed.length > 1 && !change.confirmRemoval)
                    throw new LibraryError(
                        'Confirm removal of multiple Copies.',
                        409,
                    );
                for (const copy of removed) em.remove(copy);
                for (const edition of editions) {
                    for (const format of selected.get(edition.id) ?? []) {
                        if (
                            !copies.some(
                                (copy) =>
                                    copy.edition.id === edition.id &&
                                    copy.format === format,
                            )
                        )
                            em.create(CopyEntity, {
                                id: randomUUID(),
                                album,
                                edition,
                                release: null,
                                format,
                                dateAdded,
                            });
                    }
                }
                if (matchingWishesToRemove.size) {
                    const wishes = await em
                        .getRepository(WishlistSelectionEntity)
                        .find({ album: albumId, release: null });
                    for (const wish of wishes)
                        if (
                            wish.edition &&
                            matchingWishesToRemove.has(wish.edition.id)
                        )
                            em.remove(wish);
                }
            } else {
                const wishes = (
                    await em
                        .getRepository(WishlistSelectionEntity)
                        .find({ album: albumId, release: null })
                ).flatMap((wish) =>
                    // The draft has no choice about the Album wish.
                    wish.edition ? [{ wish, editionId: wish.edition.id }] : [],
                );
                const removed = wishes.filter(
                    ({ editionId }) => !selected.has(editionId),
                );
                if (removed.length > 1 && !change.confirmRemoval)
                    throw new LibraryError(
                        'Confirm removal of multiple Wishlist selections.',
                        409,
                    );
                for (const { wish, editionId } of wishes) {
                    const formats = selected.get(editionId);
                    if (formats === undefined) em.remove(wish);
                    else wish.formats = formats;
                }
                for (const edition of editions) {
                    const formats = selected.get(edition.id);
                    if (
                        formats !== undefined &&
                        !wishes.some(
                            ({ editionId }) => editionId === edition.id,
                        )
                    )
                        em.create(WishlistSelectionEntity, {
                            id: randomUUID(),
                            album,
                            edition,
                            release: null,
                            formats,
                            dateAdded,
                        });
                }
            }
            await em.flush();
        }),
    );
    return listEditionSelections(albumId);
}
