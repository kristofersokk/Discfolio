import { randomUUID } from 'node:crypto';
import type { EntityManager, InferEntity } from '@mikro-orm/sqlite';
import {
    AlbumEntity,
    CatalogReleaseEntity,
    CopyEntity,
    EditionEntity,
    ReleaseMoveEntity,
    WishlistSelectionEntity,
} from '@/db/entities';
import type { WriteEntityManager } from '@/db/write-queue';
import { usualTrackCount } from './release-groups.ts';
import { countryName } from './release-region.ts';
import {
    editionDisplayName,
    editionNameKey,
    formatLabels,
    ownedFormats,
    standardEditionName,
    unknownEditionName,
    type EditionKind,
} from './schemas.ts';

type Release = InferEntity<typeof CatalogReleaseEntity>;
type Edition = InferEntity<typeof EditionEntity>;
type Wish = InferEntity<typeof WishlistSelectionEntity>;
type Group = {
    kind: EditionKind;
    parts: NameParts;
    trackCount: number | null;
    releases: Release[];
    /** The titles that can tell the group apart; see `extraDiscTitles`. */
    discTitles: string[];
    /** Its name by the rules before 43/02; see `formerNames`. */
    formerName?: string;
};
/** What a stored Edition is recognized by. */
type Identity = Pick<Group, 'kind' | 'parts' | 'trackCount' | 'formerName'>;
/** Counts the tracks of the tracklist the Releases share. */
type TrackCounter = (releases: Release[]) => number;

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
        keyword: keywordName(releases) !== null,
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
                Number(a.keyword) - Number(b.keyword) ||
                a.releases[0]!.tracklistFingerprint!.length -
                    b.releases[0]!.tracklistFingerprint!.length ||
                fingerprintKey(a.releases[0]!).localeCompare(
                    fingerprintKey(b.releases[0]!),
                ),
        )[0]?.releases;
}

/**
 * The recordings in the tracklist these Releases share, each counted once.
 * Editions stored before 24/11 have this count.
 */
const recordingCountOf: TrackCounter = (releases) =>
    releases[0]?.tracklistFingerprint?.length ?? 0;

/**
 * The tracks of the tracklist these Releases share, as most of their cards
 * show. A recording that a Release repeats counts each time.
 */
const trackCountOf: TrackCounter = (releases) =>
    usualTrackCount(releases) ?? recordingCountOf(releases);

function tracksLabel(count: number): string {
    return count === 1 ? '1 track' : `${count} tracks`;
}

/**
 * A derived name in parts: "Expanded edition", a number when nothing else
 * tells it apart, and details such as "+1 track", "Acoustic EP" or "Japan".
 */
type NameParts = { base: string; number?: number; details: string[] };

function renderName({ base, number, details }: NameParts): string {
    return `${base}${number ? ` ${number}` : ''}${details.length ? ` (${details.join(', ')})` : ''}`;
}

/** The base and details of a rendered name, without its number. */
function splitName(name: string): { base: string; details: string } {
    const [, base = name, details = ''] =
        /^(.*?)(?: \d+)?( \(.*\))?$/u.exec(name) ?? [];
    return { base, details };
}

/**
 * Orders Releases by date, undated ones last, then by ID. Dates compare at
 * the precision they share, and on a tie a year-only "2019" comes before
 * "2019-05-03".
 */
function compareReleaseDates(a: Release, b: Release): number {
    return (
        (a.date ? 0 : 1) - (b.date ? 0 : 1) ||
        (a.date && b.date ? compareDates(a.date, b.date) : 0) ||
        (a.date ?? '').localeCompare(b.date ?? '') ||
        a.id.localeCompare(b.id)
    );
}

/** The group's earliest Release; see `compareReleaseDates`. */
function earliestRelease(releases: Release[]): Release {
    return releases.toSorted(compareReleaseDates)[0]!;
}

/** Groups whose rendered names collide, by name. */
function collisions(named: Group[]): Group[][] {
    const byName = Map.groupBy(named, ({ parts }) => renderName(parts));
    return [...byName.values()].filter((items) => items.length > 1);
}

/** Whether every value is known and no two are the same. */
function allKnownAndDifferent(values: (string | null)[]): boolean {
    return (
        values.every((value) => value !== null) &&
        new Set(values).size === values.length
    );
}

