import { Migration } from '@mikro-orm/migrations';

const ownedFormats = `('vinyl', 'cd', 'digital', 'cassette')`;
const uuid = `lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))`;

function ownedFormat(path: string): string {
    return `case when json_extract(${path}) in ${ownedFormats} then json_extract(${path}) end`;
}

function withoutDiscogsValues(column: string): string {
    return `coalesce((select json_group_object(\`key\`, case when json_type(\`value\`) = 'object' then json(json_remove(\`value\`, '$.discogs')) else \`value\` end) from json_each(${column}) where case when json_type(\`value\`) = 'object' then json_remove(\`value\`, '$.discogs') <> '{}' else 1 end), '{}')`;
}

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
        // An Edition has at most one Wishlist selection without a Release.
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
        for (const table of ['saved_albums', 'catalog_releases'])
            this.addSql(`
                update \`${table}\` set
                    \`source_ids\` = json_remove(\`source_ids\`, '$.discogs'),
                    \`metadata_values\` = ${withoutDiscogsValues('`metadata_values`')}
                where json_extract(\`source_ids\`, '$.discogs') is not null
                    or exists (
                        select 1 from json_each(\`metadata_values\`)
                        where case when json_type(\`value\`) = 'object' then json_extract(\`value\`, '$.discogs') end is not null
                    );
            `);
    }

    override down(): void {
        // Removed Discogs data cannot be restored.
    }
}
