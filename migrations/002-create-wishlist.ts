import { Migration } from '@mikro-orm/migrations';

export class Migration002CreateWishlist extends Migration {
    override name = '002-create-wishlist';

    override up(): void {
        this.addSql(
            `create table \`wishlist_entries\` (\`album_id\` text not null primary key, \`formats\` json not null check (json_valid(\`formats\`) and json_type(\`formats\`) = 'array'), constraint \`wishlist_entries_album_id_foreign\` foreign key (\`album_id\`) references \`saved_albums\` (\`id\`) on update cascade on delete cascade);`,
        );
    }

    override down(): void {
        this.addSql(`drop table if exists \`wishlist_entries\`;`);
    }
}
