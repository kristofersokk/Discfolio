import { Migration } from '@mikro-orm/migrations';

export class Migration016CacheArtistImages extends Migration {
    override name = '016-cache-artist-images';

    override up(): void {
        this.addSql(
            'create table `cached_artist_images` (`artist_id` text primary key, `content_type` text not null, `data` text not null, `credit` text not null, `license` text not null, `license_url` text not null, `source_url` text not null);',
        );
    }

    override down(): void {
        this.addSql('drop table `cached_artist_images`;');
    }
}
