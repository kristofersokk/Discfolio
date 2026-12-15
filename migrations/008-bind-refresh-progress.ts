import { Migration } from '@mikro-orm/migrations';

export class Migration008BindRefreshProgress extends Migration {
    override name = '008-bind-refresh-progress';

    override up(): void {
        this.addSql(`
            create table \`album_refresh_progress\` (
                \`album_id\` text not null primary key,
                \`token\` text not null,
                foreign key (\`album_id\`) references \`saved_albums\` (\`id\`) on update cascade on delete cascade
            );
        `);
    }

    override down(): void {
        this.addSql('drop table `album_refresh_progress`;');
    }
}
