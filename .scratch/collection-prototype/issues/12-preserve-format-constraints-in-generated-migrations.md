# 12: Preserve format constraints in generated migrations

**Status:** needs-triage

The Library, Wishlist and named-edition migrations define SQLite checks for
format arrays, but the entity metadata does not describe those checks. A schema
update dump proposes rebuilding these tables without them. Investigate how to
represent and preserve the constraints in generated migrations, including
existing databases, and test that later schema changes do not discard them.
