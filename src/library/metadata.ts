export const catalogSources = ['musicbrainz'] as const;
export const metadataSources = [
    ...catalogSources,
    'user',
    'locally-inferred',
    'unknown',
] as const;

export type CatalogSource = (typeof catalogSources)[number];
export type MetadataSource = (typeof metadataSources)[number];
export type MetadataArtistCredit = {
    id: string | null;
    name: string;
    joinPhrase: string;
};
export type MetadataOwnedFormat = 'vinyl' | 'cd' | 'digital' | 'cassette';
export type MetadataReleaseDisc = {
    position: number | null;
    format: string | null;
    title: string | null;
    trackCount: number | null;
};
export type MetadataValue =
    | string
    | number
    | boolean
    | null
    | MetadataValue[]
    | { [key: string]: MetadataValue };
export type MetadataValues = Partial<
    Record<string, Partial<Record<MetadataSource, MetadataValue>>>
>;
export type MetadataProvenance = Record<string, MetadataSource>;
/** Catalog IDs keyed by catalog; MusicBrainz is the only catalog. */
export type SourceIdentifiers = Partial<Record<CatalogSource, string>>;

export const albumMetadataFields = [
    'title',
    'artist',
    'year',
    'credits',
] as const;
export const releaseMetadataFields = [
    'title',
    'status',
    'date',
    'country',
    'formats',
    'formatDescriptions',
    'notes',
    'discs',
    'trackCount',
] as const;

const sourcePriority: MetadataSource[] = [
    'user',
    'unknown',
    'musicbrainz',
    'locally-inferred',
];

export function metadataValuesEqual(
    a: MetadataValue,
    b: MetadataValue,
): boolean {
    if (a === b) return true;
    if (Array.isArray(a) || Array.isArray(b))
        return (
            Array.isArray(a) &&
            Array.isArray(b) &&
            a.length === b.length &&
            a.every((value, index) => {
                const other = b[index];
                return other !== undefined && metadataValuesEqual(value, other);
            })
        );
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object')
        return false;
    const keys = Object.keys(a);
    return (
        keys.length === Object.keys(b).length &&
        keys.every((key) => {
            const first = a[key];
            const second = b[key];
            return (
                first !== undefined &&
                second !== undefined &&
                metadataValuesEqual(first, second)
            );
        })
    );
}

export function mergeMetadataValues(
    current: MetadataValues,
    fields: Readonly<Record<string, MetadataValue | undefined>>,
    source: MetadataSource,
): MetadataValues {
    const updated: MetadataValues = { ...current };
    for (const [field, value] of Object.entries(fields)) {
        if (value === undefined || value === null) continue;
        updated[field] = { ...current[field], [source]: value };
    }
    return updated;
}

export function metadataValuesWithFallback(
    values: MetadataValues | undefined,
    provenance: MetadataProvenance | undefined,
    fields: Readonly<Record<string, MetadataValue | undefined>>,
): MetadataValues {
    let result = values ?? {};
    for (const [field, value] of Object.entries(fields)) {
        if (
            value === undefined ||
            value === null ||
            (Array.isArray(value) && value.length === 0) ||
            getDisplayedMetadataEntry(result, field)
        )
            continue;
        result = mergeMetadataValues(
            result,
            { [field]: value },
            provenance?.[field] ?? 'unknown',
        );
    }
    return result;
}

export function getDisplayedMetadataEntry(
    values: MetadataValues,
    field: string,
): { source: MetadataSource; value: MetadataValue } | null {
    const fieldValues = values[field];
    if (!fieldValues) return null;
    for (const source of sourcePriority) {
        const value = fieldValues[source];
        if (value !== undefined && value !== null) return { source, value };
    }
    return null;
}

