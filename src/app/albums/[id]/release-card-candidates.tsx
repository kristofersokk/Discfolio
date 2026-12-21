'use client';

// TEMPORARY (ticket 10/04): design candidates for how a Release card shows
// its discs, tracks, Packaging and disambiguation. Add `?releaseCard=a`, `b`
// or `c` to an Album page in demo mode to view one; A is the default. Once
// the user chooses (docs/conventions.md, "User flows and visual clarity"),
// keep the chosen candidate, delete the others and this switch.

import { useSyncExternalStore } from 'react';
import {
    releaseDiscFormats,
    releaseDiscSummary,
    releasePackaging,
    releaseTrackCount,
} from '@/library/release-presentation';
import type { CatalogRelease } from '@/library/schemas';

export type ReleaseCardCandidate = 'a' | 'b' | 'c';

function candidateFromLocation(): ReleaseCardCandidate {
    const value = new URLSearchParams(window.location.search).get(
        'releaseCard',
    );
    return value === 'b' || value === 'c' ? value : 'a';
}

export function useReleaseCardCandidate(): ReleaseCardCandidate {
    return useSyncExternalStore(
        (onChange) => {
            window.addEventListener('popstate', onChange);
            return () => window.removeEventListener('popstate', onChange);
        },
        candidateFromLocation,
        () => 'a',
    );
}

type Release = Pick<
    CatalogRelease,
    | 'discs'
    | 'trackCount'
    | 'packaging'
    | 'formatDescriptions'
    | 'disambiguation'
>;

/** Shown right under the Release title: candidate C only. */
export function ReleaseCardTitleNote({
    candidate,
    release,
}: {
    candidate: ReleaseCardCandidate;
    release: Release;
}) {
    if (candidate !== 'c' || !release.disambiguation) return null;
    return (
        <p className='text-sm text-muted-foreground italic'>
            {release.disambiguation}
        </p>
    );
}

export function ReleaseCardDetails({
    candidate,
    release,
}: {
    candidate: ReleaseCardCandidate;
    release: Release;
}) {
    const packaging = releasePackaging(release);
    if (candidate === 'b') return <LabelledList release={release} />;
    if (candidate === 'c') return <Chips release={release} />;
    // A: separate lines in the card's existing text style.
    return (
        <>
            <p>{releaseDiscSummary(release)}</p>
            <p>{packaging ? `Packaging: ${packaging}` : 'Packaging unknown'}</p>
            {release.disambiguation && (
                <p className='muted'>
                    Disambiguation: {release.disambiguation}
                </p>
            )}
        </>
    );
}

// B: a small labelled list, one detail per row.
function LabelledList({ release }: { release: Release }) {
    const formats = releaseDiscFormats(release.discs);
    const rows: [string, string | null][] = [
        [
            'Discs',
            release.discs && formats
                ? `${release.discs.length} (${formats})`
                : null,
        ],
        [
            'Tracks',
            release.trackCount === null ? null : `${release.trackCount}`,
        ],
        ['Packaging', releasePackaging(release)],
        ...(release.disambiguation
            ? [['Disambiguation', release.disambiguation] as [string, string]]
            : []),
    ];
    return (
        <dl className='my-2 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-sm'>
            {rows.map(([label, value]) => (
                <div className='contents' key={label}>
                    <dt className='text-muted-foreground'>{label}</dt>
                    <dd className={value ? '' : 'text-muted-foreground'}>
                        {value ?? 'Unknown'}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

// C: chips, with unknown details as dashed chips; the disambiguation sits
// under the title (ReleaseCardTitleNote).
function Chips({ release }: { release: Release }) {
    const formats = releaseDiscFormats(release.discs);
    const tracks = releaseTrackCount(release.trackCount);
    const packaging = releasePackaging(release);
    const chips: { label: string; known: boolean }[] = [
        formats
            ? { label: formats, known: true }
            : { label: 'Discs unknown', known: false },
        tracks
            ? { label: tracks, known: true }
            : { label: 'Tracks unknown', known: false },
        packaging
            ? { label: packaging, known: true }
            : { label: 'Packaging unknown', known: false },
    ];
    return (
        <ul
            className='my-2 flex list-none flex-wrap gap-1.5 p-0'
            aria-label='Release details'
        >
            {chips.map(({ label, known }) => (
                <li
                    key={label}
                    className={
                        known
                            ? 'rounded-full border border-border bg-muted px-2.5 py-0.5 text-sm text-foreground'
                            : 'rounded-full border border-dashed border-border px-2.5 py-0.5 text-sm text-muted-foreground'
                    }
                >
                    {label}
                </li>
            ))}
        </ul>
    );
}