/** The words of a title in lower case, each with a space on both sides. */
function spacedWords(title: string): string {
    const words = title.toLocaleLowerCase('en').match(/[\p{L}\p{M}\p{N}]+/gu);
    return ` ${(words ?? []).join(' ')} `;
}

/** Whether a Disc title says no more than the Edition's name and the Album's title. */
function repeatsNames(
    title: string,
    editionName: string,
    albumTitle: string,
): boolean {
    const nameWords = spacedWords(editionName);
    return spacedWords(title)
        .replace(spacedWords(albumTitle), ' ')
        .split(' ')
        .every((word) => nameWords.includes(` ${word} `) || word === '');
}

/** The Release's Disc titles, the first Disc's last: it is seldom an extra one. */
function discTitles({ discs }: Release): string[] {
    const [first, ...later] = (discs ?? []).map(({ title }) =>
        title?.trim().replace(/\s+/gu, ' '),
    );
    return [...later, first].filter((title) => title !== undefined);
}

/**
 * The titles of the group's Discs that the Standard edition does not have,
 * without those that only repeat the Edition's name or the Album's title.
 */
function extraDiscTitles(
    { parts, releases }: Pick<Group, 'parts' | 'releases'>,
    standard: Release[],
    albumTitle: string,
): string[] {
    const standardTitles = new Set(
        standard.flatMap(discTitles).map(editionNameKey),
    );
    return releases
        .toSorted(compareReleaseDates)
        .flatMap(discTitles)
        .filter(
            (title) =>
                !standardTitles.has(editionNameKey(title)) &&
                !repeatsNames(title, parts.base, albumTitle),
        );
}

/** The Format that all of the group's Releases have as their only one. */
function sharedFormat({ releases }: Group): string | null {
    const [format, ...others] = new Set(
        releases.flatMap(({ formats }) => formats),
    );
    return format &&
        !others.length &&
        releases.every(({ formats }) => formats.length)
        ? formatLabels[format]
        : null;
}

/**
 * Adds to each group's name the first of its details that none of the others
 * has, and returns the groups without one.
 */
function addOwnDetails(
    groups: Group[],
    detailsOf: (group: Group) => string[],
): Group[] {
    const keys = groups.map(
        (group) => new Set(detailsOf(group).map(editionNameKey)),
    );
    const left: Group[] = [];
    for (const [index, group] of groups.entries()) {
        const own = detailsOf(group).find((detail) =>
            keys.every(
                (others, other) =>
                    other === index || !others.has(editionNameKey(detail)),
            ),
        );
        if (own === undefined) left.push(group);
        else group.parts.details.push(own);
    }
    return left;
}

/** Adds the track count to the names of named Editions that share one. */
function addTrackCounts(named: Group[]): void {
    for (const items of collisions(named))
        for (const { kind, parts, trackCount } of items)
            if (kind === 'named')
                parts.details.push(tracksLabel(trackCount ?? 0));
}

/**
 * Tells Editions apart by the country of their earliest Release if those all
 * differ, else by that Release's date, else by a number in earliest-Release
 * order.
 */
function addReleaseDetails(groups: Group[]): void {
    const earliest = groups.map(({ releases }) => earliestRelease(releases));
    const countries = earliest.map((release) =>
        countryName(release.country ?? null),
    );
    const dates = earliest.map((release) => release.date ?? null);
    if (allKnownAndDifferent(countries))
        groups.forEach(({ parts }, index) =>
            parts.details.push(countries[index]!),
        );
    else if (allKnownAndDifferent(dates))
        groups.forEach(({ parts }, index) => parts.details.push(dates[index]!));
    else
        groups
            .map((group, index) => ({ group, release: earliest[index]! }))
            .sort((a, b) => compareReleaseDates(a.release, b.release))
            .forEach(({ group }, index) => {
                if (index > 0) group.parts.number = index + 1;
            });
}

/**
 * Tells apart Editions that share a name: a named Edition by its track count;
 * then each by the title of an extra Disc that no other has, else by a Format
 * that no other has; then the rest as `addReleaseDetails` does. A name that is
 * already unique is kept.
 */
