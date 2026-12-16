import { Migration } from '@mikro-orm/migrations';

export class Migration009CreateEditionCollectionModel extends Migration {
    override name = '009-create-edition-collection-model';

    override up(): void {
        this.addSql('alter table `saved_albums` drop column `user_formats`;');
        this.addSql('alter table `named_editions` drop column `user_formats`;');
        this.addSql(`
            create table \`editions\` (
                \`id\` text not null primary key,
                \`album_id\` text not null,
                \`name\` text null,
                \`normalized_name\` text not null,
                \`is_standard\` integer not null default 0,
                check (
                    (\`is_standard\` = 1 and \`name\` is null and \`normalized_name\` = '')
                    or
                    (\`is_standard\` = 0 and \`name\` is not null and length(trim(\`name\`)) > 0 and length(trim(\`normalized_name\`)) > 0)
                ),
                foreign key (\`album_id\`) references \`saved_albums\` (\`id\`) on update cascade on delete cascade
            );
        `);
        this.addSql(
            'create index `editions_album_id_index` on `editions` (`album_id`);',
        );
        this.addSql(
            'create unique index `editions_album_id_normalized_name_unique` on `editions` (`album_id`, `normalized_name`);',
        );
        this.addSql(`
            create table \`copies\` (
                \`id\` text not null primary key,
                \`album_id\` text not null,
                \`edition_id\` text null,
                \`release_id\` text null,
                \`format\` text null,
                check (\`edition_id\` is not null or \`release_id\` is not null),
                check (\`format\` is null or \`format\` in ('vinyl', 'cd', 'digital', 'cassette')),
                check (\`release_id\` is null or \`format\` is null),
                check (\`release_id\` is not null or \`format\` is not null),
                foreign key (\`album_id\`) references \`saved_albums\` (\`id\`) on update cascade on delete cascade,
                foreign key (\`edition_id\`) references \`editions\` (\`id\`) on update cascade on delete restrict,
                foreign key (\`release_id\`) references \`catalog_releases\` (\`id\`) on update cascade on delete restrict
            );
        `);
        this.addSql(
            'create index `copies_album_id_index` on `copies` (`album_id`);',
        );
        this.addSql(
            'create index `copies_edition_id_index` on `copies` (`edition_id`);',
        );
        this.addSql(
            'create index `copies_release_id_index` on `copies` (`release_id`);',
        );
        this.addSql(`
            create table \`wishlist_selections\` (
                \`id\` text not null primary key,
                \`album_id\` text not null,
                \`edition_id\` text null,
                \`release_id\` text null,
                \`formats\` json not null,
                check (\`edition_id\` is not null or \`release_id\` is not null),
                check (json_valid(\`formats\`) and json_type(\`formats\`) = 'array'),
                foreign key (\`album_id\`) references \`saved_albums\` (\`id\`) on update cascade on delete cascade,
                foreign key (\`edition_id\`) references \`editions\` (\`id\`) on update cascade on delete restrict,
                foreign key (\`release_id\`) references \`catalog_releases\` (\`id\`) on update cascade on delete restrict
            );
        `);
        this.addSql(
            'create index `wishlist_selections_album_id_index` on `wishlist_selections` (`album_id`);',
        );
        this.addSql(
            'create index `wishlist_selections_edition_id_index` on `wishlist_selections` (`edition_id`);',
        );
        this.addSql(
            'create index `wishlist_selections_release_id_index` on `wishlist_selections` (`release_id`);',
        );
    }

    override down(): void {
        this.addSql('drop table if exists `wishlist_selections`;');
        this.addSql('drop table if exists `copies`;');
        this.addSql('drop table if exists `editions`;');
        this.addSql(
            "alter table `named_editions` add column `user_formats` json not null default '[]';",
        );
        this.addSql(
            "alter table `saved_albums` add column `user_formats` json not null default '[]';",
        );
    }
}
