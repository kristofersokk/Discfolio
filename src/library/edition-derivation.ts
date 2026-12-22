import { randomUUID } from 'node:crypto';
import type { EntityManager, InferEntity } from '@mikro-orm/sqlite';
import {
    AlbumEntity,
    CatalogReleaseEntity,
    CopyEntity,
    EditionEntity,
    WishlistSelectionEntity,
} from '@/db/entities';
import {
    standardEditionName,
    unknownEditionName,
    type EditionKind,
} from './schemas.ts';

type Release = InferEntity<typeof CatalogReleaseEntity>;
type Edition = InferEntity<typeof EditionEntity>;
type Group = {
    kind: EditionKind;
    name: string;
    trackCount: number | null;
    releases: Release[];
};

/**
 * The keywords that name an Edition, most specific first: the first one
 * found in any member Release names it. Add new keywords here.
 */
const editionKeywords = [
    'Super Deluxe',
    'Deluxe',
    'Expanded',
    'Anniversary',
    'Remastered',
];

const keywordPatterns = editionKeywords.map((keyword) => ({
    name: `${keyword} edition`,
    pattern: new RegExp(`\\b${keyword.split(' ').join('[\\s-]+')}\\b`, 'i'),
}));

/** The keyword name found in the Releases' disambiguation, title or disc titles. */
function keywordName(releases: Release[]): string | null {
    const texts = releases.flatMap((release) => [
        release.disambiguation ?? '',
        release.title,
        ...(release.discs ?? []).map((disc) => disc.title ?? ''),
    ]);
    return (
        keywordPatterns.find(({ pattern }) =>
            texts.some((text) => pattern.test(text)),
        )?.name ?? null
    );
}

const kindOrder: Record<EditionKind, number> = {
    standard: 0,
    named: 1,
    expanded: 2,
    unknown: 3,
};

/**
 * Orders Editions as Standard, named Editions alphabetically, Expanded
 * editions by track count, then Unknown.
 */
export function compareEditions(
    a: {
        kind: EditionKind;
        name: string;
        trackCount?: number | null | undefined;
    },
    b: {
        kind: EditionKind;
        name: string;
        trackCount?: number | null | undefined;
    },
): number {
    return (
        kindOrder[a.kind] - kindOrder[b.kind] ||
        (a.kind === 'expanded'
            ? (a.trackCount ?? 0) - (b.trackCount ?? 0)
            : 0) ||
        a.name.localeCompare(b.name, 'en', { numeric: true })
    );
}

function fingerprintKey(release: Release): string {
    return JSON.stringify(release.tracklistFingerprint);
}

function earliestOfficialDate(releases: Release[]): string | null {
    return (
        releases
            .flatMap((release) =>
                release.status === 'Official' && release.date
                    ? [release.date]
                    : [],
            )
            .sort()[0] ?? null
    );
}

/**
 * Compares two dates at the precision they share, so a year-only "2001"
 * ties with "2001-03-01" rather than sorting before it.
 */
function compareDates(a: string, b: string): number {
    const length = Math.min(a.length, b.length);
    return a.slice(0, length).localeCompare(b.slice(0, length));
}

/**
 * The tracklist with the earliest Official Release by date; on a tie, or
 * with no dated Official Release, the one shared by the most Releases.
 * Between groups of the same size, one without an Edition keyword wins,
 * then the one with fewer recordings, so a same-day Deluxe Release does
 * not take the Standard edition.
 */
function standardTracklist(tracklists: Release[][]): Release[] | undefined {
    const ranked = tracklists.map((releases) => ({
        releases,
        date: earliestOfficialDate(releases),
    }));
    const dates = ranked.flatMap(({ date }) => (date ? [date] : []));
    return ranked
        .filter(
            ({ date }) =>
                dates.length === 0 ||
                (date !== null &&
                    dates.every((other) => compareDates(date, other) <= 0)),
        )
        .sort(
            (a, b) =>
                b.releases.length - a.releases.length ||
                Number(keywordName(a.releases) !== null) -
                    Number(keywordName(b.releases) !== null) ||
                a.releases[0]!.tracklistFingerprint!.length -
                    b.releases[0]!.tracklistFingerprint!.length ||
                fingerprintKey(a.releases[0]!).localeCompare(
                    fingerprintKey(b.releases[0]!),
                ),
        )[0]?.releases;
}

/**
 * Names the tracklists other than the Standard one: by keyword, as an
 * Expanded edition when it holds every Standard recording, or as null for
 * the Unknown edition. Same names are told apart by track count.
 */
function nameTracklists(
    tracklists: Release[][],
    standard: Release[] | undefined,
): { named: Group[]; unknown: Release[] } {
    const standardRecordings = new Set(standard?.[0]?.tracklistFingerprint);
    const named: Group[] = [];
    const unknown: Release[] = [];
    for (const releases of tracklists) {
        const recordings = releases[0]!.tracklistFingerprint ?? [];
        const keyword = keywordName(releases);
        const extra = recordings.length - standardRecordings.size;
        if (keyword)
            named.push({
                kind: 'named',
                name: keyword,
                trackCount: recordings.length,
                releases,
            });
        else if (
            standard &&
            extra > 0 &&
            [...standardRecordings].every((id) => recordings.includes(id))
        )
            named.push({
                kind: 'expanded',
                name: `Expanded edition (+${extra} tracks)`,
                trackCount: recordings.length,
                releases,
            });
        else unknown.push(...releases);
    }
    const counts = new Map<string, number>();
    for (const { name } of named) counts.set(name, (counts.get(name) ?? 0) + 1);
    for (const group of named)
        if (group.kind === 'named' && counts.get(group.name)! > 1)
            group.name = `${group.name} (${group.trackCount} tracks)`;
    return { named, unknown };
}

