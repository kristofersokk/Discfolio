export const metadataSources = [
    'musicbrainz',
    'discogs',
    'user',
    'locally-inferred',
    'unknown',
] as const;

export type MetadataSource = (typeof metadataSources)[number];
export type MetadataArtistCredit = {
    id: string | null;
    name: string;
    joinPhrase: string;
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
export type SourceIdentifiers = Partial<Record<MetadataSource, string>>;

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
] as const;

const sourcePriority: MetadataSource[] = [
    'user',
    'unknown',
    'musicbrainz',
    'discogs',
    'locally-inferred',
];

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
): Record<string, MetadataSource> {
    const provenance: Record<string, MetadataSource> = {};
    for (const field of fields) {
        const entry = getDisplayedMetadataEntry(values, field);
        if (entry) provenance[field] = entry.source;
    }
    return provenance;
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
    source: MetadataSource,
    sourceId: string,
    values: MetadataValues,
): { metadataValues: MetadataValues; sourceIds: SourceIdentifiers } {
    return {
        metadataValues: values,
        sourceIds: { [source]: sourceId },
    };
}

export function mergeSourceIdentifier(
    current: SourceIdentifiers,
    source: MetadataSource,
    id: string,
): SourceIdentifiers {
    return { ...current, [source]: id };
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

export function sourceLabel(source: MetadataSource | undefined): string {
    switch (source) {
        case 'musicbrainz':
            return 'MusicBrainz';
        case 'discogs':
            return 'Discogs';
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