export function metadataProvenance(
    values: MetadataValues,
    fields: readonly string[],
    displayed?: Readonly<Record<string, MetadataValue | undefined>>,
): Record<string, MetadataSource> {
    const provenance: Record<string, MetadataSource> = {};
    for (const field of fields) {
        if (displayed) {
            const value = displayed[field];
            if (value === undefined || value === null) continue;
            const source = sourcePriority.find((candidate) => {
                const candidateValue = values[field]?.[candidate];
                return (
                    candidateValue != null &&
                    metadataValuesEqual(candidateValue, value)
                );
            });
            provenance[field] = source ?? 'unknown';
            continue;
        }
        const entry = getDisplayedMetadataEntry(values, field);
        if (entry) provenance[field] = entry.source;
    }
    return provenance;
}

export function albumDisplayedProvenance(album: {
    metadataValues: MetadataValues;
    title: string;
    artist: string;
    year: string | null | undefined;
    credits: MetadataArtistCredit[] | undefined;
}): MetadataProvenance {
    return metadataProvenance(album.metadataValues, albumMetadataFields, {
        title: album.title,
        artist: album.artist,
        year: album.year,
        credits: album.credits,
    });
}

export function releaseDisplayedProvenance(release: {
    metadataValues: MetadataValues;
    title: string;
    status: string | null | undefined;
    date: string | null | undefined;
    country: string | null | undefined;
    formats: MetadataOwnedFormat[] | undefined;
    discs?: MetadataReleaseDisc[] | null | undefined;
    trackCount?: number | null | undefined;
}): MetadataProvenance {
    const displayed = {
        title: release.title,
        status: release.status,
        date: release.date,
        country: release.country,
        formats: release.formats,
        formatDescriptions: getDisplayedMetadataEntry(
            release.metadataValues,
            'formatDescriptions',
        )?.value,
        notes: getDisplayedMetadataEntry(release.metadataValues, 'notes')
            ?.value,
        discs: release.discs,
        trackCount: release.trackCount,
    };
    return metadataProvenance(
        release.metadataValues,
        releaseMetadataFields,
        displayed,
    );
}

export function metadataValuesForAlbum(
    album: {
        title: string;
        artist: string;
        year: string | null;
        credits?: MetadataArtistCredit[] | undefined;
    },
    source: MetadataSource,
): MetadataValues {
    return mergeMetadataValues(
        {},
        {
            title: album.title,
            artist: album.artist,
            year: album.year ?? undefined,
            credits: album.credits,
        },
        source,
    );
}

export function sourceMetadataRecord(
    source: CatalogSource,
    sourceId: string,
    values: MetadataValues,
): { metadataValues: MetadataValues; sourceIds: SourceIdentifiers } {
    return {
        metadataValues: values,
        sourceIds: { [source]: sourceId },
    };
}

function mergeSourceIdentifier(
    current: SourceIdentifiers,
    source: CatalogSource,
    id: string,
): SourceIdentifiers {
    return { ...current, [source]: id };
}

export function updateMetadataRecord(
    record: { metadataValues: MetadataValues; sourceIds: SourceIdentifiers },
    source: CatalogSource,
    sourceId: string,
    fields: Readonly<Record<string, MetadataValue | undefined>>,
): void {
    record.metadataValues = mergeMetadataValues(
        record.metadataValues,
        fields,
        source,
    );
    record.sourceIds = mergeSourceIdentifier(
        record.sourceIds,
        source,
        sourceId,
    );
}

export function updateAlbumMetadataRecord(
    record: {
        title: string | undefined;
        artist: string | undefined;
        year: string | null | undefined;
        credits: MetadataArtistCredit[] | undefined;
        metadataValues: MetadataValues;
        sourceIds: SourceIdentifiers;
    },
    source: CatalogSource,
    sourceId: string,
    fields: Readonly<{
        title?: string | undefined;
        artist?: string | undefined;
        year?: string | undefined;
        credits?: MetadataArtistCredit[] | undefined;
    }>,
): void {
    updateMetadataRecord(record, source, sourceId, fields);
    const title = getDisplayedMetadataEntry(record.metadataValues, 'title');
    const artist = getDisplayedMetadataEntry(record.metadataValues, 'artist');
    const year = getDisplayedMetadataEntry(record.metadataValues, 'year');
    const credits = getDisplayedMetadataEntry(record.metadataValues, 'credits');
    if (typeof title?.value === 'string') record.title = title.value;
    if (typeof artist?.value === 'string') record.artist = artist.value;
    if (typeof year?.value === 'string') record.year = year.value;
    if (
        credits &&
        Array.isArray(credits.value) &&
        credits.value.every(isMetadataArtistCredit)
    )
        record.credits = credits.value;
}

