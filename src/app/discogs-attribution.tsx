import type { ReactNode } from 'react';
import type { MetadataProvenance } from '@/library/metadata';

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

export function DiscogsAttribution() {
    return <span>Data provided by Discogs.</span>;
}

export function DiscogsValue({ children }: { children: ReactNode }) {
    return (
        <span>
            <span>{children}</span> <DiscogsAttribution />
        </span>
    );
}

export function DisplayedDiscogsValue({
    sources,
    field,
    children,
}: {
    sources: MetadataProvenance | undefined;
    field: string;
    children: ReactNode;
}) {
    if (sources?.[field] !== 'discogs') return <>{children}</>;
    return <DiscogsValue>{children}</DiscogsValue>;
}

export function DisplayedDiscogsFieldAttribution({
    sources,
    field,
}: {
    sources: MetadataProvenance | undefined;
    field: string;
}) {
    if (sources?.[field] !== 'discogs') return null;
    return (
        <span className='muted text-xs'>
            <DiscogsAttribution />
        </span>
    );
}
