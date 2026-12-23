import { formatLabels, type OwnedFormat } from '@/library/schemas';

/** The Formats an Edition's Releases come in, such as "CD · Digital". */
export function editionFormatsText(formats: OwnedFormat[]): string {
    return formats.length
        ? formats.map((format) => formatLabels[format]).join(' · ')
        : 'No Releases';
}

/** The Formats an Edition's Releases come in, as a muted line on its card. */
export function EditionFormatLine({ formats }: { formats: OwnedFormat[] }) {
    return (
        <p className='muted m-0'>
            <span className='sr-only'>Formats: </span>
            {editionFormatsText(formats)}
        </p>
    );
}
