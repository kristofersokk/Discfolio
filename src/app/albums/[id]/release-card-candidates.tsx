'use client';

// TEMPORARY (ticket 10/04): three versions of the chosen design C (the
// disambiguation as a subtitle, details as chips) for how a Release card
// shows its discs, tracks, Packaging and disambiguation. Add
// `?releaseCard=c1`, `c2` or `c3` to an Album page in demo mode to view one;
// C1 is the default. Once the user chooses (docs/conventions.md, "User flows
// and visual clarity"), keep that version, delete the others and this switch.

import { useSyncExternalStore, type ReactNode } from 'react';
import {
    releaseDetailChips,
    releaseDiscFormats,
    releasePackaging,
    releaseTrackCount,
} from '@/library/release-presentation';
import type { CatalogRelease } from '@/library/schemas';

export type ReleaseCardCandidate = 'c1' | 'c2' | 'c3';

function candidateFromLocation(): ReleaseCardCandidate {
    const value = new URLSearchParams(window.location.search).get(
        'releaseCard',
    );
    return value === 'c2' || value === 'c3' ? value : 'c1';
}

export function useReleaseCardCandidate(): ReleaseCardCandidate {
    return useSyncExternalStore(
        (onChange) => {
            window.addEventListener('popstate', onChange);
            return () => window.removeEventListener('popstate', onChange);
        },
        candidateFromLocation,
        () => 'c1',
    );
}

/** C3 merges the format line into its tags. */
export function showsFormatLine(candidate: ReleaseCardCandidate): boolean {
    return candidate !== 'c3';
}

type Release = Pick<
    CatalogRelease,
    | 'discs'
    | 'trackCount'
    | 'packaging'
    | 'formatDescriptions'
    | 'disambiguation'
>;

/** The disambiguation under the Release title: C1 and C2. */
export function ReleaseCardTitleNote({
    candidate,
    disambiguation,
}: {
    candidate: ReleaseCardCandidate;
    disambiguation: string | null;
}) {
    if (!disambiguation || candidate === 'c3') return null;
    if (candidate === 'c2')
        return (
            <p>
                <span className='inline-block rounded-sm bg-brand/15 px-2 py-0.5 text-sm text-brand'>
                    {disambiguation}
                </span>
            </p>
        );
    return (
        <p className='text-sm text-muted-foreground italic'>{disambiguation}</p>
    );
}

export function ReleaseCardDetails({
    candidate,
    release,
    formatSummary,
}: {
    candidate: ReleaseCardCandidate;
    release: Release;
    formatSummary: string;
}) {
    if (candidate === 'c2') return <IconChips release={release} />;
    if (candidate === 'c3')
        return <MergedTags release={release} formatSummary={formatSummary} />;
    return <FilledChips release={release} />;
}

const chipList = 'my-2 flex list-none flex-wrap gap-1.5 p-0';

// C1: filled chips; unknown details are dashed chips.
function FilledChips({ release }: { release: Release }) {
    return (
        <ul className={chipList} aria-label='Release details'>
            {releaseDetailChips(release).map(({ label, known }) => (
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

function Icon({ children }: { children: ReactNode }) {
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
            {children}
        </svg>
    );
}

const discIcon = (
    <Icon>
        <circle cx='12' cy='12' r='9' />
        <circle cx='12' cy='12' r='2' />
    </Icon>
);
const formatIcon = (
    <Icon>
        <path d='M12 3 3 8l9 5 9-5-9-5Z' />
        <path d='m3 13 9 5 9-5' />
    </Icon>
);
const tracksIcon = (
    <Icon>
        <path d='M9 18V5l11-2v13' />
        <circle cx='6' cy='18' r='3' />
        <circle cx='17' cy='16' r='3' />
    </Icon>
);
const packagingIcon = (
    <Icon>
        <path d='M3 7.5 12 3l9 4.5v9L12 21l-9-4.5v-9Z' />
        <path d='m3 7.5 9 4.5 9-4.5M12 12v9' />
    </Icon>
);

// C2: outlined chips with small icons and their own disc count chip; unknown
// details are borderless muted chips.
function IconChips({ release }: { release: Release }) {
    const count = release.discs?.length ?? 0;
    const formats = releaseDiscFormats(release.discs);
    const tracks = releaseTrackCount(release.trackCount);
    const packaging = releasePackaging(release);
    const chips: { icon: ReactNode; label: string; known: boolean }[] = [
        count > 0
            ? {
                  icon: discIcon,
                  label: `${count} ${count === 1 ? 'disc' : 'discs'}`,
                  known: true,
              }
            : { icon: discIcon, label: 'Discs unknown', known: false },
        ...(formats ? [{ icon: formatIcon, label: formats, known: true }] : []),
        tracks
            ? { icon: tracksIcon, label: tracks, known: true }
            : { icon: tracksIcon, label: 'Tracks unknown', known: false },
        packaging
            ? { icon: packagingIcon, label: packaging, known: true }
            : {
                  icon: packagingIcon,
                  label: 'Packaging unknown',
                  known: false,
              },
    ];
    return (
        <ul className={chipList} aria-label='Release details'>
            {chips.map(({ icon, label, known }) => (
                <li
                    key={label}
                    className={
                        known
                            ? 'inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 text-sm text-foreground'
                            : 'inline-flex items-center gap-1.5 px-1 py-0.5 text-sm text-muted-foreground italic'
                    }
                >
                    {icon}
                    {label}
                </li>
            ))}
        </ul>
    );
}

// C3: one row of square tags that takes in the format line and the
// disambiguation; unknown details are named together on one muted line.
function MergedTags({
    release,
    formatSummary,
}: {
    release: Release;
    formatSummary: string;
}) {
    const count = release.discs?.length ?? 0;
    const formats = releaseDiscFormats(release.discs);
    const tracks = releaseTrackCount(release.trackCount);
    const packaging = releasePackaging(release);
    const tags = [
        formatSummary,
        ...(formats
            ? [`${count} ${count === 1 ? 'disc' : 'discs'} · ${formats}`]
            : []),
        ...(tracks ? [tracks] : []),
        ...(packaging ? [packaging] : []),
    ];
    const unknown = [
        ...(formats ? [] : ['discs']),
        ...(tracks ? [] : ['tracks']),
        ...(packaging ? [] : ['packaging']),
    ];
    return (
        <>
            <ul className={chipList} aria-label='Release details'>
                {release.disambiguation && (
                    <li className='rounded-sm border border-brand px-2 py-0.5 text-sm text-brand'>
                        {release.disambiguation}
                    </li>
                )}
                {tags.map((tag) => (
                    <li
                        key={tag}
                        className='rounded-sm bg-accent px-2 py-0.5 text-sm text-accent-foreground'
                    >
                        {tag}
                    </li>
                ))}
            </ul>
            {unknown.length > 0 && (
                <p className='muted text-sm'>Unknown: {unknown.join(', ')}</p>
            )}
        </>
    );
}
