import { Migration } from '@mikro-orm/migrations';

export class Migration012PreserveMetadataProvenance extends Migration {
    override name = '012-preserve-metadata-provenance';

    override up(): void {
        this.addSql(
            `alter table \`saved_albums\` add column \`metadata_values\` json not null default '{}';`,
        );
        this.addSql(
            `alter table \`saved_albums\` add column \`source_ids\` json not null default '{}';`,
        );
        this.addSql(
            `update \`saved_albums\` set \`metadata_values\` = json_object('title', json_object('unknown', \`title\`), 'artist', json_object('unknown', \`artist\`), 'year', json_object('unknown', \`year\`), 'credits', json_object('unknown', json(\`credits\`))), \`source_ids\` = json_object('musicbrainz', \`id\`);`,
        );
        this.addSql(
            `alter table \`catalog_releases\` add column \`metadata_values\` json not null default '{}';`,
        );
        this.addSql(
            `alter table \`catalog_releases\` add column \`source_ids\` json not null default '{}';`,
        );
        this.addSql(
            `update \`catalog_releases\` set \`metadata_values\` = json_object('title', json_object('unknown', \`title\`), 'status', json_object('unknown', \`status\`), 'date', json_object('unknown', \`date\`), 'country', json_object('unknown', \`country\`), 'formats', json_object('unknown', json(\`formats\`))), \`source_ids\` = json_object('musicbrainz', \`id\`);`,
        );
    }

    override down(): void {
        this.addSql(
            `alter table \`catalog_releases\` drop column \`source_ids\`;`,
        );
        this.addSql(
            `alter table \`catalog_releases\` drop column \`metadata_values\`;`,
        );
        this.addSql(`alter table \`saved_albums\` drop column \`source_ids\`;`);
        this.addSql(
            `alter table \`saved_albums\` drop column \`metadata_values\`;`,
        );
    }
}
