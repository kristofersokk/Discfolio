import { albumIdSchema } from './schemas.ts';
import { z } from 'zod';
import {
    zArtistCredit,
    zBrowseReleasesResponse,
    zMbid,
    zRecording,
    zRelease,
    zReleaseGroup,
    zTrack,
} from './musicbrainz-schemas.gen.ts';
import {
    droppedFields,
    lostItems,
    lostParts,
    receivedCount,
} from './musicbrainz-response.ts';
import {
    metadataProvenance,
    releaseMetadataFields,
    mergeMetadataValues,
    releaseDetailValues,
    type MetadataProvenance,
    type MetadataValues,
    type ReleaseDetails,
    type ReleaseIdentification,
    type SourceIdentifiers,
} from '@/library/metadata';
import { isDigitalFormat, type ReleaseDisc } from '@/library/release-details';
import type { OwnedFormat } from '@/library/schemas';
import { CatalogError } from './catalog-error.ts';
import {
    REFRESH_REQUEST_BUDGET,
    type MusicBrainzRequest,
    requestValidated,
    count,
} from './musicbrainz-request.ts';

// MusicBrainz itself ends a page that includes recordings near 500 tracks, so
// a popular Album gets 20 to 50 Releases per page and a smaller limit would only
// add requests for Albums with short tracklists.
const RELEASE_BROWSE_PAGE_SIZE = 100;

export type CatalogRelease = {
    id: string;
    title: string;
    status: string | null;
    date: string | null;
    country: string | null;
    formats: OwnedFormat[];
    vinylSizes: ('7-inch' | '10-inch' | '12-inch')[];
    vinylCount: number | null;
    lpCount: number | null;
    mediaKnown: boolean;
    classifications: { name: 'Album' | 'EP' | 'Single' }[];
    formatDescriptions: string[];
    uncertain: boolean;
    metadataSources?: MetadataProvenance | undefined;
    metadataValues?: MetadataValues | undefined;
    sourceIds?: SourceIdentifiers | undefined;
} & ReleaseDetails;

export type CatalogReleasePage = {
    releases: (CatalogRelease & {
        formatsKnown: boolean;
        /**
         * The sorted set of recording MBIDs on all discs; null when a disc
         * lists no tracks.
         */
        tracklistFingerprint: string[] | null;
        /**
         * The Album (Release Group) the Release belongs to; null while
         * unknown. It can differ from the browsed Album, as when that one was
         * merged into another.
         */
        albumId: string | null;
    })[];
    nextOffset: number | null;
    /**
     * Whether parsing dropped a Release, or a disc, a disc's format, or any
     * part of a label or a release event of one. A page with fewer Releases
     * than its limit is not incomplete, nor is a disc whose format MusicBrainz
     * does not know.
     */
    incomplete: boolean;
};

function releaseFormat(value: unknown): OwnedFormat | null {
    if (typeof value !== 'string') return null;
    const format = value.trim().toLowerCase();
    if (
        format.includes('vinyl') ||
        /\blp\b/iu.test(format) ||
        format === '12"' ||
        format === '7"' ||
        format === '10"' ||
        format === 'single-sided'
    )
        return 'vinyl';
    if (format === 'cd' || format === 'compact disc') return 'cd';
    if (isDigitalFormat(format)) return 'digital';
    if (format.includes('cassette')) return 'cassette';
    return null;
}

type ReleaseClassification = CatalogRelease['classifications'][number];

/** MusicBrainz has types only on the Release Group, not on a Release. */
function releaseClassifications(
    group: Pick<
        z.output<typeof zReleaseGroup>,
        'primary-type' | 'secondary-types'
    >,
): ReleaseClassification[] {
    const types = [group['primary-type'], ...(group['secondary-types'] ?? [])];
    return (['Album', 'EP', 'Single'] as const)
        .filter((name) => types.includes(name))
        .map((name) => ({ name }));
}