function disambiguate(named: Group[]): void {
    addTrackCounts(named);
    // Names can still match after the track counts, so look again.
    for (const items of collisions(named)) {
        const untitled = addOwnDetails(items, (group) => group.discTitles);
        addReleaseDetails(
            addOwnDetails(untitled, (group) => {
                const format = sharedFormat(group);
                return format === null ? [] : [format];
            }),
        );
    }
}

/**
 * The names the groups had before 43/02, when no Disc title or Format told
 * them apart. An Edition keeps such a name until a group holds it again.
 * Takes groups that `disambiguate` has not changed yet, and leaves them so.
 */
function formerNames(named: Group[]): string[] {
    const former = named.map((group) => ({
        ...group,
        parts: { ...group.parts, details: [...group.parts.details] },
    }));
    addTrackCounts(former);
    for (const items of collisions(former)) addReleaseDetails(items);
    return former.map(({ parts }) => renderName(parts));
}

/**
 * The group's name when the collector already uses its derived one: told
 * apart by the first detail that gives a free name, in the order of
 * `disambiguate`, else by a number. The Unknown edition only gets a number,
 * as its Releases share no tracklist that a detail could describe.
 */
function nameApartFrom(group: Group, taken: ReadonlySet<string>): string {
    const { kind, parts, trackCount, releases } = group;
    const free = (candidate: NameParts) =>
        !taken.has(editionNameKey(renderName(candidate)));
    if (free(parts)) return renderName(parts);
    const withDetail = (from: NameParts, detail: string | null): NameParts =>
        detail === null || from.details.includes(detail)
            ? from
            : { ...from, details: [...from.details, detail] };
    // An Expanded edition is named by its extra tracks already.
    const counted =
        (kind === 'named' || kind === 'standard') && trackCount !== null
            ? withDetail(parts, tracksLabel(trackCount))
            : parts;
    if (free(counted)) return renderName(counted);
    if (kind !== 'unknown') {
        const { country, date } = earliestRelease(releases);
        for (const detail of [
            ...group.discTitles,
            sharedFormat(group),
            countryName(country ?? null),
            date ?? null,
        ]) {
            const detailed = withDetail(counted, detail);
            if (free(detailed)) return renderName(detailed);
        }
    }
    let number = (counted.number ?? 1) + 1;
    while (!free({ ...counted, number })) number += 1;
    return renderName({ ...counted, number });
}

/**
 * Names the tracklists other than the Standard one: by keyword, as an
 * Expanded edition when it holds every Standard recording, or as null for
 * the Unknown edition. Same names are told apart (see `disambiguate`).
 */
function nameTracklists(
    tracklists: Release[][],
    standard: Release[] | undefined,
    countOf: TrackCounter,
    albumTitle: string,
): { groups: Group[]; unknown: Release[] } {
    const standardRecordings = new Set(standard?.[0]?.tracklistFingerprint);
    const groups: Group[] = [];
    const unknown: Release[] = [];
    const add = (group: Omit<Group, 'discTitles'>) =>
        groups.push({
            ...group,
            discTitles: extraDiscTitles(group, standard ?? [], albumTitle),
        });
    for (const releases of tracklists) {
        const recordings = releases[0]!.tracklistFingerprint ?? [];
        const keyword = keywordName(releases);
        const trackCount = countOf(releases);
        const group = { trackCount, releases };
        if (keyword)
            add({
                ...group,
                kind: 'named',
                parts: { base: keyword, details: [] },
            });
        else if (
            standard &&
            recordings.length > standardRecordings.size &&
            [...standardRecordings].every((id) => recordings.includes(id))
        ) {
            const extra = trackCount - countOf(standard);
            add({
                ...group,
                kind: 'expanded',
                parts: {
                    base: 'Expanded edition',
                    // Repeats can give the Standard edition as many tracks.
                    details: [
                        extra > 0
                            ? `+${tracksLabel(extra)}`
                            : tracksLabel(trackCount),
                    ],
                },
            });
        } else unknown.push(...releases);
    }
    for (const [index, formerName] of formerNames(groups).entries())
        groups[index]!.formerName = formerName;
    disambiguate(groups);
    return { groups, unknown };
}

