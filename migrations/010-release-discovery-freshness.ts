import { Migration } from '@mikro-orm/migrations';

export class Migration010ReleaseDiscoveryFreshness extends Migration {
    override name = '010-release-discovery-freshness';

    override up(): void {
        this.addSql(`
            create table \`release_discovery\` (
                \`album_id\` text primary key not null,
                \`completed_at\` text null,
                \`token\` text null,
                \`next_offset\` integer null,
                \`incomplete\` integer not null default 0,
                foreign key (\`album_id\`) references \`saved_albums\` (\`id\`) on update cascade on delete cascade
            );
        `);
    }

    override down(): void {
        this.addSql('drop table `release_discovery`;');
    }
}
