import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '../db/config.ts';
import {
    CatalogReleaseEntity,
    CopyEntity,
    WishlistSelectionEntity,
} from '../db/entities.ts';
import type { MetadataValues } from './metadata.ts';

export type CrossSourceReleaseCandidate = {
    id: string;
    albumId: string;
    labels: string[];
    catalogNumbers: string[];
    countries: string[];
    dates: string[];
    formats: string[];
    barcodes: string[];
};

export type ExplicitReleaseLink = {
    musicBrainzReleaseId: string;
    discogsReleaseId: string;
};

export type ReconciliationMatch = {
    leftId: string;
    rightId: string;
    reason: 'explicit' | 'heuristic';
};

export type ReconciliationResult = {
    matches: ReconciliationMatch[];
    ambiguous: Array<{ leftId: string; rightId: string; reason: string }>;
    conflicts: Array<{ leftId: string; rightId: string; reason: string }>;
};

export function editionAssignmentsConflict(
    left: { editionId: string | null | undefined; standard: boolean },
    right: { editionId: string | null | undefined; standard: boolean },
): boolean {
    return (
        (left.standard && right.editionId !== null) ||
        (right.standard && left.editionId !== null) ||
        (left.editionId !== null &&
            right.editionId !== null &&
            left.editionId !== right.editionId)
    );
}

export function associationStillConfirmed(
    result: ReconciliationResult,
    leftId: string,
    rightId: string,
): boolean {
    return result.matches.some(
        (match) =>
            match.leftId === leftId &&
            match.rightId === rightId &&
            result.ambiguous.every(
                (item) => item.leftId !== leftId || item.rightId !== rightId,
            ),
    );
}

function normalizeText(value: string): string {
    return value
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[^a-z0-9]+/gu, '')
        .trim();
}

function overlaps(a: readonly string[], b: readonly string[]): boolean {
    if (a.length === 0 || b.length === 0) return false;
    const right = new Set(b.map(normalizeText).filter(Boolean));
    return a.some((value) => right.has(normalizeText(value)));
}

function compatibleDate(a: string, b: string): boolean {
    const normalizedA = normalizeText(a);
    const normalizedB = normalizeText(b);
    if (!normalizedA || !normalizedB) return true;
    if (
        /^\d{4}(?:\d{2}(?:\d{2})?)?$/u.test(normalizedA) &&
        /^\d{4}(?:\d{2}(?:\d{2})?)?$/u.test(normalizedB)
    ) {
        const shortest = Math.min(normalizedA.length, normalizedB.length);
        return (
            normalizedA.slice(0, shortest) === normalizedB.slice(0, shortest)
        );
    }
    return normalizedA === normalizedB;
}

function optionalEvidenceCompatible(
    left: CrossSourceReleaseCandidate,
    right: CrossSourceReleaseCandidate,
): { compatible: boolean; corroborated: boolean } {
    let corroborated = false;
    for (const field of [
        'formats',
        'countries',
        'dates',
        'barcodes',
    ] as const) {
        const a = left[field];
        const b = right[field];
        if (a.length === 0 || b.length === 0) continue;
        if (field === 'dates') {
            if (
                !a.some((aValue) =>
                    b.some((bValue) => compatibleDate(aValue, bValue)),
                )
            )
                return { compatible: false, corroborated };
        } else if (!overlaps(a, b)) {
            return { compatible: false, corroborated };
        }
        corroborated = true;
    }
    return { compatible: true, corroborated };
}

