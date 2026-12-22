/**
 * TEMPORARY (ticket 11/03): the Album page shows one of three candidate
 * designs for correcting Editions, picked with `?correctionView=a|b|c`,
 * until the user chooses one. Remove the others and this switch then.
 */
export type CorrectionView = 'a' | 'b' | 'c';

/** TEMPORARY: reads `?correctionView=`; candidate A by default. */
export function parseCorrectionView(value: unknown): CorrectionView {
    return value === 'b' || value === 'c' ? value : 'a';
}
