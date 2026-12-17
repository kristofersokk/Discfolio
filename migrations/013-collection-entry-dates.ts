import { Migration } from '@mikro-orm/migrations';

export class Migration013CollectionEntryDates extends Migration {
    override name = '013-collection-entry-dates';

    override up(): void {
        this.addSql(
            'alter table `standard_editions` add column `date_added` text null;',
        );
        this.addSql(
            'alter table `wishlist_entries` add column `date_added` text null;',
        );
        this.addSql(
            'alter table `named_editions` add column `library_date_added` text null;',
        );
        this.addSql(
            'alter table `named_editions` add column `wishlist_date_added` text null;',
        );
        this.addSql('alter table `copies` add column `date_added` text null;');
        this.addSql(
            'alter table `wishlist_selections` add column `date_added` text null;',
        );
    }

    override down(): void {
        this.addSql(
            'alter table `wishlist_selections` drop column `date_added`;',
        );
        this.addSql('alter table `copies` drop column `date_added`;');
        this.addSql(
            'alter table `named_editions` drop column `wishlist_date_added`;',
        );
        this.addSql(
            'alter table `named_editions` drop column `library_date_added`;',
        );
        this.addSql('alter table `wishlist_entries` drop column `date_added`;');
        this.addSql(
            'alter table `standard_editions` drop column `date_added`;',
        );
    }
}
