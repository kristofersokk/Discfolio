import { Migration } from '@mikro-orm/migrations';

export class Migration006CacheArtwork extends Migration {
    override name = '006-cache-artwork';

    override up(): void {
        this.addSql(`
            create table \`cached_artwork\` (
                \`album_id\` text not null,
                \`source\` text not null,
                \`content_type\` text not null,
                \`data\` text not null,
                primary key (\`album_id\`, \`source\`),
                foreign key (\`album_id\`) references \`saved_albums\` (\`id\`) on update cascade on delete cascade
            );
        `);
    }

    override down(): void {
        this.addSql('drop table `cached_artwork`;');
    }
}
