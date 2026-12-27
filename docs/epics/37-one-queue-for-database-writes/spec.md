# 37: One queue for database writes

Status: ready-for-agent

## Problem Statement

Two requests that write to the database at almost the same moment can fail with "database is locked". Every request opens its own connection, and transactions start with a plain `begin`. better-sqlite3 waits for a lock synchronously, which blocks the event loop, so the transaction it waits for cannot finish. Two saves, or a rename and a save, started together lose one of the two after about 50 ms. A discovery or refresh and a save started together freeze the whole server for about 5.6 seconds, and then the discovery or refresh fails.

## Solution

All database writes of the running app go through one queue in the process, so that one write unit runs at a time and the next one starts when it ends. Reads stay outside the queue.

## User Stories

1. As the user, I want two saves made at the same moment to both succeed, so that I never have to repeat one.
2. As the user, I want to save while an Album's Releases are being discovered or refreshed, so that neither my save nor the refresh fails.
3. As the user, I want the app to keep answering while data is being written, so that it never freezes for seconds.

## Implementation Decisions

- One shared helper runs one write unit at a time, in the order the units arrive. A unit is a transaction or a single writing statement (`upsert`, `insert`, `nativeUpdate`, `nativeDelete`), and every write in `src/` that the running app can make goes through it. Queueing only the transactions does not work: the single statements then still collide with them.
- The queue lives on `globalThis`, because Next.js may bundle the module more than once.
- A unit that fails passes its error to its caller and does not stop the queue.
- A unit started inside another unit would wait forever. The helper detects nesting with `AsyncLocalStorage`; the ticket decides whether it throws a clear error or runs the inner unit as part of the outer one.
- No network call runs inside a unit.
- A lint rule, or a single access point that is the only way to write, keeps a later write from skipping the queue.
- Startup migrations and demo seeding run before the app answers requests, so they may stay outside the queue. The ticket confirms this.
- The journal mode and the schema stay as they are. WAL with `begin immediate` was tried and still failed.

## Testing Decisions

- Test through the app's exported functions with a temporary database and a fake catalog: start pairs of writes in the same tick and expect both to succeed. The pairs are save and save on different Albums, rename and save, discovery and save, and refresh and save, in either order. They fail today, which the ticket's Answer records.
- Test the helper alone for order, for a unit that fails, and for nesting.
- Assert results, not durations, apart from the test's own time limit.

## Out of Scope

- A second process that writes to the same database.
- Sharing one connection between requests.
- Refusing a save from an out-of-date Edition dialog ([24/19](../24-catalog-and-edition-correctness/issues/19-refuse-a-save-from-an-out-of-date-edition-dialog.md)).

## Further Notes

- Decided by the user on 2026-12-27, from the review of epic 24. Replaces follow-up [24/15](../24-catalog-and-edition-correctness/issues/15-keep-a-save-from-failing-on-a-locked-database.md), whose comments hold the measurements; it was resolved when this epic was written.
- In the review's prototype, 15 rounds of discovery, refresh and two saves gave 60 of 60 successes in 2.5 seconds, with a longest wait of 11 ms.
