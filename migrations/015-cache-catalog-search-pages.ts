import { Migration } from '@mikro-orm/migrations';

export class Migration015CacheCatalogSearchPages extends Migration {
    override name = '015-cache-catalog-search-pages';

    override up(): void {
        this.addSql(
            `create table \`catalog_search_cache\` (\`id\` text primary key, \`kind\` text not null, \`query_hash\` text not null, \`offset\` integer not null, \`page\` json not null, \`completed_at\` text not null);`,
        );
        this.addSql(
            'create index `catalog_search_cache_completed_at_index` on `catalog_search_cache` (`completed_at`);',
        );
    }

    override down(): void {
        this.addSql('drop table `catalog_search_cache`;');
    }
}
