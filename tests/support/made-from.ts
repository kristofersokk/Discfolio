import { listEditionSelections } from '@/library/selections';

/** What a Library dialog opened now would say that its draft was made from. */
export async function madeFrom(albumId: string) {
    const { editions, entries } = await listEditionSelections(albumId);
    return {
        editions: editions.map(({ id, kind }) => ({ id, kind })),
        entryIds: entries.map(({ id }) => id),
    };
}

/** The Copies of the Album or Edition, as a collector who was asked about all of them confirms. */
export async function copyIds(albumId: string, editionId?: string) {
    const { editions } = await listEditionSelections(albumId);
    return editions
        .filter(({ id }) => !editionId || id === editionId)
        .flatMap(({ copies }) => copies.map(({ id }) => id));
}
