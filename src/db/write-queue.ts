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
 * the write, never inside it. A write queued inside another would wait for
 * itself forever and is refused with an error: pass the outer one's entity
 * manager on instead.
 */
export async function queueWrite<T>(
    orm: MikroORM,
    write: (em: WriteEntityManager) => Promise<T>,
): Promise<T> {
    const outer = queue.current.getStore();
    if (outer && !outer.ended)
        throw new Error(
            'A write was queued inside another queued write, which would wait forever. Use the entity manager of the outer write.',
        );
    const current: Write = { ended: false };
    const result = queue.tail.then(() =>
        queue.current.run(current, async () => {
            try {
                return await orm.em
                    .fork()
                    .transactional((em) => write(em as WriteEntityManager));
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
