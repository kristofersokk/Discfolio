import { AsyncLocalStorage } from 'node:async_hooks';
import type { EntityManager, MikroORM } from '@mikro-orm/sqlite';

type Write = { ended: boolean };
type WriteQueue = {
    /** Settles when the last write in the queue has ended. Never rejects. */
    tail: Promise<void>;
    /** The write that the current code runs in. */
    current: AsyncLocalStorage<Write>;
};

declare global {
    // Next.js may bundle this module more than once in the server process.
    var discfolioWriteQueue: WriteQueue | undefined;
}

const queue = (globalThis.discfolioWriteQueue ??= {
    tail: Promise.resolve(),
    current: new AsyncLocalStorage(),
});

/** Whether the current code runs in a queued write that has not ended. */
function isInQueuedWrite(): boolean {
    const write = queue.current.getStore();
    return write !== undefined && !write.ended;
}

/** Throws when code in a queued write opens the database (see `queueWrite`). */
export function refuseInQueuedWrite(): void {
    if (isInQueuedWrite())
        throw new Error(
            'The database was opened inside a queued write, which could wait for itself forever. Use the entity manager of the write.',
        );
}

declare const queued: unique symbol;

/**
 * The entity manager of a queued write. Only `queueWrite` makes one, so a
 * function that takes it can only run inside the queue. The lint rule
 * `discfolio/queued-writes` allows writing calls on nothing else.
 */
export type WriteEntityManager = EntityManager & { readonly [queued]: true };

/**
 * Runs the write in a transaction of its own, after every write that was
 * queued before it, and returns its result once it is committed. A write that
 * fails is rolled back and rejects; the next ones still run.
 *
 * All writes of the server process go through here. Each request has its own
 * connection, and better-sqlite3 blocks the event loop while it waits for
 * another connection's lock, so that the transaction it waits for cannot end.
 *
 * Every other write waits meanwhile, so read from the network before queueing
 * the write, never inside it. Inside it, read on its entity manager too, and
 * never call a function that opens the database: a read on another one may wait
 * for the connection that this write holds, and then no write runs again. A
 * write queued inside another would wait for itself forever. Both throw an
 * error: pass the outer write's entity manager on instead.
 */
export async function queueWrite<T>(
    orm: MikroORM,
    write: (em: WriteEntityManager) => Promise<T>,
): Promise<T> {
    if (isInQueuedWrite())
        throw new Error(
            'A write was queued inside another queued write, which would wait forever. Use the entity manager of the outer write.',
        );
    const current: Write = { ended: false };
    const result = queue.tail.then(() =>
        queue.current.run(current, async () => {
            // MikroORM makes every `fork()` in a transaction's async context,
            // of another ORM too, use that transaction's connection. Work
            // that outlives the write would reopen it, so the write runs
            // outside that context.
            const outsideTransaction = AsyncLocalStorage.snapshot();
            try {
                return await orm.em
                    .fork({ disableContextResolution: true })
                    .transactional((em) =>
                        outsideTransaction(write, em as WriteEntityManager),
                    );
            } finally {
                current.ended = true;
            }
        }),
    );
    queue.tail = result.then(
        () => {},
        () => {},
    );
    return result;
}
