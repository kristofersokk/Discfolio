import { Migration } from '@mikro-orm/migrations';

export class Migration005CatalogReleases extends Migration {
    override name = '005-catalog-releases';

    override up(): void | Promise<void> {
        this.addSql(
            `alter table \`saved_albums\` add column \`catalog_formats\` json not null default '[]';`,
        );
        this.addSql(
            `alter table \`named_editions\` add column \`catalog_formats\` json not null default '[]';`,
        );
        this.addSql(`
            create table \`catalog_releases\` (
                \`id\` text primary key not null,
                \`album_id\` text not null,
                \`title\` text not null,
                \`status\` text null,
                \`date\` text null,
                \`country\` text null,
                \`formats\` json not null,
                \`uncertain\` integer not null default 1,
                \`edition_id\` text null,
                \`standard\` integer not null default 0,
                foreign key (\`album_id\`) references \`saved_albums\` (\`id\`) on update cascade on delete cascade
            );
        `);
        this.addSql(
            `create index \`catalog_releases_album_id_index\` on \`catalog_releases\` (\`album_id\`);`,
        );
    }

    override down(): void | Promise<void> {
        this.addSql(`drop table \`catalog_releases\`;`);
        this.addSql(
            `alter table \`named_editions\` drop column \`catalog_formats\`;`,
        );
        this.addSql(
            `alter table \`saved_albums\` drop column \`catalog_formats\`;`,
        );
    }
}
