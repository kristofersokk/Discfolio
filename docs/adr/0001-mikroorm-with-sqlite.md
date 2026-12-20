# MikroORM with SQLite and decorator-free entities

Accepted 2026-12-14. Discfolio stores its collection in SQLite through MikroORM's
`better-sqlite3` driver, with decorator-free `defineEntity` schemas, repositories
and reviewed migrations. We wanted a SQLite schema and DAO-style data access that
works with Next.js standalone output. The cost is a native SQLite dependency and
MikroORM's unit-of-work model, so standalone deployment must be tested whenever
persistence changes. The alternatives are compared in
[TypeORM vs MikroORM](../research/typeorm-vs-mikroorm.md) and
[SQLite options](../research/sqlite-options.md).
