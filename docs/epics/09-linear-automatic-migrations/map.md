# 09: Linear automatic migrations — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- Startup migration (03) does not depend on the squash and can run alongside
  01 and 02; it must work with whatever migrations exist.

## Issue order

| Ticket                                                                                                                     | Blocked by | Status          |
| -------------------------------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| [01: Remove the Edition-first collection reset](./issues/01-remove-the-edition-first-collection-reset.md)                  | None       | ready-for-agent |
| [02: Squash migrations into one baseline](./issues/02-squash-migrations-into-one-baseline.md)                              | 01         | ready-for-agent |
| [03: Apply pending migrations on startup, with a backup](./issues/03-apply-pending-migrations-on-startup-with-a-backup.md) | None       | ready-for-agent |
