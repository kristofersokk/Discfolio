# 37: One queue for database writes — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- [01](./issues/01-queue-every-database-write.md): Every write goes through `queueWrite`, one transaction at a time; nesting throws, and a lint rule with a branded entity manager type keeps later writes in the queue

## Issue order

| Ticket                                                                      | Blocked by | Status   |
| --------------------------------------------------------------------------- | ---------- | -------- |
| [01: Queue every database write](./issues/01-queue-every-database-write.md) | None       | resolved |
