// TEMPORARY: design candidates for how the Album page shows Editions with
// their Formats and how a Release card names its Edition (tickets 11/02 and
// 11/06). Switch with `?editionView=a|b|c`. Delete the rejected candidates
// and this switch once the user has chosen one.
import type { ReactNode } from 'react';
import {
    formatLabels,
    type EditionKind,
    type OwnedFormat,
} from '@/library/schemas';

/** TEMPORARY: the design candidate chosen with `?editionView=`. */
export type EditionView = 'a' | 'b' | 'c';

/** TEMPORARY: reads `?editionView=`, defaulting to candidate A. */
export function parseEditionView(value: unknown): EditionView {
    return value === 'b' || value === 'c' ? value : 'a';
}

type NamedEdition = { kind: EditionKind; name: string };

function releaseCountLabel(count: number): string {
    return count === 1 ? '1 Release' : `${count} Releases`;
}

const shortFormatLabels: Record<OwnedFormat, string> = {
    vinyl: 'LP',
    cd: 'CD',
    digital: 'Digital',
    cassette: 'Cassette',
};

function EditionIcon() {
    return (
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
    );
}

function FormatIcon() {
    return (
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
            <path d='M12 3 3 8l9 5 9-5-9-5Z' />
            <path d='m3 13 9 5 9-5' />
        </svg>
    );
}

/**
 * TEMPORARY: the Formats of an Edition card, under its name. A: a muted
 * text line. B: outlined chips and a Release count. C: a Release count,
 * with the Formats on the artwork (see `EditionArtworkFormats`).
 */
export function EditionFormats({
    view,
    formats,
    releaseCount,
}: {
    view: EditionView;
    formats: OwnedFormat[];
    releaseCount: number;
}) {
    if (view === 'a')
        return (
            <p className='muted m-0'>
                <span className='sr-only'>Formats: </span>
                {formats.length
                    ? formats.map((format) => formatLabels[format]).join(' · ')
                    : 'No Releases'}
            </p>
        );
    if (view === 'b')
        return (
            <div className='flex flex-col gap-1.5'>
                {formats.length > 0 && (
                    <ul
                        className='m-0 flex list-none flex-wrap gap-1.5 p-0'
                        aria-label='Formats'
                    >
                        {formats.map((format) => (
                            <li
                                key={format}
                                className='inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 text-sm text-foreground'
                            >
                                <FormatIcon />
                                {formatLabels[format]}
                            </li>
                        ))}
                    </ul>
                )}
                <p className='muted m-0 text-sm'>
                    {releaseCountLabel(releaseCount)}
                </p>
            </div>
        );
    return (
        <p className='muted m-0 text-sm'>
            <span className='sr-only'>
                {formats.length
                    ? `Formats: ${formats.map((format) => formatLabels[format]).join(', ')}. `
                    : ''}
            </span>
            {releaseCountLabel(releaseCount)}
        </p>
    );
}

/** TEMPORARY: candidate C's Format labels over the Edition artwork. */
export function EditionArtworkFormats({
    view,
    formats,
    children,
}: {
    view: EditionView;
    formats: OwnedFormat[];
    children: ReactNode;
}) {
    if (view !== 'c') return children;
    return (
        <div className='relative'>
            {children}
            {formats.length > 0 && (
                <ul
                    aria-hidden='true'
                    className='pointer-events-none absolute bottom-2 left-2 m-0 flex list-none flex-wrap gap-1 p-0'
                >
                    {formats.map((format) => (
                        <li
                            key={format}
                            className='rounded-sm bg-background/85 px-1.5 py-0.5 text-xs font-semibold text-foreground shadow-sm'
                        >
                            {shortFormatLabels[format]}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

/** TEMPORARY: candidate A names the Edition as the first Release detail chip. */
export function ReleaseEditionChip({
    view,
    edition,
}: {
    view: EditionView;
    edition: NamedEdition | undefined;
}) {
    if (view !== 'a' || !edition) return null;
    const unknown = edition.kind === 'unknown';
    return (
        <li
            className={
                unknown
                    ? 'inline-flex items-center gap-1.5 rounded-full border border-dashed border-brand/60 px-2.5 py-0.5 text-sm text-brand'
                    : 'inline-flex items-center gap-1.5 rounded-full border border-brand/60 bg-brand/10 px-2.5 py-0.5 text-sm text-brand'
            }
        >
            <EditionIcon />
            <span className='sr-only'>Edition: </span>
            {edition.name}
        </li>
    );
}

/** TEMPORARY: candidate B names the Edition in a small line above the title. */
export function ReleaseEditionKicker({
    view,
    edition,
}: {
    view: EditionView;
    edition: NamedEdition | undefined;
}) {
    if (view !== 'b' || !edition) return null;
    return (
        <p className='m-0 text-xs font-semibold tracking-wide text-brand uppercase'>
            <span className='sr-only'>Edition: </span>
            {edition.name}
        </p>
    );
}

/**
 * TEMPORARY: candidate C names a non-Standard Edition in a badge beside the
 * title; a Standard edition Release shows none.
 */
export function ReleaseEditionBadge({
    view,
    edition,
}: {
    view: EditionView;
    edition: NamedEdition | undefined;
}) {
    if (view !== 'c' || !edition || edition.kind === 'standard') return null;
    return (
        <span
            className={
                edition.kind === 'unknown'
                    ? 'inline-flex items-center rounded-sm border border-dashed border-border px-2 py-0.5 text-sm text-muted-foreground'
                    : 'inline-flex items-center rounded-sm bg-foreground px-2 py-0.5 text-sm font-medium text-background'
            }
        >
            <span className='sr-only'>Edition: </span>
            {edition.name}
        </span>
    );
}