/**
 * Groups an Album's Releases into Editions by tracklist fingerprint: the
 * Standard edition, named and Expanded editions, and one Unknown edition
 * for every other Release. `countOf` decides only their track counts and
 * names, not the groups or their order.
 */
function groupReleases(
    releases: Release[],
    countOf: TrackCounter,
    albumTitle: string,
): Group[] {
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
        countOf,
        albumTitle,
    );
    unknown.push(...others.unknown);
    return [
        ...(standard
            ? [
                  {
                      kind: 'standard' as const,
                      parts: { base: standardEditionName, details: [] },
                      trackCount: countOf(standard),
                      releases: standard,
                      discTitles: [],
                  },
              ]
            : []),
        ...others.groups,
        ...(unknown.length
            ? [
                  {
                      kind: 'unknown' as const,
                      parts: { base: unknownEditionName, details: [] },
                      trackCount: null,
                      releases: unknown,
                      discTitles: [],
                  },
              ]
            : []),
    ];
}

/** Whether only the details in the names of the two may differ. */
function isAlike(identity: Identity, edition: Edition): boolean {
    return (
        edition.kind === identity.kind &&
        edition.trackCount === identity.trackCount &&
        splitName(edition.name).base === identity.parts.base
    );
}

/**
 * How the groups may be stored: with track counts, or with the recording
 * counts used before 24/11, which an Edition keeps until a group holds it
 * again. The one that fits more of the Album's stored Editions comes first,
 * since the old count of one Edition can be the new count of another.
 */
function storedIdentities(
    groups: Group[],
    releases: Release[],
    stored: Edition[],
    albumTitle: string,
): Map<Group, Identity>[] {
    const recorded = groupReleases(releases, recordingCountOf, albumTitle);
    const byTracks = new Map<Group, Identity>(
        groups.map((group) => [group, group]),
    );
    const byRecordings = new Map<Group, Identity>(
        groups.map((group, index) => [group, recorded[index]!]),
    );
    const fitting = (identities: Map<Group, Identity>) =>
        stored.filter((edition) =>
            [...identities.values()].some((item) => isAlike(item, edition)),
        ).length;
    return fitting(byRecordings) > fitting(byTracks)
        ? [byRecordings, byTracks]
        : [byTracks, byRecordings];
}

/**
 * How the Album's Editions may be named: by the present rules, or by the former
 * ones (see `formerNames`). The one that fits more of its stored Editions comes
 * first, since the former name of one Edition can be the present name of
 * another: a derivation names all the Editions, so they seldom mix. A group
 * without a former name, such as the Standard edition, has the same in both.
 */
function storedNamings(
    identities: Iterable<Identity>,
    stored: Edition[],
): ((identity: Identity) => string)[] {
    const present = ({ parts }: Identity) => renderName(parts);
    const former = ({ parts, formerName }: Identity) =>
        formerName ?? renderName(parts);
    const items = [...identities];
    const fitting = (nameOf: (identity: Identity) => string) =>
        stored.filter((edition) =>
            items.some(
                (item) =>
                    edition.kind === item.kind && edition.name === nameOf(item),
            ),
        ).length;
    return fitting(former) > fitting(present)
        ? [former, present]
        : [present, former];
}

/**
 * Matches each group to the stored Edition it shares the most member
 * Releases with, so the Edition keeps its identity. Moved Releases are not
 * counted: their stored Edition is the collector's, not a derived one. A
 * group that shares none takes a stored Edition of its kind and name; a
 * Standard or Unknown group takes one of its kind, so an Album never has two
 * of those. An Edition is also found by keyword and track count when only the
 * details in its derived name differ, as when it is told apart from a
 * collector's name, if just one group and one Edition fit. Names and track
 * counts are compared in both ways of counting (see `storedIdentities`), and
 * names also by their former rules (see `storedNamings`).
 *
 * Before any Release has an Edition, any group otherwise takes the Unknown
 * edition a selection made before discovery. The Album may also have lost all
 * its Releases to other Albums, so an Edition in `held`, which an entry naming
 * a Release or a collector's move keeps, is not taken: neither can exist
 * before discovery. A whole-Edition Copy or wish looks the same in both cases,
 * so an Unknown edition that only those keep is taken in both. That is
 * accepted, as telling them apart needs a stored mark. An emptied Edition is
 * never renamed by a group of another kind afterwards, so a Copy or wish
 * keeping it does not move to another Edition.
 */
