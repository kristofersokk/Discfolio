import { Migration } from '@mikro-orm/migrations';

export class Migration001CreateLibrary extends Migration {
    override name = '001-create-library';

    override up(): void {
        this.addSql(
            `create table \`saved_albums\` (\`id\` text not null primary key, \`title\` text not null, \`artist\` text not null, \`year\` text null, \`credits\` json not null);`,
        );

        this.addSql(
            `create table \`standard_editions\` (\`album_id\` text not null primary key, \`formats\` json not null check (json_valid(\`formats\`) and json_type(\`formats\`) = 'array' and json_array_length(\`formats\`) > 0), constraint \`standard_editions_album_id_foreign\` foreign key (\`album_id\`) references \`saved_albums\` (\`id\`) on update cascade on delete cascade);`,
        );
    }

    override down(): void | Promise<void> {
        this.addSql(`drop table if exists \`standard_editions\`;`);
        this.addSql(`drop table if exists \`saved_albums\`;`);
    }
}
