import { Migration } from '@mikro-orm/migrations';

// The Discfolio schema in one migration. Until the first tagged release it
// is edited in place instead of followed by new migrations; see
// docs/database.md.
//
// MikroORM reads the checks back from this SQL, and only in this form: the
// first `constraint` of a table follows the comma on the same line, and a
// check has no space after a comma.
export class Migration001CreateSchema extends Migration {
    override name = '001-create-schema';

    override up(): void {
        this.addSql(
            `create table \`saved_albums\` (
                \`id\` text not null primary key,
                \`title\` text not null,
                \`artist\` text not null,
                \`year\` text null,
                \`credits\` json not null,
                \`catalog_formats\` json not null default '[]',
                \`metadata_values\` json not null default '{}',
                \`source_ids\` json not null default '{}'
            );`,
        );
        this.addSql(
            `create table \`catalog_releases\` (
                \`id\` text primary key not null,
                \`album_id\` text not null,
                \`title\` text not null,
                \`status\` text null,
                \`date\` text null,
                \`country\` text null,
                \`formats\` json not null,
                \`uncertain\` integer not null default 1,
                \`edition_id\` text null,
                \`metadata_values\` json not null default '{}',
                \`source_ids\` json not null default '{}',
                \`vinyl_sizes\` json not null default '[]',
                \`vinyl_count\` integer null,
                \`lp_count\` integer null,
                \`media_known\` integer not null default 0,
                \`classifications\` json not null default '[]',
                \`discs\` json null,
                \`track_count\` integer null,
                \`tracklist_fingerprint\` json null,
                \`packaging\` text null,
                \`disambiguation\` text null,
                \`barcode\` text null,
                \`labels\` json null,
                \`release_events\` json null,
                \`quality\` text null,
                foreign key (\`album_id\`) references \`saved_albums\` (\`id\`) on update cascade on delete cascade,
                foreign key (\`edition_id\`) references \`editions\` (\`id\`) on update cascade on delete set null
            );`,
        );
        this.addSql(
            `create index \`catalog_releases_album_id_index\` on \`catalog_releases\` (\`album_id\`);`,
        );
        this.addSql(
            `create index \`catalog_releases_edition_id_index\` on \`catalog_releases\` (\`edition_id\`);`,
        );
        this.addSql(
            `create table \`cached_artwork\` (
                \`source\` text not null primary key,
                \`content_type\` text not null,
                \`data\` text not null
            );`,
        );
        this.addSql(
            `create table \`saved_album_eligibility\` (
                \`album_id\` text not null primary key,
                \`eligible\` integer not null,
                foreign key (\`album_id\`) references \`saved_albums\` (\`id\`) on update cascade on delete cascade
            );`,
        );
        this.addSql(
            `create table \`album_refresh_progress\` (
                \`album_id\` text not null primary key,
                \`token\` text not null,
                foreign key (\`album_id\`) references \`saved_albums\` (\`id\`) on update cascade on delete cascade
            );`,
        );
        this.addSql(
            `create table \`editions\` (
                \`id\` text not null primary key,
                \`album_id\` text not null,
                \`kind\` text not null,
                \`name\` text not null,
                \`track_count\` integer null,
                \`corrected_name\` text null, constraint \`editions_kind_check\` check (\`kind\` in ('standard','named','collector','expanded','unknown')),
                foreign key (\`album_id\`) references \`saved_albums\` (\`id\`) on update cascade on delete cascade
            );`,
        );
        this.addSql(
            `create index \`editions_album_id_index\` on \`editions\` (\`album_id\`);`,
        );
        this.addSql(
            `create table \`release_moves\` (
                \`release_id\` text not null primary key,
                \`edition_id\` text not null,
                foreign key (\`release_id\`) references \`catalog_releases\` (\`id\`) on update cascade on delete cascade,
                foreign key (\`edition_id\`) references \`editions\` (\`id\`) on update cascade on delete cascade
            );`,
        );
        this.addSql(
            `create index \`release_moves_edition_id_index\` on \`release_moves\` (\`edition_id\`);`,
        );
        this.addSql(
            `create table \`copies\` (
                \`id\` text not null primary key,
                \`album_id\` text not null,
                \`edition_id\` text not null,
                \`release_id\` text null,
                \`format\` text null,
                \`date_added\` text null, constraint \`copies_format_check\` check (\`format\` is null or \`format\` in ('vinyl','cd','digital','cassette')),
                constraint \`copies_release_without_format_check\` check (\`release_id\` is null or \`format\` is null),
                constraint \`copies_release_or_format_check\` check (\`release_id\` is not null or \`format\` is not null),
                foreign key (\`album_id\`) references \`saved_albums\` (\`id\`) on update cascade on delete cascade,
                foreign key (\`edition_id\`) references \`editions\` (\`id\`) on update cascade on delete restrict,
                foreign key (\`release_id\`) references \`catalog_releases\` (\`id\`) on update cascade on delete restrict
            );`,
        );
        this.addSql(
            `create index \`copies_album_id_index\` on \`copies\` (\`album_id\`);`,
        );
        this.addSql(
            `create index \`copies_edition_id_index\` on \`copies\` (\`edition_id\`);`,
        );
        this.addSql(
            `create index \`copies_release_id_index\` on \`copies\` (\`release_id\`);`,
        );
        this.addSql(
            `create table \`wishlist_selections\` (
                \`id\` text not null primary key,
                \`album_id\` text not null,
                \`edition_id\` text null,
                \`release_id\` text null,
                \`formats\` json not null,
                \`date_added\` text null, constraint \`wishlist_selections_formats_check\` check (json_valid(\`formats\`) and json_type(\`formats\`) = 'array'),
                constraint \`wishlist_selections_release_with_edition_check\` check (\`release_id\` is null or \`edition_id\` is not null),
                foreign key (\`album_id\`) references \`saved_albums\` (\`id\`) on update cascade on delete cascade,
                foreign key (\`edition_id\`) references \`editions\` (\`id\`) on update cascade on delete restrict,
                foreign key (\`release_id\`) references \`catalog_releases\` (\`id\`) on update cascade on delete restrict
            );`,
        );
        this.addSql(
            `create index \`wishlist_selections_album_id_index\` on \`wishlist_selections\` (\`album_id\`);`,
        );
        this.addSql(
            `create unique index \`wishlist_selections_album_wish_unique\` on \`wishlist_selections\` (\`album_id\`) where \`edition_id\` is null;`,
        );
        this.addSql(
            `create index \`wishlist_selections_edition_id_index\` on \`wishlist_selections\` (\`edition_id\`);`,
        );
        this.addSql(
            `create index \`wishlist_selections_release_id_index\` on \`wishlist_selections\` (\`release_id\`);`,
        );
        this.addSql(
            `create table \`release_discovery\` (
                \`album_id\` text not null primary key,
                \`completed_at\` text null,
                \`token\` text null,
                \`next_offset\` integer null,
                \`incomplete\` integer not null default 0,
                foreign key (\`album_id\`) references \`saved_albums\` (\`id\`) on update cascade on delete cascade
            );`,
        );
        this.addSql(
            `create table \`catalog_search_cache\` (
                \`id\` text not null primary key,
                \`kind\` text not null,
                \`query_hash\` text not null,
                \`offset\` integer not null,
                \`page\` json not null,
                \`completed_at\` text not null
            );`,
        );
        this.addSql(
            `create index \`catalog_search_cache_completed_at_index\` on \`catalog_search_cache\` (\`completed_at\`);`,
        );
        this.addSql(
            `create table \`cached_artist_images\` (
                \`artist_id\` text not null primary key,
                \`content_type\` text not null,
                \`data\` text not null,
                \`credit\` text null,
                \`license\` text not null,
                \`license_url\` text null,
                \`source_url\` text not null
            );`,
        );
        this.addSql(
            `create table \`artists_without_image\` (
                \`artist_id\` text not null primary key,
                \`due\` integer not null
            );`,
        );
        this.addSql(
            `create table \`artist_descriptions\` (
                \`artist_id\` text not null primary key,
                \`text\` text null,
                \`title\` text null,
                \`url\` text null,
                \`due\` integer not null
            );`,
        );
        this.addSql(
            `create table \`artist_discographies\` (
                \`artist_id\` text not null primary key,
                \`name\` text not null,
                \`disambiguation\` text null,
                \`type\` text null,
                \`country\` text null,
                \`albums\` json not null,
                \`ineligible_ids\` json not null,
                \`pseudo_only_ids\` json not null,
                \`lost_albums\` integer not null,
                \`completed_at\` text not null
            );`,
        );
    }

    override down(): void {
        this.addSql('drop table `artist_discographies`;');
        this.addSql('drop table `artist_descriptions`;');
        this.addSql('drop table `artists_without_image`;');
        this.addSql('drop table `cached_artist_images`;');
        this.addSql('drop table `catalog_search_cache`;');
        this.addSql('drop table `release_discovery`;');
        this.addSql('drop table `wishlist_selections`;');
        this.addSql('drop table `copies`;');
        this.addSql('drop table `release_moves`;');
        this.addSql('drop table `editions`;');
        this.addSql('drop table `album_refresh_progress`;');
        this.addSql('drop table `saved_album_eligibility`;');
        this.addSql('drop table `cached_artwork`;');
        this.addSql('drop table `catalog_releases`;');
        this.addSql('drop table `saved_albums`;');
    }
}