function isVinylFormat(format: string): boolean {
    return (
        format.includes('vinyl') ||
        /\blps?\b/iu.test(format) ||
        /\b(?:7|10|12)\s*(?:"|″|”|in(?:ch(?:es)?)?)(?=$|[\s,;/])/iu.test(format)
    );
}

function lpCountInFormat(format: string): number | null {
    const count = /\b(\d+)\s*[x×]?\s*lp\b/iu.exec(format)?.[1];
    if (count !== undefined) {
        const parsed = Number(count);
        return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
    }
    return /\blp\b/iu.test(format) ? 1 : null;
}

function vinylSize(format: string): '7-inch' | '10-inch' | '12-inch' | null {
    const match =
        /\b(7|10|12)\s*(?:"|″|”|in(?:ch(?:es)?)?)(?=$|[\s,;/])/iu.exec(format);
    if (!match) return null;
    const size = Number(match[1]);
    return size === 7
        ? '7-inch'
        : size === 10
          ? '10-inch'
          : size === 12
            ? '12-inch'
            : null;
}

function mediumDetails(
    media: { format?: string | null | undefined }[] | undefined = [],
): {
    formats: OwnedFormat[];
    formatsKnown: boolean;
    mediaKnown: boolean;
    vinylSizes: CatalogRelease['vinylSizes'];
    vinylCount: number | null;
    lpCount: number | null;
    formatDescriptions: string[];
} {
    const formats = new Set<OwnedFormat>();
    const sizes = new Set<CatalogRelease['vinylSizes'][number]>();
    const formatDescriptions: string[] = [];
    let vinylCount = 0;
    let lpCount = 0;
    for (const medium of media) {
        if (typeof medium.format !== 'string') continue;
        const sourceFormat = medium.format.trim();
        if (sourceFormat) formatDescriptions.push(medium.format);
        const normalized = sourceFormat.toLowerCase();
        const format = releaseFormat(sourceFormat);
        if (format) formats.add(format);
        if (!isVinylFormat(normalized)) continue;
        const lpCountForMedium = lpCountInFormat(normalized);
        vinylCount += lpCountForMedium ?? 1;
        const size = vinylSize(normalized);
        if (size) sizes.add(size);
        if (lpCountForMedium !== null) lpCount += lpCountForMedium;
    }
    // A disc dropped as invalid had no known format.
    const mediaKnown =
        media.length > 0 &&
        receivedCount(media) === media.length &&
        media.every(
            (medium) =>
                typeof medium.format === 'string' &&
                medium.format.trim().length > 0,
        );
    return {
        formats: [...formats],
        formatsKnown: mediaKnown,
        mediaKnown,
        vinylSizes: [...sizes].sort(
            (a, b) => Number.parseInt(a, 10) - Number.parseInt(b, 10),
        ),
        vinylCount: mediaKnown && vinylCount > 0 ? vinylCount : null,
        lpCount: mediaKnown && lpCount > 0 ? lpCount : null,
        formatDescriptions,
    };
}

// `inc=recordings` lists every track with its recording.
const releaseTrackSchema = zTrack.extend({
    recording: zRecording.extend({ id: zMbid }),
});

const releaseMediumSchema = zRelease.shape.media.unwrap().element.extend({
    tracks: z.array(releaseTrackSchema),
    pregap: releaseTrackSchema.optional(),
    'data-tracks': z.array(releaseTrackSchema).optional(),
});

type ReleaseMedium = z.output<typeof releaseMediumSchema>;

// Every Release of a Release Group with what Release discovery stores.
const releaseBrowse = {
    inc: 'recordings media labels artist-credits release-groups',
    schema: zBrowseReleasesResponse.pick({ 'release-count': true }).extend({
        'release-count': count,
        releases: z.array(
            zRelease.extend({
                id: zMbid,
                title: z.string(),
                media: z.array(releaseMediumSchema),
                'label-info': zRelease.shape['label-info'].unwrap(),
                'artist-credit': z.array(zArtistCredit),
                'release-group': zReleaseGroup,
            }),
        ),
    }),
    label: 'Release browse',
    invalid: 'MusicBrainz returned an invalid release page. Please retry.',
} satisfies MusicBrainzRequest<z.ZodType>;

/**
 * Discs and tracks as MusicBrainz lists them. A Release without media, or
 * with a disc dropped as invalid, has unknown discs; a disc without tracks,
 * or with a track dropped as invalid, has an unknown track count, and then
 * the Release has no total and no fingerprint.
 */
export function tracklistDetails(
    media: Pick<
        ReleaseMedium,
        'position' | 'format' | 'title' | 'tracks' | 'pregap' | 'data-tracks'
    >[],
): {
    discs: ReleaseDisc[] | null;
    trackCount: number | null;
    tracklistFingerprint: string[] | null;
} {
    if (media.length === 0 || receivedCount(media) > media.length)
        return { discs: null, trackCount: null, tracklistFingerprint: null };
    // A hidden pregap track and data tracks are listed apart from the others.
    // A tracklist is unknown when it is empty or lost a track, a pregap or
    // data tracks.
    const tracklists = media.map((medium) => {
        const dataTracks = medium['data-tracks'] ?? [];
        const tracks = [
            ...(medium.pregap ? [medium.pregap] : []),
            ...medium.tracks,
            ...dataTracks,
        ];
        const lost = droppedFields(medium);
        const dropped =
            lost.has('pregap') ||
            lost.has('data-tracks') ||
            receivedCount(medium.tracks) > medium.tracks.length ||
            receivedCount(dataTracks) > dataTracks.length;
        return tracks.length > 0 && !dropped ? tracks : null;
    });
    const discs = media.map((medium, index) => ({
        position: medium.position ?? null,
        format: medium.format?.trim() || null,
        title: medium.title?.trim() || null,
        trackCount: tracklists[index]?.length ?? null,
    }));
    const known = tracklists.filter((tracks) => tracks !== null);
    const complete = known.length === tracklists.length;
    return {
        discs,
        trackCount: complete
            ? known.reduce((total, tracks) => total + tracks.length, 0)
            : null,
        tracklistFingerprint: complete
            ? [
                  ...new Set(
                      known.flatMap((tracks) =>
                          tracks.map((track) => track.recording.id),
                      ),
                  ),
              ].toSorted()
            : null,
    };
}

type ReleaseIdentificationSource = Pick<
    z.output<typeof zRelease>,
    | 'packaging'
    | 'disambiguation'
    | 'barcode'
    | 'label-info'
    | 'release-events'
    | 'quality'
>;

function knownText(value: string | null | undefined): string | null {
    return value?.trim() || null;
}

/**
 * Packaging, disambiguation, barcode, labels, release events and data
 * quality as MusicBrainz lists them. Empty values and empty lists are
 * unknown, because MusicBrainz sends them for details nobody entered, apart
 * from an empty barcode, which says that the Release has none. A list that
 * lost an item, or any part of one, is unknown too, so that it never replaces
 * a complete one.
 */
export function releaseIdentification(
    release: ReleaseIdentificationSource,
): ReleaseIdentification {
    const labels = (release['label-info'] ?? []).map((info) => ({
        id: info.label?.id ?? null,
        name: knownText(info.label?.name),
        catalogNumber: knownText(info['catalog-number']),
    }));
    const releaseEvents = (release['release-events'] ?? []).map((event) => ({
        country: knownText(event.area?.['iso-3166-1-codes']?.[0]),
        date: knownText(event.date),
    }));
    return {
        packaging: knownText(release.packaging),
        disambiguation: knownText(release.disambiguation),
        barcode: release.barcode?.trim() ?? null,
        labels:
            labels.length > 0 && !lostParts(release['label-info'])
                ? labels
                : null,
        releaseEvents:
            releaseEvents.length > 0 && !lostParts(release['release-events'])
                ? releaseEvents
                : null,
        quality: release.quality ?? null,
    };
}

export async function browseReleases(
    albumId: string,
    offset: number,
    bounded = false,
): Promise<CatalogReleasePage> {
    const parsed = albumIdSchema.safeParse(albumId);
    if (!parsed.success) throw new CatalogError('Invalid album ID.', 400);
    if (!Number.isSafeInteger(offset) || offset < 0)
        throw new CatalogError('Invalid release offset.', 400);

    const data = await requestValidated(
        'release',
        new URLSearchParams({
            'release-group': parsed.data,
            fmt: 'json',
            limit: String(RELEASE_BROWSE_PAGE_SIZE),
            offset: String(offset),
        }),
        releaseBrowse,
        bounded ? REFRESH_REQUEST_BUDGET : undefined,
    );
    const received = receivedCount(data.releases);
    if (received === 0 && offset < data['release-count'])
        throw new CatalogError(
            'MusicBrainz returned an incomplete release page. Please retry.',
            502,
        );

    const releases: CatalogReleasePage['releases'] = [];
    for (const value of data.releases) {
        const details = mediumDetails(value.media);
        const tracklist = tracklistDetails(value.media);
        const status = value.status ?? null;
        const release = {
            id: value.id,
            title: value.title,
            status,
            date: value.date ?? null,
            country: value.country ?? null,
            ...details,
            discs: tracklist.discs,
            trackCount: tracklist.trackCount,
            ...releaseIdentification(value),
            classifications: releaseClassifications(value['release-group']),
            uncertain: status !== 'Official',
        };
        const metadataValues = mergeMetadataValues(
            {},
            {
                title: release.title,
                status: release.status ?? undefined,
                date: release.date ?? undefined,
                country: release.country ?? undefined,
                formats: release.formatsKnown ? release.formats : undefined,
                formatDescriptions:
                    release.formatDescriptions.length > 0
                        ? release.formatDescriptions
                        : undefined,
                ...releaseDetailValues(release),
            },
            'musicbrainz',
        );
        releases.push({
            ...release,
            tracklistFingerprint: tracklist.tracklistFingerprint,
            albumId: value['release-group'].id ?? null,
            metadataSources: metadataProvenance(
                metadataValues,
                releaseMetadataFields,
            ),
        });
    }
    const next = offset + received;
    return {
        releases,
        nextOffset: received > 0 && next < data['release-count'] ? next : null,
        incomplete:
            lostItems(data.releases) ||
            data.releases.some(
                (release) =>
                    lostItems(release.media) ||
                    release.media.some((medium) =>
                        droppedFields(medium).has('format'),
                    ) ||
                    lostParts(release['label-info']) ||
                    lostParts(release['release-events']) ||
                    droppedFields(release).has('release-events'),
            ),
    };
}