function matchStoredEditions(
    groups: Group[],
    stored: Edition[],
    releases: Release[],
    moved: ReadonlySet<string>,
    held: ReadonlySet<string | undefined>,
    albumTitle: string,
): Map<Group, Edition> {
    const pairs = groups.flatMap((group) =>
        stored.flatMap((edition) => {
            const shared = group.releases.filter(
                (release) =>
                    !moved.has(release.id) &&
                    release.edition?.id === edition.id,
            ).length;
            return shared ? [{ group, edition, shared }] : [];
        }),
    );
    // On a tie the group of the stored Edition's own kind wins, so a Copy
    // or wish on it keeps its kind.
    const ownKind = ({ group, edition }: (typeof pairs)[number]) =>
        Number(group.kind === edition.kind);
    pairs.sort((a, b) => b.shared - a.shared || ownKind(b) - ownKind(a));
    const matched = new Map<Group, Edition>();
    const taken = new Set<Edition>();
    for (const { group, edition } of pairs) {
        if (matched.has(group) || taken.has(edition)) continue;
        matched.set(group, edition);
        taken.add(edition);
    }
    // Also true for an Album whose Releases all moved to other Albums.
    const beforeDiscovery = releases.every((release) => !release.edition);
    for (const identities of storedIdentities(
        groups,
        releases,
        stored,
        albumTitle,
    )) {
        for (const fits of [
            ...storedNamings(identities.values(), stored).map(
                (nameOf) => (identity: Identity, edition: Edition) =>
                    edition.kind === identity.kind &&
                    edition.name === nameOf(identity),
            ),
            ({ kind }: Identity, edition: Edition) =>
                (kind === 'standard' || kind === 'unknown') &&
                edition.kind === kind,
            (_identity: Identity, edition: Edition) =>
                beforeDiscovery &&
                edition.kind === 'unknown' &&
                !held.has(edition.id),
        ])
            for (const group of groups) {
                if (matched.has(group)) continue;
                const edition = stored.find(
                    (item) =>
                        !taken.has(item) && fits(identities.get(group)!, item),
                );
                if (edition) {
                    matched.set(group, edition);
                    taken.add(edition);
                }
            }
        const left = stored.filter((edition) => !taken.has(edition));
        const unmatched = groups.filter((group) => !matched.has(group));
        for (const group of unmatched) {
            const [edition, ...others] = left.filter((item) =>
                isAlike(identities.get(group)!, item),
            );
            if (
                edition &&
                !others.length &&
                unmatched.filter((item) =>
                    isAlike(identities.get(item)!, edition),
                ).length === 1
            ) {
                matched.set(group, edition);
                taken.add(edition);
            }
        }
    }
    return matched;
}

/**
 * Joins whole-Edition wishes that following their kind brought to one
 * Edition, which has at most one: the joined wish is for the Formats of
 * each, or for any Format if one of them is, and has the latest date.
 */
function joinWishes(em: EntityManager, wishes: Wish[]): void {
    const wholeEdition = wishes.filter((wish) => wish.edition && !wish.release);
    for (const [kept, ...others] of Map.groupBy(
        wholeEdition,
        (wish) => wish.edition?.id,
    ).values()) {
        if (!kept) continue;
        for (const other of others) {
            kept.formats =
                kept.formats.length && other.formats.length
                    ? ownedFormats.filter(
                          (format) =>
                              kept.formats.includes(format) ||
                              other.formats.includes(format),
                      )
                    : [];
            if ((other.dateAdded ?? '') > (kept.dateAdded ?? ''))
                kept.dateAdded = other.dateAdded;
            em.remove(other);
        }
    }
}

/**
 * Makes every derived name differ from the other names in use on the Album:
 * the collector's (`collectorNamed`, collector-made or renamed Editions),
 * which stay as they are, and the other derived ones. A group's Edition is
 * told apart by its details. One that no group holds may have no Release to
 * tell it apart by, so it is numbered: "Standard edition 2"; its name is kept
 * while unique, as after an earlier numbering. A renamed Edition's derived
 * name is told apart too, so that it is free when the rename is undone.
 */
