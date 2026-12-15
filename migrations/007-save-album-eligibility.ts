import { Migration } from '@mikro-orm/migrations';

export class Migration007SaveAlbumEligibility extends Migration {
    override name = '007-save-album-eligibility';

    override up(): void {
        this.addSql(`
            create table \`saved_album_eligibility\` (
                \`album_id\` text not null primary key,
                \`eligible\` integer not null,
                foreign key (\`album_id\`) references \`saved_albums\` (\`id\`) on update cascade on delete cascade
            );
        `);
    }

    override down(): void {
        this.addSql('drop table `saved_album_eligibility`;');
    }
}
