import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '@/db/config';
import {
    CatalogReleaseEntity,
    CopyEntity,
    WishlistSelectionEntity,
} from '@/db/entities';
import {
    metadataValuesEqual,
    metadataSources,
    type MetadataValue,
    type MetadataValues,
    type SourceIdentifiers,
} from '@/library/metadata';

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
    const leftHasEdition =
        left.editionId !== null && left.editionId !== undefined;
    const rightHasEdition =
        right.editionId !== null && right.editionId !== undefined;
    return (
        (left.standard && rightHasEdition) ||
        (right.standard && leftHasEdition) ||
        (leftHasEdition &&
            rightHasEdition &&
            left.editionId !== right.editionId)
    );
}

function mergeMetadataValue(
    current: MetadataValue | undefined,
    incoming: MetadataValue | undefined,
): MetadataValue | undefined {
    if (current === undefined || current === null)
        return incoming === undefined ? current : incoming;
    if (incoming === undefined || incoming === null) return current;

    if (Array.isArray(current) && Array.isArray(incoming)) {
        return [
            ...current,
            ...incoming.filter(
                (value) =>
                    !current.some((currentValue) =>
                        metadataValuesEqual(currentValue, value),
                    ),
            ),
        ];
    }

    if (
        typeof current === 'object' &&
        !Array.isArray(current) &&
        typeof incoming === 'object' &&
        !Array.isArray(incoming)
    ) {
        const merged: { [key: string]: MetadataValue } = { ...current };
        for (const [key, value] of Object.entries(incoming)) {
            const mergedValue = mergeMetadataValue(current[key], value);
            if (mergedValue !== undefined) merged[key] = mergedValue;
        }
        return merged;
    }

    return current;
}

function mergeMetadataValues(
    current: MetadataValues,
    incoming: MetadataValues,
): MetadataValues {
    const merged = { ...current };
    for (const [field, values] of Object.entries(incoming)) {
        const currentValues = merged[field] ?? {};
        const mergedValues = { ...currentValues };
        for (const source of metadataSources) {
            const value = values?.[source];
            const mergedValue = mergeMetadataValue(
                currentValues[source],
                value,
            );
            if (mergedValue !== undefined) mergedValues[source] = mergedValue;
        }
        merged[field] = mergedValues;
    }
    return merged;
}

function withReconciliationEvidence(
    metadataValues: MetadataValues,
    evidence: Record<string, MetadataValue>,
): MetadataValues {
    const existing = metadataValues.reconciliation;
    const existingSources =
        existing && typeof existing === 'object' && !Array.isArray(existing)
            ? existing
            : {};
    const existingLocal = existingSources['locally-inferred'];
    const localEvidence =
        existingLocal &&
        typeof existingLocal === 'object' &&
        !Array.isArray(existingLocal)
            ? existingLocal
            : {};

    return {
        ...metadataValues,
        reconciliation: {
            ...existingSources,
            'locally-inferred': { ...localEvidence, ...evidence },
        },
    };
}

function mergeDistinctValues<T extends MetadataValue>(
    current: readonly T[],
    incoming: readonly T[],
): T[] {
    const merged = [...current];
    for (const value of incoming) {
        if (
            !merged.some((currentValue) =>
                metadataValuesEqual(currentValue, value),
            )
        )
            merged.push(value);
    }
    return merged;
}

function sourceIdentitiesConflict(
    left: SourceIdentifiers,
    right: SourceIdentifiers,
): boolean {
    return metadataSources.some(
        (source) =>
            left[source] !== undefined &&
            right[source] !== undefined &&
            right[source] !== left[source],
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
        const leftCandidate = leftMatches[0];
        const rightCandidate = rightMatches[0];
        if (leftMatches.length !== 1 || rightMatches.length !== 1) {
            if (leftMatches.length === 1 && leftCandidate)
                matchedLeft.add(leftCandidate.id);
            if (rightMatches.length === 1 && rightCandidate)
                matchedRight.add(rightCandidate.id);
            continue;
        }
        if (!leftCandidate || !rightCandidate) continue;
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
            const left = releases.flatMap((release) => {
                const sourceId = release.sourceIds.musicbrainz;
                return sourceId ? [candidateEvidence(release, sourceId)] : [];
            });
            const right = releases.flatMap((release) => {
                const sourceId = release.sourceIds.discogs;
                return sourceId ? [candidateEvidence(release, sourceId)] : [];
            });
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
                    release.metadataValues = withReconciliationEvidence(
                        release.metadataValues,
                        {
                            ...sourceEvidence,
                            state: 'flagged',
                            reason: 'Accepted evidence became conflicting or ambiguous',
                        },
                    );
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
                        release.metadataValues = withReconciliationEvidence(
                            release.metadataValues,
                            {
                                state: 'conflict',
                                reason,
                                leftId: match.leftId,
                                rightId: match.rightId,
                            },
                        );
                    }
                    result.conflicts.push({
                        leftId: match.leftId,
                        rightId: match.rightId,
                        reason,
                    });
                    continue;
                }

                if (
                    sourceIdentitiesConflict(
                        leftRelease.sourceIds,
                        rightRelease.sourceIds,
                    )
                ) {
                    const reason =
                        'Conflicting source identities require resolution';
                    for (const release of [leftRelease, rightRelease]) {
                        release.metadataValues = withReconciliationEvidence(
                            release.metadataValues,
                            {
                                state: 'conflict',
                                reason,
                                leftId: match.leftId,
                                rightId: match.rightId,
                            },
                        );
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
                leftRelease.metadataValues = withReconciliationEvidence(
                    mergeMetadataValues(
                        leftRelease.metadataValues,
                        rightRelease.metadataValues,
                    ),
                    {
                        state: 'confirmed',
                        reason: match.reason,
                        leftId: match.leftId,
                        rightId: match.rightId,
                    },
                );
                leftRelease.title ||= rightRelease.title;
                leftRelease.status ??= rightRelease.status;
                leftRelease.date ??= rightRelease.date;
                leftRelease.country ??= rightRelease.country;
                leftRelease.formats = mergeDistinctValues(
                    leftRelease.formats,
                    rightRelease.formats,
                );
                leftRelease.vinylSizes = mergeDistinctValues(
                    leftRelease.vinylSizes,
                    rightRelease.vinylSizes,
                );
                leftRelease.vinylCount ??= rightRelease.vinylCount;
                leftRelease.lpCount ??= rightRelease.lpCount;
                leftRelease.mediaKnown ||= rightRelease.mediaKnown;
                leftRelease.classifications = mergeDistinctValues(
                    leftRelease.classifications,
                    rightRelease.classifications,
                );
                leftRelease.uncertain ||= rightRelease.uncertain;
                if (
                    leftRelease.editionId === null ||
                    leftRelease.editionId === undefined
                ) {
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