function tellApart(
    held: ReadonlyMap<Edition, Group>,
    groupless: Edition[],
    collectorNamed: Edition[],
): void {
    const taken = (edition: Edition, derived: Iterable<Edition>) =>
        new Set([
            ...collectorNamed
                .filter((other) => other !== edition)
                .map((other) => editionNameKey(editionDisplayName(other))),
            ...[...derived]
                .filter((other) => other !== edition)
                .map((other) => editionNameKey(other.name)),
        ]);
    for (const [edition, group] of held)
        edition.name = nameApartFrom(group, taken(edition, held.keys()));
    const settled = [...held.keys()];
    for (const edition of groupless.toSorted((a, b) =>
        a.id.localeCompare(b.id),
    )) {
        const names = taken(edition, settled);
        const { base, details } = splitName(edition.name);
        for (
            let number = 2;
            names.has(editionNameKey(edition.name));
            number += 1
        )
            edition.name = `${base} ${number}${details}`;
        settled.push(edition);
    }
}

/** Matches the Album's derived Editions that no Release, Copy or wish uses. */
const unusedEditions = `album_id = ? and kind <> 'collector'
    and not exists (select 1 from catalog_releases where edition_id = editions.id)
    and not exists (select 1 from copies where edition_id = editions.id)
    and not exists (select 1 from wishlist_selections where edition_id = editions.id)`;

/**
 * The IDs of the Album's derived Editions that no Release, Copy or wish uses,
 * which no view shows. They are kept for their rename or for a move that
 * waits for its Release, or their last Copy or wish was removed and the next
 * derivation removes them. Reads the database, so changes must be flushed
 * first.
 */
export async function hiddenEditionIds(
    em: EntityManager,
    albumId: string,
): Promise<Set<string>> {
    const rows = await em.execute<{ id: string }[]>(
        `select id from editions where ${unusedEditions}`,
        [albumId],
    );
    return new Set(rows.map(({ id }) => id));
}

/**
 * Removes the Album's derived Editions that no Release, Copy or wish uses,
 * except those with a correction, which wait for their Releases to come back:
 * renamed ones, and ones the collector moved a Release into that is in another
 * Album now. Removing one would remove the move with it.
 *
 * One statement both checks and deletes, so an Edition that another request
 * saves a Copy or wish to in the meantime is kept. It reads the database, so
 * changes must be flushed first.
 */
async function removeUnusedEditions(
    em: WriteEntityManager,
    albumId: string,
): Promise<void> {
    await em.execute(
        `delete from editions where ${unusedEditions} and corrected_name is null
            and not exists (select 1 from release_moves where edition_id = editions.id)`,
        [albumId],
        'run',
    );
}

/**
 * Derives the Album's Editions from its stored Releases (ADR 0005). Each
 * group keeps the identity of the stored Edition it shares the most
 * Releases with; a group without one creates an Edition.
 *
 * The collector's Release moves are applied after that and win (ADR 0002); a
 * move to the Edition the Release is derived into is removed, as it corrects
 * nothing. Renames are kept on the Edition apart from its derived name, and
 * play a part only in telling names apart: a derived name never matches a
 * name the collector gave another Edition that is shown. A collector-made
 * Edition is never matched, renamed or removed here; it holds only the
 * Releases moved into it.
 *
 * Copies and wishes naming a Release follow it to its Edition, and stay where
 * they are when the Album no longer has the Release. A whole-Edition Copy or
 * wish of the Standard or Unknown edition follows that kind to the Edition
 * whose group has it now. An Album wish names no Edition, so it stays as it is
 * and keeps no Edition in use.
 *
 * A derived Edition left without Releases is kept while a Copy or wish
 * references it, it has a rename, or a move into it waits for a Release that
 * is in another Album now, and removed otherwise. A derived Edition that
 * keeps only Releases moved into it has no group of its own, so its derived
 * name, kind and track count stay those of the group it last held; deriving
 * them from the moved Releases would let corrections drive derivation. A later
 * group takes it again by the identity rules. No two Editions that are shown
 * have the same name.
 *
 * Runs on Release discovery, catalog refresh and correction changes, and when
 * a save shows a hidden Edition again, never on render.
 *
 * `undoneMove` is the Release whose move was just undone: its stored Edition
 * is still the one it was moved to, so it does not count for matching.
 */