/**
 * Groups an Album's Releases into Editions by tracklist fingerprint: the
 * Standard edition, named and Expanded editions, and one Unknown edition
 * for every other Release.
 */
function groupReleases(releases: Release[]): Group[] {
    const tracklists = new Map<string, Release[]>();
    const unknown: Release[] = [];
    for (const release of releases) {
        if (!release.tracklistFingerprint) {
            unknown.push(release);
            continue;
        }
        const key = fingerprintKey(release);
        tracklists.set(key, [...(tracklists.get(key) ?? []), release]);
    }
    const standard = standardTracklist([...tracklists.values()]);
    const others = nameTracklists(
        [...tracklists.values()].filter((tracklist) => tracklist !== standard),
        standard,
    );
    unknown.push(...others.unknown);
    return [
        ...(standard
            ? [
                  {
                      kind: 'standard' as const,
                      name: standardEditionName,
                      trackCount: standard[0]!.tracklistFingerprint!.length,
                      releases: standard,
                  },
              ]
            : []),
        ...others.named,
        ...(unknown.length
            ? [
                  {
                      kind: 'unknown' as const,
                      name: unknownEditionName,
                      trackCount: null,
                      releases: unknown,
                  },
              ]
            : []),
    ];
}

/**
 * Matches each group to the stored Edition it shares the most member
 * Releases with, so the Edition keeps its identity. A group that shares
 * none takes a stored Edition of its kind and name; a Standard or Unknown
 * group takes one of its kind, so an Album never has two of those; any
 * group otherwise takes a stored Edition without Releases, such as one a
 * selection created before any Release was discovered.
 */
function matchStoredEditions(
    groups: Group[],
    stored: Edition[],
    releases: Release[],
): Map<Group, Edition> {
    const pairs = groups.flatMap((group) =>
        stored.flatMap((edition) => {
            const shared = group.releases.filter(
                (release) => release.edition?.id === edition.id,
            ).length;
            return shared ? [{ group, edition, shared }] : [];
        }),
    );
    pairs.sort((a, b) => b.shared - a.shared);
    const matched = new Map<Group, Edition>();
    const taken = new Set<Edition>();
    for (const { group, edition } of pairs) {
        if (matched.has(group) || taken.has(edition)) continue;
        matched.set(group, edition);
        taken.add(edition);
    }
    const withReleases = new Set(
        releases.flatMap((release) =>
            release.edition ? [release.edition.id] : [],
        ),
    );
    for (const fits of [
        (group: Group, edition: Edition) =>
            edition.kind === group.kind && edition.name === group.name,
        (group: Group, edition: Edition) =>
            (group.kind === 'standard' || group.kind === 'unknown') &&
            edition.kind === group.kind,
        (_group: Group, edition: Edition) => !withReleases.has(edition.id),
    ])
        for (const group of groups) {
            if (matched.has(group)) continue;
            const edition = stored.find(
                (item) => !taken.has(item) && fits(group, item),
            );
            if (edition) {
                matched.set(group, edition);
                taken.add(edition);
            }
        }
    return matched;
}

/**
 * Derives the Album's Editions from its stored Releases (ADR 0005). Each
 * group keeps the identity of the stored Edition it shares the most
 * Releases with; a group without one creates an Edition. Copies and wishes
 * naming a Release follow it to its Edition. A stored Edition left without
 * Releases is kept while a Copy or wish references it, and removed
 * otherwise. Runs on Release discovery and catalog refresh only.
 */
export async function deriveEditions(
    em: EntityManager,
    album: InferEntity<typeof AlbumEntity>,
): Promise<void> {
    const releases = await em.find(CatalogReleaseEntity, { album });
    const stored = await em.find(EditionEntity, { album });
    const groups = groupReleases(releases);
    const matched = matchStoredEditions(groups, stored, releases);
    const current = new Set<string>();
    for (const group of groups) {
        let edition = matched.get(group);
        if (!edition) {
            edition = em.create(EditionEntity, {
                id: randomUUID(),
                album,
                kind: group.kind,
                name: group.name,
                trackCount: group.trackCount,
            });
        }
        edition.kind = group.kind;
        edition.name = group.name;
        edition.trackCount = group.trackCount;
        current.add(edition.id);
        for (const release of group.releases) release.edition = edition;
    }
    album.catalogFormats = [
        ...new Set(
            groups
                .filter((group) => group.kind === 'standard')
                .flatMap((group) =>
                    group.releases.flatMap((release) => release.formats),
                ),
        ),
    ];

    const entries = [
        ...(await em.find(CopyEntity, { album })),
        ...(await em.find(WishlistSelectionEntity, { album })),
    ];
    const releaseEditions = new Map(
        releases.map((release) => [release.id, release.edition]),
    );
    const referenced = new Set<string>();
    for (const entry of entries) {
        const edition = entry.release
            ? releaseEditions.get(entry.release.id)
            : undefined;
        if (edition) entry.edition = edition;
        referenced.add(entry.edition.id);
    }
    for (const edition of stored)
        if (!current.has(edition.id) && !referenced.has(edition.id))
            em.remove(edition);
    await em.flush();
}