export function updateReleaseMetadataRecord(
    record: {
        title: string;
        status: string | null | undefined;
        date: string | null | undefined;
        country: string | null | undefined;
        formats: MetadataOwnedFormat[] | undefined;
        discs?: MetadataReleaseDisc[] | null | undefined;
        trackCount?: number | null | undefined;
        metadataValues: MetadataValues;
        sourceIds: SourceIdentifiers;
    },
    source: CatalogSource,
    sourceId: string,
    fields: Readonly<{
        title?: string | undefined;
        status?: string | undefined;
        date?: string | undefined;
        country?: string | undefined;
        formats?: MetadataOwnedFormat[] | undefined;
        formatDescriptions?: string[] | undefined;
        notes?: string | undefined;
        discs?: MetadataReleaseDisc[] | undefined;
        trackCount?: number | undefined;
    }>,
): void {
    updateMetadataRecord(record, source, sourceId, fields);
    for (const field of ['title', 'status', 'date', 'country'] as const) {
        const entry = getDisplayedMetadataEntry(record.metadataValues, field);
        if (typeof entry?.value === 'string') record[field] = entry.value;
    }
    const formats = getDisplayedMetadataEntry(record.metadataValues, 'formats');
    if (
        formats &&
        Array.isArray(formats.value) &&
        formats.value.every(isMetadataOwnedFormat)
    )
        record.formats = formats.value;
    const discs = getDisplayedMetadataEntry(record.metadataValues, 'discs');
    if (
        discs &&
        Array.isArray(discs.value) &&
        discs.value.every(isMetadataReleaseDisc)
    )
        record.discs = discs.value;
    const trackCount = getDisplayedMetadataEntry(
        record.metadataValues,
        'trackCount',
    );
    if (
        typeof trackCount?.value === 'number' &&
        Number.isSafeInteger(trackCount.value) &&
        trackCount.value > 0
    )
        record.trackCount = trackCount.value;
}

function isCount(value: MetadataValue | undefined): boolean {
    return (
        value === null ||
        (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0)
    );
}

function isMetadataReleaseDisc(
    value: MetadataValue,
): value is MetadataReleaseDisc {
    return (
        typeof value === 'object' &&
        value !== null &&
        !Array.isArray(value) &&
        isCount(value.position) &&
        (value.format === null || typeof value.format === 'string') &&
        (value.title === null || typeof value.title === 'string') &&
        isCount(value.trackCount)
    );
}

export function newSavedAlbumData(album: {
    id: string;
    title: string;
    artist: string;
    year: string | null;
    credits?: MetadataArtistCredit[] | undefined;
}) {
    return {
        id: album.id,
        title: album.title,
        artist: album.artist,
        year: album.year,
        credits: album.credits ?? [],
        catalogFormats: [],
        ...sourceMetadataRecord(
            'musicbrainz',
            album.id,
            metadataValuesForAlbum(album, 'musicbrainz'),
        ),
    };
}

function isMetadataArtistCredit(
    value: MetadataValue,
): value is MetadataArtistCredit {
    return (
        typeof value === 'object' &&
        value !== null &&
        !Array.isArray(value) &&
        (value.id === null || typeof value.id === 'string') &&
        typeof value.name === 'string' &&
        typeof value.joinPhrase === 'string'
    );
}

function isMetadataOwnedFormat(
    value: MetadataValue,
): value is MetadataOwnedFormat {
    return (
        value === 'vinyl' ||
        value === 'cd' ||
        value === 'digital' ||
        value === 'cassette'
    );
}

export function sourceLabel(source: MetadataSource | undefined): string {
    switch (source) {
        case 'musicbrainz':
            return 'MusicBrainz';
        case 'user':
            return 'You';
        case 'locally-inferred':
            return 'Local inference';
        case 'unknown':
            return 'Unknown';
        default:
            return 'Unknown';
    }
}
