import { Migration } from '@mikro-orm/migrations';

export class Migration004AddFormatEvidence extends Migration {
    override name = '004-add-format-evidence';

    override up(): void | Promise<void> {
        this.addSql(
            `alter table \`saved_albums\` add column \`user_formats\` json not null default '[]';`,
        );

        this.addSql(
            `alter table \`named_editions\` add column \`user_formats\` json not null default '[]';`,
        );
    }

    override down(): void | Promise<void> {
        this.addSql(
            `alter table \`named_editions\` drop column \`user_formats\`;`,
        );

        this.addSql(
            `alter table \`saved_albums\` drop column \`user_formats\`;`,
        );
    }
}
