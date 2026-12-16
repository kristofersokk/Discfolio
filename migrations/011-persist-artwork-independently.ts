import { Migration } from '@mikro-orm/migrations';

export class Migration011PersistArtworkIndependently extends Migration {
    override name = '011-persist-artwork-independently';

    override up(): void {
        this.addSql(`
            create table \`cached_artwork_new\` (
                \`source\` text not null primary key,
                \`content_type\` text not null,
                \`data\` text not null
            );
        `);
        this.addSql(`
            insert or ignore into \`cached_artwork_new\`
                (\`source\`, \`content_type\`, \`data\`)
            select \`source\`, \`content_type\`, \`data\`
            from \`cached_artwork\`
            order by \`album_id\`;
        `);
        this.addSql('drop table `cached_artwork`;');
        this.addSql(
            'alter table `cached_artwork_new` rename to `cached_artwork`;',
        );
    }

    override down(): void {
        throw new Error(
            'Artwork caches cannot be downgraded without losing unsaved artwork.',
        );
    }
}