export function reconcileCrossSourceReleaseCandidates(input: {
    albumId: string;
    left: readonly CrossSourceReleaseCandidate[];
    right: readonly CrossSourceReleaseCandidate[];
    explicitLinks?: readonly ExplicitReleaseLink[];
}): ReconciliationResult {
    const result: ReconciliationResult = {
        matches: [],
        ambiguous: [],
        conflicts: [],
    };
    const left = input.left.filter(
        (candidate) => candidate.albumId === input.albumId,
    );
    const right = input.right.filter(
        (candidate) => candidate.albumId === input.albumId,
    );
    const explicitLinks = input.explicitLinks ?? [];
    const matchedLeft = new Set<string>();
    const matchedRight = new Set<string>();
    const ambiguousLeft = new Set<string>();
    const ambiguousRight = new Set<string>();

    for (const link of explicitLinks) {
        const leftLinkCount = explicitLinks.filter(
            (candidate) =>
                candidate.musicBrainzReleaseId === link.musicBrainzReleaseId,
        ).length;
        const rightLinkCount = explicitLinks.filter(
            (candidate) => candidate.discogsReleaseId === link.discogsReleaseId,
        ).length;
        if (leftLinkCount !== 1 || rightLinkCount !== 1) {
            ambiguousLeft.add(link.musicBrainzReleaseId);
            ambiguousRight.add(link.discogsReleaseId);
            if (
                !result.ambiguous.some(
                    (item) =>
                        item.leftId === link.musicBrainzReleaseId &&
                        item.rightId === link.discogsReleaseId,
                )
            ) {
                result.ambiguous.push({
                    leftId: link.musicBrainzReleaseId,
                    rightId: link.discogsReleaseId,
                    reason: 'Multiple conflicting explicit catalog links',
                });
            }
            continue;
        }
        const leftMatches = left.filter(
            (candidate) => candidate.id === link.musicBrainzReleaseId,
        );
        const rightMatches = right.filter(
            (candidate) => candidate.id === link.discogsReleaseId,
        );
        if (leftMatches.length !== 1 || rightMatches.length !== 1) continue;
        const leftCandidate = leftMatches[0]!;
        const rightCandidate = rightMatches[0]!;
        if (
            matchedLeft.has(leftCandidate.id) ||
            matchedRight.has(rightCandidate.id)
        )
            continue;
        result.matches.push({
            leftId: leftCandidate.id,
            rightId: rightCandidate.id,
            reason: 'explicit',
        });
        matchedLeft.add(leftCandidate.id);
        matchedRight.add(rightCandidate.id);
    }

    const heuristicPairs: Array<{
        left: CrossSourceReleaseCandidate;
        right: CrossSourceReleaseCandidate;
    }> = [];
    for (const leftCandidate of left) {
        if (
            matchedLeft.has(leftCandidate.id) ||
            ambiguousLeft.has(leftCandidate.id)
        )
            continue;
        for (const rightCandidate of right) {
            if (
                matchedRight.has(rightCandidate.id) ||
                ambiguousRight.has(rightCandidate.id)
            )
                continue;
            if (
                !overlaps(leftCandidate.labels, rightCandidate.labels) ||
                !overlaps(
                    leftCandidate.catalogNumbers,
                    rightCandidate.catalogNumbers,
                )
            )
                continue;
            const evidence = optionalEvidenceCompatible(
                leftCandidate,
                rightCandidate,
            );
            if (!evidence.compatible) continue;
            if (evidence.corroborated)
                heuristicPairs.push({
                    left: leftCandidate,
                    right: rightCandidate,
                });
        }
    }

    for (const pair of heuristicPairs) {
        const leftEligible = heuristicPairs.filter(
            (candidate) => candidate.left.id === pair.left.id,
        ).length;
        const rightEligible = heuristicPairs.filter(
            (candidate) => candidate.right.id === pair.right.id,
        ).length;
        if (leftEligible !== 1 || rightEligible !== 1) {
            result.ambiguous.push({
                leftId: pair.left.id,
                rightId: pair.right.id,
                reason: 'Multiple eligible cross-source candidates',
            });
            continue;
        }
        result.matches.push({
            leftId: pair.left.id,
            rightId: pair.right.id,
            reason: 'heuristic',
        });
        matchedLeft.add(pair.left.id);
        matchedRight.add(pair.right.id);
    }

    return result;
}

function metadataStrings(
    values: MetadataValues,
    ...fields: string[]
): string[] {
    const result: string[] = [];
    for (const field of fields) {
        for (const sourceValues of Object.values(values[field] ?? {})) {
            if (typeof sourceValues === 'string') result.push(sourceValues);
            if (Array.isArray(sourceValues))
                result.push(
                    ...sourceValues.filter(
                        (value): value is string => typeof value === 'string',
                    ),
                );
        }
    }
    return [...new Set(result)];
}

