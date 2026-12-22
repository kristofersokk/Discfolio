import {
    formatLabels,
    type Edition,
    type OwnedFormat,
} from '@/library/schemas';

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

/**
 * The Edition of a Release as the first chip of its details, in the brand
 * color; dashed for the Unknown edition. `moved` says the collector moved
 * the Release there (ADR 0002).
 */
export function ReleaseEditionChip({
    edition,
    moved = false,
}: {
    edition: Pick<Edition, 'kind' | 'name'> | undefined;
    moved?: boolean;
}) {
    if (!edition) return null;
    return (
        <li
            className={
                edition.kind === 'unknown'
                    ? 'inline-flex items-center gap-1.5 rounded-full border border-dashed border-brand/60 px-2.5 py-0.5 text-sm text-brand'
                    : 'inline-flex items-center gap-1.5 rounded-full border border-brand/60 bg-brand/10 px-2.5 py-0.5 text-sm text-brand'
            }
            data-edition-kind={edition.kind}
        >
            <svg
                aria-hidden='true'
                className='size-3.5 shrink-0'
                fill='none'
                stroke='currentColor'
                strokeLinecap='round'
                strokeLinejoin='round'
                strokeWidth='2'
                viewBox='0 0 24 24'
            >
                <rect x='3' y='7' width='14' height='14' rx='2' />
                <path d='M7 3h12a2 2 0 0 1 2 2v12' />
            </svg>
            <span className='sr-only'>Edition: </span>
            {edition.name}
            {moved && (
                <>
                    <span aria-hidden='true' className='text-xs opacity-80'>
                        · moved
                    </span>
                    <span className='sr-only'>, moved here by you</span>
                </>
            )}
        </li>
    );
}
