import { Migration } from '@mikro-orm/migrations';

export class Migration012ReleaseDetailMetadata extends Migration {
    override name = '012-release-detail-metadata';

    override up(): void {
        this.addSql(
            `alter table \`catalog_releases\` add column \`vinyl_sizes\` json not null default '[]';`,
        );
        this.addSql(
            'alter table `catalog_releases` add column `vinyl_count` integer null;',
        );
        this.addSql(
            'alter table `catalog_releases` add column `lp_count` integer null;',
        );
        this.addSql(
            'alter table `catalog_releases` add column `media_known` integer not null default 0;',
        );
        this.addSql(
            `alter table \`catalog_releases\` add column \`classifications\` json not null default '[]';`,
        );
    }

    override down(): void {
        this.addSql(
            'alter table `catalog_releases` drop column `classifications`;',
        );
        this.addSql(
            'alter table `catalog_releases` drop column `media_known`;',
        );
        this.addSql('alter table `catalog_releases` drop column `lp_count`;');
        this.addSql(
            'alter table `catalog_releases` drop column `vinyl_count`;',
        );
        this.addSql(
            'alter table `catalog_releases` drop column `vinyl_sizes`;',
        );
    }
}
