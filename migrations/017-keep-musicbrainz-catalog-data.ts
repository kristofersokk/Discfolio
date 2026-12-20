import { Migration } from '@mikro-orm/migrations';

const ownedFormats = `('vinyl', 'cd', 'digital', 'cassette')`;
const uuid = `lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))`;

function ownedFormat(path: string): string {
    return `case when json_extract(${path}) in ${ownedFormats} then json_extract(${path}) end`;
}

function withoutDiscogsValues(column: string): string {
    return `coalesce((select json_group_object(\`key\`, case when \`type\` = 'object' then json(json_remove(\`value\`, '$.discogs')) else \`value\` end) from json_each(${column}) where \`key\` <> 'reconciliation' and case when \`type\` = 'object' then json_remove(\`value\`, '$.discogs') <> '{}' else 1 end), '{}')`;
}

// The app displays a field's value from the first of these origins that
// holds one (`getDisplayedMetadataEntry` in src/library/metadata.ts).
const displayOrder = ['user', 'unknown', 'musicbrainz', 'locally-inferred'];

/**
 * The column value for a field whose displayed value may have come from
 * Discogs: the remaining displayed value, else `empty`. Columns of fields
 * without a Discogs value are left alone.
 */
function recomputed(
    column: string,
    field: string,
    type: 'text' | 'array',
    empty: string,
): string {
    const values = displayOrder.map(
        (source) =>
            `case when json_type(\`metadata_values\`, '$.${field}."${source}"') = '${type}' then json_extract(\`metadata_values\`, '$.${field}."${source}"') end`,
    );
    return `case when json_type(\`metadata_values\`, '$.${field}.discogs') is null then \`${column}\` else coalesce(${values.join(', ')}, ${empty}) end`;
}

function catalogFormats(releases: string): string {
    return `coalesce((select json_group_array(\`value\`) from (
        select j.\`value\`, min(r.rowid * 1000 + j.\`key\`) as \`position\`
        from \`catalog_releases\` r, json_each(r.\`formats\`) j
        where ${releases}
        group by j.\`value\` order by \`position\`
    )), '[]')`;
}

const discogsDataFilter = `json_type(\`source_ids\`, '$.discogs') is not null
    or json_type(\`metadata_values\`, '$.reconciliation') is not null
    or exists (
        select 1 from json_each(\`metadata_values\`)
        where case when \`type\` = 'object' then json_type(\`value\`, '$.discogs') end is not null
    )`;

/**
 * MusicBrainz is the only catalog (ADR 0004). Copies and Wishlist selections
 * of Discogs-only Releases keep their Edition and Format without a specific
 * Release; then Discogs-only Releases and every stored Discogs ID and value
 * are removed.
 */
export class Migration017KeepMusicbrainzCatalogData extends Migration {
    override name = '017-keep-musicbrainz-catalog-data';