export async function deriveEditions(
    em: WriteEntityManager,
    album: InferEntity<typeof AlbumEntity>,
    undoneMove?: string,
): Promise<void> {
    // An Album reached through a Release may only have its ID so far.
    const { title } = await em.findOneOrFail(AlbumEntity, { id: album.id });
    const releases = await em.find(CatalogReleaseEntity, { album });
    const stored = await em.find(EditionEntity, { album });
    const moves = new Map(
        (await em.find(ReleaseMoveEntity, { edition: { album } })).map(
            (move) => [move.release.id, move],
        ),
    );
    const copies = await em.find(CopyEntity, { album });
    const wishes = await em.find(WishlistSelectionEntity, {
        album,
        edition: { $ne: null },
    });
    const entries = [...copies, ...wishes];
    const groups = groupReleases(releases, trackCountOf, title);
    // Collector-made Editions are corrections: no group takes their
    // identity, and they are kept until the collector deletes them.
    const derived = stored.filter((edition) => edition.kind !== 'collector');
    const matched = matchStoredEditions(
        groups,
        derived,
        releases,
        new Set([...moves.keys(), ...(undoneMove ? [undoneMove] : [])]),
        new Set(
            [
                ...moves.values(),
                ...entries.filter((entry) => entry.release),
            ].map(({ edition }) => edition?.id),
        ),
        title,
    );
    // What a whole-Edition Copy or wish means is the kind its Edition had.
    const previousKinds = new Map(
        stored.map((edition) => [edition.id, edition.kind]),
    );
    const held = new Map<Edition, Group>();
    for (const group of groups) {
        let edition = matched.get(group);
        const kept = group.releases.filter(
            (release) =>
                !moves.has(release.id) ||
                (edition !== undefined &&
                    moves.get(release.id)!.edition.id === edition.id),
        );
        // Every Release of this group was moved elsewhere.
        if (!edition && kept.length === 0) continue;
        if (!edition) {
            edition = em.create(EditionEntity, {
                id: randomUUID(),
                album,
                kind: group.kind,
                name: renderName(group.parts),
                trackCount: group.trackCount,
            });
        }
        edition.kind = group.kind;
        edition.name = renderName(group.parts);
        edition.trackCount = group.trackCount;
        held.set(edition, group);
        for (const release of kept) {
            release.edition = edition;
            const move = moves.get(release.id);
            if (move) {
                em.remove(move);
                moves.delete(release.id);
            }
        }
    }
    const byId = new Map(releases.map((release) => [release.id, release]));
    for (const move of moves.values()) {
        const release = byId.get(move.release.id);
        if (release) release.edition = move.edition;
    }
    album.catalogFormats = [
        ...new Set(
            releases
                .filter((release) => release.edition?.kind === 'standard')
                .flatMap((release) => release.formats),
        ),
    ];

    const releaseEditions = new Map(
        releases.map((release) => [release.id, release.edition]),
    );
    const kindHolders = new Map(
        [...held]
            .filter(([, { kind }]) => kind === 'standard' || kind === 'unknown')
            .map(([edition, { kind }]) => [kind, edition]),
    );
    for (const entry of entries) {
        const kind = entry.edition && previousKinds.get(entry.edition.id);
        const edition = entry.release
            ? releaseEditions.get(entry.release.id)
            : kind && kindHolders.get(kind);
        if (edition) entry.edition = edition;
    }
    joinWishes(em, wishes);
    const used = new Set([
        ...releases.map((release) => release.edition?.id),
        ...entries.map((entry) => entry.edition?.id),
    ]);
    // A hidden Edition's rename does not count until the Edition is used again.
    tellApart(
        new Map([...held].filter(([edition]) => used.has(edition.id))),
        derived.filter((edition) => !held.has(edition) && used.has(edition.id)),
        stored.filter(
            (edition) =>
                edition.kind === 'collector' ||
                (edition.correctedName != null && used.has(edition.id)),
        ),
    );
    await em.flush();
    await removeUnusedEditions(em, album.id);
}
