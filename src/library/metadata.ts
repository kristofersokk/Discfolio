import { z } from 'zod';
import {
    releaseDiscSchema,
    releaseEventSchema,
    releaseLabelSchema,
    releaseQualitySchema,
    type ReleaseDisc,
    type ReleaseEvent,
    type ReleaseLabel,
    type ReleaseQuality,
} from './release-details.ts';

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
/** What tells a Release apart from others of its Album; null is unknown. */
export type ReleaseIdentification = {
    packaging: string | null;
    disambiguation: string | null;
    barcode: string | null;
    labels: ReleaseLabel[] | null;
    releaseEvents: ReleaseEvent[] | null;
    quality: ReleaseQuality | null;
};
/**
 * A Release's Discs, total track count and identification details, which
 * travel together as catalog values; null is unknown.
 */
export type ReleaseDetails = {
    /** Null when MusicBrainz lists no media for the Release. */
    discs: ReleaseDisc[] | null;
    /** Null unless every Disc lists its tracks. */
    trackCount: number | null;
} & ReleaseIdentification;
export const releaseIdentificationFields = [
    'packaging',
    'disambiguation',
    'barcode',
    'labels',
    'releaseEvents',
    'quality',
] as const satisfies readonly (keyof ReleaseIdentification)[];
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
    ...releaseIdentificationFields,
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

export function releaseDisplayedProvenance(
    release: {
        metadataValues: MetadataValues;
        title: string;
        status: string | null | undefined;
        date: string | null | undefined;
        country: string | null | undefined;
        formats: MetadataOwnedFormat[] | undefined;
    } & Partial<Nullish<ReleaseDetails>>,
): MetadataProvenance {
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
        ...releaseDetailValues(release),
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
    const displayed = <T>(field: string, schema: z.ZodType<T>) =>
        displayedValidValue(record.metadataValues, field, schema);
    record.title = displayed('title', z.string()) ?? record.title;
    record.artist = displayed('artist', z.string()) ?? record.artist;
    record.year = displayed('year', z.string()) ?? record.year;
    record.credits =
        displayed('credits', z.array(metadataArtistCreditSchema)) ??
        record.credits;
}

export function updateReleaseMetadataRecord(
    record: {
        title: string;
        status: string | null | undefined;
        date: string | null | undefined;
        country: string | null | undefined;
        formats: MetadataOwnedFormat[] | undefined;
        metadataValues: MetadataValues;
        sourceIds: SourceIdentifiers;
    } & Partial<Nullish<ReleaseDetails>>,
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
    }> &
        Readonly<Partial<KnownReleaseDetailValues>>,
): void {
    updateMetadataRecord(record, source, sourceId, fields);
    const displayed = <T>(field: string, schema: z.ZodType<T>) =>
        displayedValidValue(record.metadataValues, field, schema);
    record.title = displayed('title', z.string()) ?? record.title;
    for (const field of ['status', 'date', 'country'] as const)
        record[field] = displayed(field, z.string()) ?? record[field];
    record.formats =
        displayed('formats', z.array(metadataOwnedFormatSchema)) ??
        record.formats;
    record.discs =
        displayed('discs', z.array(releaseDiscSchema)) ?? record.discs;
    record.trackCount =
        displayed('trackCount', z.number().int().positive()) ??
        record.trackCount;
    for (const field of ['packaging', 'disambiguation', 'barcode'] as const)
        record[field] = displayed(field, z.string()) ?? record[field];
    record.labels =
        displayed('labels', z.array(releaseLabelSchema)) ?? record.labels;
    record.releaseEvents =
        displayed('releaseEvents', z.array(releaseEventSchema)) ??
        record.releaseEvents;
    record.quality =
        displayed('quality', releaseQualitySchema) ?? record.quality;
}

/**
 * The displayed value of a field when it matches its schema; undefined while
 * no source has one, or the displayed one is invalid, so the stored column
 * keeps its value.
 */
function displayedValidValue<T>(
    values: MetadataValues,
    field: string,
    schema: z.ZodType<T>,
): T | undefined {
    const entry = getDisplayedMetadataEntry(values, field);
    if (!entry) return undefined;
    const parsed = schema.safeParse(entry.value);
    return parsed.success ? parsed.data : undefined;
}

type Nullish<T> = { [key in keyof T]: T[key] | null | undefined };
type KnownReleaseDetailValues = {
    [field in keyof ReleaseDetails]:
        | NonNullable<ReleaseDetails[field]>
        | undefined;
};

/** The known identification values of a Release, to merge as catalog values. */
export function releaseIdentificationValues(
    release: Partial<Nullish<ReleaseIdentification>>,
): Pick<KnownReleaseDetailValues, keyof ReleaseIdentification> {
    return {
        packaging: release.packaging ?? undefined,
        disambiguation: release.disambiguation ?? undefined,
        barcode: release.barcode ?? undefined,
        labels: release.labels ?? undefined,
        releaseEvents: release.releaseEvents ?? undefined,
        quality: release.quality ?? undefined,
    };
}

/**
 * The known Discs, track count and identification values of a Release, to
 * merge as catalog values.
 */
export function releaseDetailValues(
    release: Partial<Nullish<ReleaseDetails>>,
): KnownReleaseDetailValues {
    return {
        discs: release.discs ?? undefined,
        trackCount: release.trackCount ?? undefined,
        ...releaseIdentificationValues(release),
    };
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

const metadataArtistCreditSchema = z.object({
    id: z.string().nullable(),
    name: z.string(),
    joinPhrase: z.string(),
});

const metadataOwnedFormatSchema = z.enum([
    'vinyl',
    'cd',
    'digital',
    'cassette',
]) satisfies z.ZodType<MetadataOwnedFormat>;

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