    override up(): void {
        this.addSql(`
            create temp table \`legacy_release_editions\` as
            select r.\`id\` as \`release_id\`, r.\`album_id\`,
                case when r.\`standard\` = 0 and n.\`id\` is not null then n.\`name\` end as \`name\`,
                case when r.\`standard\` = 0 and n.\`id\` is not null then n.\`normalized_name\` else '' end as \`normalized_name\`,
                coalesce(
                    ${ownedFormat("r.`formats`, '$[0]'")},
                    ${ownedFormat("r.`metadata_values`, '$.formats.user[0]'")},
                    ${ownedFormat("r.`metadata_values`, '$.formats.discogs[0]'")}
                ) as \`format\`
            from \`catalog_releases\` r
            left join \`named_editions\` n on n.\`id\` = r.\`edition_id\` and n.\`album_id\` = r.\`album_id\`
            where json_extract(r.\`source_ids\`, '$.musicbrainz') is null
                and json_extract(r.\`source_ids\`, '$.discogs') is not null;
        `);
        // Albums whose catalog Formats may include a Discogs value.
        this.addSql(`
            create temp table \`legacy_albums\` as
            select \`album_id\` from \`legacy_release_editions\`
            union
            select \`album_id\` from \`catalog_releases\` where ${discogsDataFilter};
        `);
        // Editions for selections that name none; an unassigned Release
        // falls back to the Standard edition.
        this.addSql(`
            insert into \`editions\` (\`id\`, \`album_id\`, \`name\`, \`normalized_name\`, \`is_standard\`)
            select ${uuid}, \`album_id\`, \`name\`, \`normalized_name\`, \`normalized_name\` = ''
            from (
                select distinct le.\`album_id\`, le.\`name\`, le.\`normalized_name\`
                from \`legacy_release_editions\` le
                where (
                    exists (select 1 from \`copies\` c where c.\`release_id\` = le.\`release_id\` and c.\`edition_id\` is null and le.\`format\` is not null)
                    or exists (select 1 from \`wishlist_selections\` w where w.\`release_id\` = le.\`release_id\` and w.\`edition_id\` is null)
                )
                and not exists (
                    select 1 from \`editions\` e
                    where e.\`album_id\` = le.\`album_id\` and e.\`normalized_name\` = le.\`normalized_name\`
                )
            );
        `);
        for (const table of ['copies', 'wishlist_selections'])
            this.addSql(`
                update \`${table}\` set \`edition_id\` = (
                    select e.\`id\` from \`legacy_release_editions\` le
                    join \`editions\` e on e.\`album_id\` = le.\`album_id\` and e.\`normalized_name\` = le.\`normalized_name\`
                    where le.\`release_id\` = \`${table}\`.\`release_id\`
                )
                where \`edition_id\` is null
                    and \`release_id\` in (select \`release_id\` from \`legacy_release_editions\`);
            `);
        this.addSql(`
            update \`copies\` set
                \`format\` = (select le.\`format\` from \`legacy_release_editions\` le where le.\`release_id\` = \`copies\`.\`release_id\`),
                \`release_id\` = null
            where \`release_id\` in (select \`release_id\` from \`legacy_release_editions\` where \`format\` is not null);
        `);
        // A Copy whose Format is known nowhere cannot be kept without its
        // Release: a Copy without a Release needs a Format.
        this.addSql(`
            delete from \`copies\`
            where \`release_id\` in (select \`release_id\` from \`legacy_release_editions\`);
        `);
        // An Edition has at most one Wishlist selection without a Release:
        // its existing one, else the first converted wish, keeps the union
        // of the merged wishes' Formats (\`[]\`, any Format, covers all).
        this.addSql(`
            update \`wishlist_selections\` set \`release_id\` = null
            where \`release_id\` in (select \`release_id\` from \`legacy_release_editions\`)
                and not exists (
                    select 1 from \`wishlist_selections\` w
                    where w.\`album_id\` = \`wishlist_selections\`.\`album_id\`
                        and w.\`edition_id\` = \`wishlist_selections\`.\`edition_id\`
                        and w.\`release_id\` is null
                )
                and \`id\` = (
                    select min(w.\`id\`) from \`wishlist_selections\` w
                    where w.\`album_id\` = \`wishlist_selections\`.\`album_id\`
                        and w.\`edition_id\` = \`wishlist_selections\`.\`edition_id\`
                        and w.\`release_id\` in (select \`release_id\` from \`legacy_release_editions\`)
                );
        `);
        this.addSql(`
            update \`wishlist_selections\` set \`formats\` = case
                when exists (
                    select 1 from \`wishlist_selections\` w
                    where w.\`album_id\` = \`wishlist_selections\`.\`album_id\`
                        and w.\`edition_id\` = \`wishlist_selections\`.\`edition_id\`
                        and (w.\`id\` = \`wishlist_selections\`.\`id\` or w.\`release_id\` in (select \`release_id\` from \`legacy_release_editions\`))
                        and json_array_length(w.\`formats\`) = 0
                ) then '[]'
                else (
                    select json_group_array(\`value\`) from (
                        select j.\`value\`, min((w.\`id\` <> \`wishlist_selections\`.\`id\`) * 1000000000 + w.rowid * 1000 + j.\`key\`) as \`position\`
                        from \`wishlist_selections\` w, json_each(w.\`formats\`) j
                        where w.\`album_id\` = \`wishlist_selections\`.\`album_id\`
                            and w.\`edition_id\` = \`wishlist_selections\`.\`edition_id\`
                            and (w.\`id\` = \`wishlist_selections\`.\`id\` or w.\`release_id\` in (select \`release_id\` from \`legacy_release_editions\`))
                        group by j.\`value\` order by \`position\`
                    )
                )
            end
            where \`release_id\` is null
                and exists (
                    select 1 from \`wishlist_selections\` w
                    where w.\`album_id\` = \`wishlist_selections\`.\`album_id\`
                        and w.\`edition_id\` = \`wishlist_selections\`.\`edition_id\`
                        and w.\`release_id\` in (select \`release_id\` from \`legacy_release_editions\`)
                );
        `);
        this.addSql(`
            delete from \`wishlist_selections\`
            where \`release_id\` in (select \`release_id\` from \`legacy_release_editions\`);
        `);
        this.addSql(`
            delete from \`cached_artwork\`
            where \`source\` in (select 'release:' || \`release_id\` from \`legacy_release_editions\`);
        `);
        this.addSql(`
            delete from \`catalog_releases\`
            where \`id\` in (select \`release_id\` from \`legacy_release_editions\`);
        `);
        this.addSql('drop table `legacy_release_editions`;');
        // Remove Discogs IDs and values and reconciliation entries. A column
        // whose field had a Discogs value is recomputed from the remaining
        // values; SQLite evaluates every assignment against the old row.
        this.addSql(`
            update \`saved_albums\` set
                \`title\` = ${recomputed('title', 'title', 'text', "''")},
                \`artist\` = ${recomputed('artist', 'artist', 'text', "''")},
                \`year\` = ${recomputed('year', 'year', 'text', 'null')},
                \`credits\` = ${recomputed('credits', 'credits', 'array', "'[]'")},
                \`source_ids\` = json_remove(\`source_ids\`, '$.discogs'),
                \`metadata_values\` = ${withoutDiscogsValues('`metadata_values`')}
            where ${discogsDataFilter};
        `);
        // Reconciliation set \`uncertain\` when either Release was uncertain;
        // the app derives it from a known status.
        const status = recomputed('status', 'status', 'text', 'null');
        this.addSql(`
            update \`catalog_releases\` set
                \`title\` = ${recomputed('title', 'title', 'text', "''")},
                \`status\` = ${status},
                \`date\` = ${recomputed('date', 'date', 'text', 'null')},
                \`country\` = ${recomputed('country', 'country', 'text', 'null')},
                \`formats\` = ${recomputed('formats', 'formats', 'array', "'[]'")},
                \`uncertain\` = case
                    when json_type(\`metadata_values\`, '$.reconciliation') is not null and (${status}) is not null
                    then (${status}) <> 'Official'
                    else \`uncertain\`
                end,
                \`source_ids\` = json_remove(\`source_ids\`, '$.discogs'),
                \`metadata_values\` = ${withoutDiscogsValues('`metadata_values`')}
            where ${discogsDataFilter};
        `);
        this.addSql(`
            update \`saved_albums\`
            set \`catalog_formats\` = ${catalogFormats('r.`album_id` = `saved_albums`.`id` and r.`standard` = 1')}
            where \`id\` in (select \`album_id\` from \`legacy_albums\`);
        `);
        this.addSql(`
            update \`named_editions\`
            set \`catalog_formats\` = ${catalogFormats('r.`edition_id` = `named_editions`.`id`')}
            where \`album_id\` in (select \`album_id\` from \`legacy_albums\`);
        `);
        this.addSql('drop table `legacy_albums`;');
    }

    override down(): void {
        // Removed Discogs data cannot be restored.
    }
}
