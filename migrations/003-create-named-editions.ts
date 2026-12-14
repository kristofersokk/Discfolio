import { Migration } from '@mikro-orm/migrations';

export class Migration003CreateNamedEditions extends Migration {
    override name = '003-create-named-editions';

    override up(): void | Promise<void> {
        this.addSql(
            `create table \`named_editions\` (\`id\` text not null primary key, \`album_id\` text not null, \`name\` text not null, \`normalized_name\` text not null, \`library_formats\` json null check (\`library_formats\` is null or (json_valid(\`library_formats\`) and json_type(\`library_formats\`) = 'array' and json_array_length(\`library_formats\`) > 0)), \`wishlist_formats\` json null check (\`wishlist_formats\` is null or (json_valid(\`wishlist_formats\`) and json_type(\`wishlist_formats\`) = 'array')), constraint \`named_editions_album_id_foreign\` foreign key (\`album_id\`) references \`saved_albums\` (\`id\`) on delete cascade);`,
        );
        this.addSql(
            `create index \`named_editions_album_id_index\` on \`named_editions\` (\`album_id\`);`,
        );
        this.addSql(
            `create unique index \`named_editions_album_id_normalized_name_unique\` on \`named_editions\` (\`album_id\`, \`normalized_name\`);`,
        );
    }

    override down(): void | Promise<void> {
        this.addSql(`drop table if exists \`named_editions\`;`);
    }
}
