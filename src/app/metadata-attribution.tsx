import type { MetadataProvenance } from '../library/metadata';
import { sourceLabel } from '../library/metadata';

const fieldLabels: Record<string, string> = {
    title: 'Title',
    artist: 'Artist',
    year: 'Year',
    credits: 'Artist credits',
    status: 'Status',
    date: 'Date',
    country: 'Country',
    formats: 'Formats',
};

export function MetadataAttribution({
    sources,
    fields,
}: {
    sources: MetadataProvenance | undefined;
    fields: readonly string[];
}) {
    const labels = fields.flatMap((field) => {
        const source = sources?.[field];
        return source
            ? [`${fieldLabels[field] ?? field}: ${sourceLabel(source)}`]
            : [];
    });
    if (labels.length === 0) return null;
    return (
        <p className='muted text-xs' aria-label='Metadata origins'>
            {labels.join(' · ')}
        </p>
    );
}
