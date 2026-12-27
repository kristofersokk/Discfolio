import { listEditionSelections } from '@/library/selections';

/** The Album's shown Editions, as a collection dialog opened now would send them with its draft. */
export async function draftEditions(albumId: string) {
    const { editions } = await listEditionSelections(albumId);
    return editions.map(({ id, kind }) => ({ id, kind }));
}
