import type { ReactNode } from 'react';
import { Button } from '@/components/atoms/button';
import { Tooltip } from '@/components/atoms/tooltip';
import {
    releaseDetailChips,
    type ReleaseDetailChip,
} from '@/library/release-presentation';
import type { CatalogRelease } from '@/library/schemas';
import { releaseCountryNames } from '@/library/release-region';

/** The disambiguation, such as marigold yellow vinyl, as a badge under the Release title, shown with a capital first letter. */
export function ReleaseDisambiguation({
    disambiguation,
}: {
    disambiguation: string | null;
}) {
    if (!disambiguation) return null;
    return (
        <p>
            <span className='inline-block rounded-sm bg-tertiary/15 px-2 py-0.5 text-sm text-tertiary first-letter:uppercase'>
                {disambiguation}
            </span>
        </p>
    );
}

/**
 * A Release's countries: the first, and for more than one the number of others,
 * such as "United Kingdom +2", with a bubble that names them all on hover,
 * keyboard focus and tap. Assistive technology reads the others' names instead
 * of their number.
 */
function ReleaseCountries({ names }: { names: string[] }) {
    const [first, ...others] = names;
    if (!others.length) return first;
    return (
        <>
            {first}{' '}
            <Tooltip content={names.join(', ')} wraps opensOnPress>
                <Button
                    type='button'
                    variant='link'
                    size='inherit'
                    data-slot='release-countries'
                    aria-label={`and ${others.join(', ')}`}
                    // The target is larger than the text, without moving it.
                    className='relative border-0 leading-[inherit] font-normal whitespace-nowrap text-inherit decoration-dotted not-data-disabled:hover:underline before:absolute before:-inset-x-2 before:-inset-y-1'
                >
                    +{others.length}
                </Button>
            </Tooltip>
        </>
    );
}

/** A Release's status, countries and date as one muted line; "Catalog release" when it has none. */
export function ReleaseDetailsLine({
    release,
    date,
    id,
}: {
    release: CatalogRelease;
    /** The date as shown, such as the year; the full date when omitted. */
    date?: string | undefined;
    id?: string | undefined;
}) {
    const countries = releaseCountryNames(release);
    const hasCountry = countries.length > 0;
    return (
        <p className='muted' id={id}>
            {release.status}
            {release.status && (hasCountry || release.date) && ' · '}
            {hasCountry && <ReleaseCountries names={countries} />}
            {hasCountry && release.date && ' · '}
            {release.date && (
                <time dateTime={release.date} title={release.date}>
                    {date ?? release.date}
                </time>
            )}
            {!release.status &&
                !hasCountry &&
                !release.date &&
                'Catalog release'}
        </p>
    );
}

function Icon({ children }: { children: ReactNode }) {
    return (
        <svg
            aria-hidden='true'
            data-slot='release-detail-icon'
            className='size-3.5 shrink-0'
            fill='none'
            stroke='currentColor'
            strokeLinecap='round'
            strokeLinejoin='round'
            strokeWidth='2'
            viewBox='0 0 24 24'
        >
            {children}
        </svg>
    );
}

/** Says that the collector moved the Release to the Edition it is listed under. */
export function ReleaseMovedNote() {
    return (
        <p className='text-sm text-muted-foreground'>
            <span className='inline-flex gap-1.5'>
                {/* As tall as a line, so it stays level with the first one. */}
                <span className='inline-flex h-[1lh] items-center'>
                    <Icon>
                        <path d='m15 14 5-5-5-5' />
                        <path d='M4 20v-7a4 4 0 0 1 4-4h12' />
                    </Icon>
                </span>
                Moved here by you
            </span>
        </p>
    );
}

const icons: Record<ReleaseDetailChip['kind'], ReactNode> = {
    discs: (
        <Icon>
            <circle cx='12' cy='12' r='9' />
            <circle cx='12' cy='12' r='2' />
        </Icon>
    ),
    format: (
        <Icon>
            <path d='M12 3 3 8l9 5 9-5-9-5Z' />
            <path d='m3 13 9 5 9-5' />
        </Icon>
    ),
    tracks: (
        <Icon>
            <path d='M9 18V5l11-2v13' />
            <circle cx='6' cy='18' r='3' />
            <circle cx='17' cy='16' r='3' />
        </Icon>
    ),
    packaging: (
        <Icon>
            <path d='M3 7.5 12 3l9 4.5v9L12 21l-9-4.5v-9Z' />
            <path d='m3 7.5 9 4.5 9-4.5M12 12v9' />
        </Icon>
    ),
    classification: (
        <Icon>
            <path d='M3 12V3h9l9 9-9 9-9-9Z' />
            <circle cx='7.5' cy='7.5' r='1' />
        </Icon>
    ),
};

/**
 * A Release's disc count, formats, tracks, Packaging and classifications as
 * outlined chips with icons. Unknown details are muted dashed chips that
 * read "Unknown" beside their icon, naming the detail to assistive technology
 * and in a tooltip.
 */
export function ReleaseDetailChips({
    release,
    leading,
    hideUnknown = false,
}: {
    release: CatalogRelease;
    /** Leaves out the muted dashed chips for details the catalog does not know. */
    hideUnknown?: boolean;
    /** A chip shown before the details, such as the Release's Edition. */
    leading?: ReactNode;
}) {
    const chips = releaseDetailChips(release).filter(
        ({ known }) => known || !hideUnknown,
    );
    if (chips.length === 0 && !leading) return null;
    return (
        <ul
            className='my-2 flex list-none flex-wrap gap-1.5 p-0'
            aria-label='Release details'
        >
            {leading}
            {chips.map(({ kind, label, known }) => (
                <li
                    key={`${kind}-${label}`}
                    title={known ? undefined : label}
                    className={
                        known
                            ? 'inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 text-sm text-foreground'
                            : 'inline-flex items-center gap-1.5 rounded-full border border-dashed border-border px-2.5 py-0.5 text-sm text-muted-foreground italic'
                    }
                >
                    {icons[kind]}
                    {known ? (
                        label
                    ) : (
                        <>
                            <span aria-hidden='true'>Unknown</span>
                            <span className='sr-only'>{label}</span>
                        </>
                    )}
                </li>
            ))}
        </ul>
    );
}
