import type { MetadataProvenance } from '../library/metadata';

export function discogsAlbumUrl(id: string | undefined): string | undefined {
    return id &&
        /^https:\/\/www\.discogs\.com\/(?:master|release)\/\d+$/u.test(id)
        ? id
        : undefined;
}

export function visibleAlbumFields(hasCredits: boolean): string[] {
    return hasCredits
        ? ['title', 'credits', 'year']
        : ['title', 'artist', 'year'];
}

export function discogsReleaseUrl(id: string | undefined): string | undefined {
    return id && /^\d+$/u.test(id)
        ? `https://www.discogs.com/release/${id}`
        : undefined;
}

export function DiscogsAttribution({ url }: { url?: string | undefined }) {
    return (
        <span>
            {url ? (
                <a href={url} target='_blank' rel='noopener noreferrer'>
                    Data provided by Discogs.
                </a>
            ) : (
                'Data provided by Discogs. Source page unavailable.'
            )}
        </span>
    );
}

export function DisplayedDiscogsAttribution({
    sources,
    fields,
    url,
}: {
    sources: MetadataProvenance | undefined;
    fields: readonly string[];
    url?: string | undefined;
}) {
    if (!fields.some((field) => sources?.[field] === 'discogs')) return null;
    return (
        <span className='muted text-xs block'>
            <DiscogsAttribution url={url} />
        </span>
    );
}
