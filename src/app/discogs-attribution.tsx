import type { ReactNode } from 'react';
import type { MetadataProvenance } from '../library/metadata';

export function discogsAlbumUrl(id: string | undefined): string | undefined {
    return id &&
        /^https:\/\/www\.discogs\.com\/(?:master|release)\/\d+$/u.test(id)
        ? id
        : undefined;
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

export function DiscogsValue({
    url,
    children,
}: {
    url?: string | undefined;
    children: ReactNode;
}) {
    return (
        <span>
            <span>{children}</span> <DiscogsAttribution url={url} />
        </span>
    );
}

export function DisplayedDiscogsValue({
    sources,
    field,
    url,
    children,
}: {
    sources: MetadataProvenance | undefined;
    field: string;
    url?: string | undefined;
    children: ReactNode;
}) {
    if (sources?.[field] !== 'discogs') return <>{children}</>;
    return <DiscogsValue url={url}>{children}</DiscogsValue>;
}

export function DisplayedDiscogsFieldAttribution({
    sources,
    field,
    url,
}: {
    sources: MetadataProvenance | undefined;
    field: string;
    url?: string | undefined;
}) {
    if (sources?.[field] !== 'discogs') return null;
    return (
        <span className='muted text-xs'>
            <DiscogsAttribution url={url} />
        </span>
    );
}