function candidateEvidence(
    release: {
        id: string;
        album: { id: string };
        date: string | null | undefined;
        country: string | null | undefined;
        formats: string[];
        metadataValues: MetadataValues;
    },
    sourceId: string,
): CrossSourceReleaseCandidate {
    return {
        id: sourceId,
        albumId: release.album.id,
        labels: metadataStrings(
            release.metadataValues,
            'label',
            'labels',
            'labelName',
        ),
        catalogNumbers: metadataStrings(
            release.metadataValues,
            'catalogNumber',
            'catalogNumbers',
        ),
        countries: metadataStrings(release.metadataValues, 'country').concat(
            release.country ? [release.country] : [],
        ),
        dates: metadataStrings(release.metadataValues, 'date').concat(
            release.date ? [release.date] : [],
        ),
        formats: [
            ...release.formats,
            ...metadataStrings(release.metadataValues, 'formats'),
        ],
        barcodes: metadataStrings(
            release.metadataValues,
            'barcode',
            'barcodes',
        ),
    };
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

export async function reconcileSavedCrossSourceReleases(
    albumId: string,
    explicitLinks: readonly ExplicitReleaseLink[] = [],
): Promise<ReconciliationResult> {
    return withDatabase((orm) =>
        orm.em.fork().transactional(async (em) => {
            const releases = await em
                .getRepository(CatalogReleaseEntity)
                .find({ album: albumId }, { populate: ['album'] });
            const left = releases
                .filter((release) => release.sourceIds.musicbrainz)
                .map((release) =>
                    candidateEvidence(release, release.sourceIds.musicbrainz!),
                );
            const right = releases
                .filter((release) => release.sourceIds.discogs)
                .map((release) =>
                    candidateEvidence(release, release.sourceIds.discogs!),
                );
            const result = reconcileCrossSourceReleaseCandidates({
                albumId,
                left,
                right,
                explicitLinks,
            });

            for (const release of releases) {
                const reconciliation = release.metadataValues.reconciliation;
                const sourceEvidence =
                    reconciliation &&
                    typeof reconciliation === 'object' &&
                    !Array.isArray(reconciliation)
                        ? reconciliation['locally-inferred']
                        : undefined;
                if (
                    sourceEvidence &&
                    typeof sourceEvidence === 'object' &&
                    !Array.isArray(sourceEvidence) &&
                    sourceEvidence.state === 'confirmed' &&
                    !result.matches.some(
                        (match) =>
                            match.leftId === sourceEvidence.leftId &&
                            match.rightId === sourceEvidence.rightId,
                    )
                ) {
                    release.metadataValues = {
                        ...release.metadataValues,
                        reconciliation: {
                            'locally-inferred': {
                                ...sourceEvidence,
                                state: 'flagged',
                                reason: 'Accepted evidence became conflicting or ambiguous',
                            },
                        },
                    };
                }
            }

            for (const match of result.matches) {
                const leftRelease = releases.find(
                    (release) => release.sourceIds.musicbrainz === match.leftId,
                );
                const rightRelease = releases.find(
                    (release) => release.sourceIds.discogs === match.rightId,
                );
                if (!leftRelease || !rightRelease) continue;
                if (leftRelease.id === rightRelease.id) continue;

                const editionConflict = editionAssignmentsConflict(
                    leftRelease,
                    rightRelease,
                );
                if (editionConflict) {
                    const reason =
                        'Incompatible Edition assignments require resolution';
                    for (const release of [leftRelease, rightRelease]) {
                        release.metadataValues = {
                            ...release.metadataValues,
                            reconciliation: {
                                'locally-inferred': {
                                    state: 'conflict',
                                    reason,
                                    leftId: match.leftId,
                                    rightId: match.rightId,
                                },
                            },
                        };
                    }
                    result.conflicts.push({
                        leftId: match.leftId,
                        rightId: match.rightId,
                        reason,
                    });
                    continue;
                }

                leftRelease.sourceIds = {
                    ...leftRelease.sourceIds,
                    ...rightRelease.sourceIds,
                };
                for (const [field, sourceValues] of Object.entries(
                    rightRelease.metadataValues,
                )) {
                    leftRelease.metadataValues = {
                        ...leftRelease.metadataValues,
                        [field]: {
                            ...leftRelease.metadataValues[field],
                            ...sourceValues,
                        },
                    };
                }
                leftRelease.metadataValues = {
                    ...leftRelease.metadataValues,
                    reconciliation: {
                        'locally-inferred': {
                            state: 'confirmed',
                            reason: match.reason,
                            leftId: match.leftId,
                            rightId: match.rightId,
                        },
                    },
                };
                if (leftRelease.editionId === null) {
                    leftRelease.editionId = rightRelease.editionId;
                    leftRelease.standard =
                        leftRelease.standard || rightRelease.standard;
                }

                const copies = await em
                    .getRepository(CopyEntity)
                    .find({ album: albumId, release: rightRelease.id });
                for (const copy of copies) copy.release = leftRelease;
                const wishes = await em
                    .getRepository(WishlistSelectionEntity)
                    .find({ album: albumId, release: rightRelease.id });
                for (const wish of wishes) wish.release = leftRelease;
                await em.flush();
                em.remove(rightRelease);
            }

            await em.flush();
            return result;
        }),
    );
}
