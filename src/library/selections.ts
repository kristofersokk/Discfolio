import { randomUUID } from 'node:crypto';
import { MikroORM } from '@mikro-orm/sqlite';
import type { z } from 'zod';
import { createDatabaseConfig } from '../db/config.ts';
import {
    AlbumEntity,
    CatalogReleaseEntity,
    CopyEntity,
    EditionEntity,
    NamedEditionEntity,
    StandardEditionEntity,
    WishlistEntryEntity,
    WishlistSelectionEntity,
} from '../db/entities.ts';
import { newSavedAlbumData } from './metadata.ts';
import {
    normalizeEditionName,
    ownedFormatSchema,
    type editionSelectionsChangeSchema,
    type scopedCollectionRemovalSchema,
    type OwnedFormat,
} from './schemas.ts';
import { LibraryError } from './store.ts';

type Change = z.infer<typeof editionSelectionsChangeSchema>;

function findLegacyEntryForEdition<T extends { normalizedName: string }>(
    entries: readonly T[],
    editionName: string,
): T | undefined {
    return entries.find((entry) => entry.normalizedName === editionName);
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

export async function listEditionSelections(albumId: string) {
    return withDatabase(async (orm) => {
        const em = orm.em.fork();
        const editions = await em
            .getRepository(EditionEntity)
            .find({ album: albumId });
        const allCopies = await em
            .getRepository(CopyEntity)
            .find({ album: albumId }, { populate: ['edition'] });
        const allWishes = await em
            .getRepository(WishlistSelectionEntity)
            .find({ album: albumId }, { populate: ['edition'] });
        const copies = allCopies.filter((copy) => copy.release == null);
        const wishes = allWishes.filter((wish) => wish.release == null);
        const standard = await em
            .getRepository(StandardEditionEntity)
            .findOne({ album: albumId });
        const standardWish = await em
            .getRepository(WishlistEntryEntity)
            .findOne({ album: albumId });
        const named = await em
            .getRepository(NamedEditionEntity)
            .find({ album: albumId });
        const rows = editions.map((edition) => {
            const owned = copies.filter(
                (copy) => copy.edition?.id === edition.id,
            );
            const wish = wishes.find(
                (entry) => entry.edition?.id === edition.id,
            );
            return {
                id: edition.id,
                name: edition.name ?? null,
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
            };
        });
        const legacy = [
            ...(standard || standardWish
                ? [
                      {
                          id: albumId,
                          name: null,
                          libraryFormats: standard?.formats ?? null,
                          wishlistFormats: standardWish?.formats ?? null,
                      },
                  ]
                : []),
            ...named.map((edition) => ({
                id: edition.id,
                name: edition.name,
                libraryFormats: edition.libraryFormats ?? null,
                wishlistFormats: edition.wishlistFormats ?? null,
            })),
        ];
        for (const item of legacy) {
            const row = rows.find((edition) =>
                item.name === null
                    ? edition.name === null
                    : edition.name !== null &&
                      normalizeEditionName(edition.name) ===
                          normalizeEditionName(item.name),
            );
            if (!row) {
                rows.push({
                    ...item,
                    libraryCopyCount: item.libraryFormats?.length ?? 0,
                });
                continue;
            }
            if (item.libraryFormats !== null) {
                row.libraryFormats = [
                    ...new Set([
                        ...(row.libraryFormats ?? []),
                        ...item.libraryFormats,
                    ]),
                ];
                row.libraryCopyCount += item.libraryFormats.length;
            }
            if (item.wishlistFormats !== null) {
                row.wishlistFormats =
                    row.wishlistFormats === null
                        ? item.wishlistFormats
                        : row.wishlistFormats.length === 0 ||
                            item.wishlistFormats.length === 0
                          ? []
                          : [
                                ...new Set([
                                    ...row.wishlistFormats,
                                    ...item.wishlistFormats,
                                ]),
                            ];
            }
        }
        return {
            hasLibrary:
                allCopies.length > 0 ||
                legacy.some((item) => item.libraryFormats !== null),
            hasWishlist:
                allWishes.length > 0 ||
                legacy.some((item) => item.wishlistFormats !== null),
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
            editions: rows
                .map((row) => ({
                    ...row,
                    libraryCount:
                        allCopies.filter((copy) => copy.edition?.id === row.id)
                            .length +
                        legacy
                            .filter((item) =>
                                item.name === null || row.name === null
                                    ? item.name === row.name
                                    : normalizeEditionName(item.name) ===
                                      normalizeEditionName(row.name),
                            )
                            .reduce(
                                (sum, item) =>
                                    sum + (item.libraryFormats?.length ?? 0),
                                0,
                            ),
                    wishlistCount:
                        allWishes.filter((wish) => wish.edition?.id === row.id)
                            .length +
                        legacy.filter(
                            (item) =>
                                (item.name === null || row.name === null
                                    ? item.name === row.name
                                    : normalizeEditionName(item.name) ===
                                      normalizeEditionName(row.name)) &&
                                item.wishlistFormats !== null,
                        ).length,
                }))
                .sort((a, b) =>
                    a.name === null
                        ? -1
                        : b.name === null
                          ? 1
                          : a.name.localeCompare(b.name),
                ),
        };
    });
}

export async function removeScopedCollection(
    albumId: string,
    change: z.infer<typeof scopedCollectionRemovalSchema>,
) {
    await withDatabase((orm) =>
        orm.em.fork().transactional(async (em) => {
            const copies = await em
                .getRepository(CopyEntity)
                .find({ album: albumId }, { populate: ['edition'] });
            const wishes = await em
                .getRepository(WishlistSelectionEntity)
                .find({ album: albumId }, { populate: ['edition'] });
            const standard = await em
                .getRepository(StandardEditionEntity)
                .findOne({ album: albumId });
            const standardWish = await em
                .getRepository(WishlistEntryEntity)
                .findOne({ album: albumId });
            const named = await em
                .getRepository(NamedEditionEntity)
                .find({ album: albumId });
            const matches = (name: string | null | undefined) =>
                change.edition === undefined ||
                (name !== undefined &&
                    (name === null
                        ? change.edition === null
                        : change.edition !== null &&
                          normalizeEditionName(name) ===
                              normalizeEditionName(change.edition)));
            const scopedCopies = copies.filter((copy) =>
                matches(copy.edition?.name),
            );
            const scopedWishes = wishes.filter((wish) =>
                matches(wish.edition?.name),
            );
            const scopedNamed = named.filter((edition) =>
                matches(edition.name),
            );
            const legacyCount =
                change.list === 'library'
                    ? (matches(null) ? (standard?.formats.length ?? 0) : 0) +
                      scopedNamed.reduce(
                          (sum, item) =>
                              sum + (item.libraryFormats?.length ?? 0),
                          0,
                      )
                    : (matches(null) && standardWish ? 1 : 0) +
                      scopedNamed.filter(
                          (item) => item.wishlistFormats !== null,
                      ).length;
            const removed =
                (change.list === 'library'
                    ? scopedCopies.length
                    : scopedWishes.length) + legacyCount;
            const total =
                copies.length +
                wishes.length +
                (standard?.formats.length ?? 0) +
                (standardWish ? 1 : 0) +
                named.reduce(
                    (sum, item) =>
                        sum +
                        (item.libraryFormats?.length ?? 0) +
                        (item.wishlistFormats === null ? 0 : 1),
                    0,
                );
            if (
                removed &&
                (removed > 1 || removed === total) &&
                !change.confirmRemoval
            )
                throw new LibraryError(
                    'Confirm removal of multiple entries or the last collection entry and its local metadata. Cached artwork will remain.',
                    409,
                );
            if (change.list === 'library') {
                for (const copy of scopedCopies) em.remove(copy);
                if (matches(null) && standard) em.remove(standard);
                for (const item of scopedNamed) item.libraryFormats = null;
            } else {
                for (const wish of scopedWishes) em.remove(wish);
                if (matches(null) && standardWish) em.remove(standardWish);
                for (const item of scopedNamed) item.wishlistFormats = null;
            }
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
                editionId?: string;
                editionName?: string;
            }
        >();
        for (const row of rows) {
            const key = `${row.album.id}:${row.edition?.id ?? ''}`;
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
                    ...(row.edition &&
                    !row.edition.isStandard &&
                    row.edition.name
                        ? {
                              editionId: row.edition.id,
                              editionName: row.edition.name,
                          }
                        : {}),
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

export async function saveEditionSelections(albumId: string, change: Change) {
    await withDatabase((orm) =>
        orm.em.fork().transactional(async (em) => {
            const albums = em.getRepository(AlbumEntity);
            let album = await albums.findOne({ id: albumId });
            if (!album && change.album?.id === albumId) {
                album = albums.create(newSavedAlbumData(change.album));
                em.persist(album);
            }
            if (!album)
                throw new LibraryError(
                    'Album details are unavailable. Reload and retry.',
                    409,
                );

            const editions = em.getRepository(EditionEntity);
            const existing = await editions.find({ album: albumId });
            const namedLegacy = await em
                .getRepository(NamedEditionEntity)
                .find({ album: albumId });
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
                const normalizedName = selection.name
                    ? normalizeEditionName(selection.name)
                    : '';
                let edition = existing.find(
                    (item) => item.normalizedName === normalizedName,
                );
                if (!edition) {
                    edition = editions.create({
                        id: randomUUID(),
                        album,
                        name: selection.name,
                        normalizedName,
                        isStandard: selection.name === null,
                    });
                    em.persist(edition);
                    existing.push(edition);
                }
                if (selection.formats !== null)
                    selected.set(edition.id, selection.formats);
                if (change.list === 'library' && selection.removeWish)
                    matchingWishesToRemove.add(edition.id);
                for (const releaseId of selection.releaseIds) {
                    const release = await em
                        .getRepository(CatalogReleaseEntity)
                        .findOne({
                            id: releaseId,
                            album: albumId,
                        });
                    const named = release?.editionId
                        ? namedLegacy.find(
                              (item) => item.id === release.editionId,
                          )
                        : null;
                    if (
                        !release ||
                        (release.standard && !edition.isStandard) ||
                        (release.editionId &&
                            (!named || named.normalizedName !== normalizedName))
                    )
                        throw new LibraryError(
                            'Release does not belong to this Edition.',
                            400,
                        );
                    const classifiedEdition =
                        release.standard || release.editionId ? edition : null;
                    if (change.list === 'library') {
                        if (
                            selection.removeWishReleaseIds.includes(releaseId)
                        ) {
                            const wishes = await em
                                .getRepository(WishlistSelectionEntity)
                                .find({ album: albumId, release: releaseId });
                            for (const wish of wishes) em.remove(wish);
                        }
                        const copies = await em.getRepository(CopyEntity).find({
                            album: albumId,
                            release: releaseId,
                        });
                        if (!copies.length)
                            em.persist(
                                em.getRepository(CopyEntity).create({
                                    id: randomUUID(),
                                    album,
                                    edition: classifiedEdition,
                                    release,
                                    format: null,
                                    dateAdded,
                                }),
                            );
                    } else {
                        const wish = await em
                            .getRepository(WishlistSelectionEntity)
                            .findOne({
                                album: albumId,
                                release: releaseId,
                            });
                        if (!wish)
                            em.persist(
                                em
                                    .getRepository(WishlistSelectionEntity)
                                    .create({
                                        id: randomUUID(),
                                        album,
                                        edition: classifiedEdition,
                                        release,
                                        formats: [],
                                        dateAdded,
                                    }),
                            );
                    }
                }
            }
            if (change.list === 'library') {
                const standardLegacy = await em
                    .getRepository(StandardEditionEntity)
                    .findOne({ album: albumId });
                const legacy = [
                    ...(standardLegacy
                        ? [
                              {
                                  normalizedName: '',
                                  formats: standardLegacy.formats,
                                  dateAdded: standardLegacy.dateAdded,
                              },
                          ]
                        : []),
                    ...namedLegacy.flatMap((item) =>
                        item.libraryFormats == null
                            ? []
                            : [
                                  {
                                      normalizedName: item.normalizedName,
                                      formats: item.libraryFormats,
                                      dateAdded: item.libraryDateAdded,
                                  },
                              ],
                    ),
                ];
                const copies = await em
                    .getRepository(CopyEntity)
                    .find(
                        { album: albumId, release: null },
                        { populate: ['edition'] },
                    );
                const removed = copies.filter(
                    (copy) =>
                        !copy.edition ||
                        !selected
                            .get(copy.edition.id)
                            ?.includes(ownedFormatSchema.parse(copy.format)),
                );
                const removedLegacy = legacy.flatMap((item) => {
                    const edition = existing.find(
                        (value) => value.normalizedName === item.normalizedName,
                    );
                    return item.formats.filter(
                        (format) =>
                            !edition ||
                            !selected.get(edition.id)?.includes(format),
                    );
                });
                if (
                    removed.length + removedLegacy.length > 1 &&
                    !change.confirmRemoval
                )
                    throw new LibraryError(
                        'Confirm removal of multiple Copies.',
                        409,
                    );
                for (const copy of removed) em.remove(copy);
                for (const edition of existing) {
                    for (const format of selected.get(edition.id) ?? []) {
                        if (
                            !copies.some(
                                (copy) =>
                                    copy.edition?.id === edition.id &&
                                    copy.format === format,
                            )
                        ) {
                            em.persist(
                                em.getRepository(CopyEntity).create({
                                    id: randomUUID(),
                                    album,
                                    edition,
                                    release: null,
                                    format,
                                    dateAdded: (() => {
                                        const prior = findLegacyEntryForEdition(
                                            legacy,
                                            edition.normalizedName,
                                        );
                                        return prior?.formats.includes(format)
                                            ? prior.dateAdded
                                            : dateAdded;
                                    })(),
                                }),
                            );
                        }
                    }
                }
                for (const item of legacy) {
                    const edition = existing.find(
                        (value) => value.normalizedName === item.normalizedName,
                    );
                    if (!edition) continue;
                    for (const format of item.formats) {
                        if (
                            selected.get(edition.id)?.includes(format) &&
                            copies.some(
                                (copy) =>
                                    copy.edition?.id === edition.id &&
                                    copy.format === format,
                            )
                        ) {
                            em.persist(
                                em.getRepository(CopyEntity).create({
                                    id: randomUUID(),
                                    album,
                                    edition,
                                    release: null,
                                    format,
                                    dateAdded: item.dateAdded,
                                }),
                            );
                        }
                    }
                }
                if (standardLegacy) em.remove(standardLegacy);
                for (const item of namedLegacy) {
                    item.libraryFormats = null;
                    item.libraryDateAdded = null;
                }
                if (matchingWishesToRemove.size) {
                    const wishes = await em
                        .getRepository(WishlistSelectionEntity)
                        .find(
                            { album: albumId, release: null },
                            { populate: ['edition'] },
                        );
                    for (const wish of wishes) {
                        if (
                            wish.edition &&
                            matchingWishesToRemove.has(wish.edition.id)
                        )
                            em.remove(wish);
                    }
                    for (const edition of existing) {
                        if (!matchingWishesToRemove.has(edition.id)) continue;
                        if (edition.isStandard) {
                            const standardWish = await em
                                .getRepository(WishlistEntryEntity)
                                .findOne({ album: albumId });
                            if (standardWish) em.remove(standardWish);
                        } else {
                            const legacy = namedLegacy.find(
                                (item) =>
                                    item.normalizedName ===
                                    edition.normalizedName,
                            );
                            if (legacy) {
                                legacy.wishlistFormats = null;
                                legacy.wishlistDateAdded = null;
                            }
                        }
                    }
                }
            } else {
                const standardLegacy = await em
                    .getRepository(WishlistEntryEntity)
                    .findOne({ album: albumId });
                const legacy = [
                    ...(standardLegacy
                        ? [
                              {
                                  normalizedName: '',
                                  formats: standardLegacy.formats,
                                  dateAdded: standardLegacy.dateAdded,
                              },
                          ]
                        : []),
                    ...namedLegacy.flatMap((item) =>
                        item.wishlistFormats == null
                            ? []
                            : [
                                  {
                                      normalizedName: item.normalizedName,
                                      formats: item.wishlistFormats,
                                      dateAdded: item.wishlistDateAdded,
                                  },
                              ],
                    ),
                ];
                const wishes = await em
                    .getRepository(WishlistSelectionEntity)
                    .find(
                        { album: albumId, release: null },
                        { populate: ['edition'] },
                    );
                const removed = wishes.filter(
                    (wish) => !wish.edition || !selected.has(wish.edition.id),
                );
                const removedLegacy = legacy.filter((item) => {
                    const edition = existing.find(
                        (value) => value.normalizedName === item.normalizedName,
                    );
                    return !edition || !selected.has(edition.id);
                });
                if (
                    removed.length + removedLegacy.length > 1 &&
                    !change.confirmRemoval
                )
                    throw new LibraryError(
                        'Confirm removal of multiple Wishlist selections.',
                        409,
                    );
                for (const wish of wishes) {
                    const formats = wish.edition
                        ? selected.get(wish.edition.id)
                        : undefined;
                    if (formats === undefined) em.remove(wish);
                    else wish.formats = formats;
                }
                for (const edition of existing) {
                    const formats = selected.get(edition.id);
                    if (
                        formats !== undefined &&
                        !wishes.some((wish) => wish.edition?.id === edition.id)
                    ) {
                        em.persist(
                            em.getRepository(WishlistSelectionEntity).create({
                                id: randomUUID(),
                                album,
                                edition,
                                release: null,
                                formats,
                                dateAdded: (() => {
                                    const prior = findLegacyEntryForEdition(
                                        legacy,
                                        edition.normalizedName,
                                    );
                                    return prior ? prior.dateAdded : dateAdded;
                                })(),
                            }),
                        );
                    }
                }
                for (const item of legacy) {
                    const edition = existing.find(
                        (value) => value.normalizedName === item.normalizedName,
                    );
                    const formats = edition && selected.get(edition.id);
                    if (
                        edition &&
                        formats !== undefined &&
                        wishes.some((wish) => wish.edition?.id === edition.id)
                    ) {
                        em.persist(
                            em.getRepository(WishlistSelectionEntity).create({
                                id: randomUUID(),
                                album,
                                edition,
                                release: null,
                                formats,
                                dateAdded: item.dateAdded,
                            }),
                        );
                    }
                }
                if (standardLegacy) em.remove(standardLegacy);
                for (const item of namedLegacy) {
                    item.wishlistFormats = null;
                    item.wishlistDateAdded = null;
                }
            }
            await em.flush();
        }),
    );
    return listEditionSelections(albumId);
}
