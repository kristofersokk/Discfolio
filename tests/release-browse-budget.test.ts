import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { browseReleases, CatalogError } from '@/catalog/musicbrainz';

const albumId = '00000000-0000-4000-8000-000000000001';
const requestInterval = 1_000;
/** The slowest page of 100 Releases measured for ticket 24/04, rounded up. */
const slowestPage = 620;

function after<T>(milliseconds: number, value: () => T): Promise<T> {
    return new Promise((resolve) =>
        setTimeout(() => resolve(value()), milliseconds),
    );
}

/** Starts a bounded browse that must first wait its turn after another request. */
async function browseOnFakeClock(
    t: TestContext,
    answer: (attempt: number) => Promise<Response>,
): Promise<{ outcome: unknown; elapsed: number; urls: URL[] }> {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
    const queue = globalThis.discfolioMusicBrainzQueue;
    assert.ok(queue);
    queue.nextRequestAt = requestInterval;
    const urls: URL[] = [];
    t.mock.method(globalThis, 'fetch', (url: URL) => {
        urls.push(url);
        return answer(urls.length);
    });
    let settled = false;
    const result = browseReleases(albumId, 0, true)
        .catch((error: unknown) => error)
        .finally(() => {
            settled = true;
        });
    let elapsed = 0;
    for (; elapsed <= 20_000; elapsed += 10) {
        await new Promise((resolve) => setImmediate(resolve));
        if (settled) break;
        t.mock.timers.tick(10);
    }
    assert.ok(settled, 'the browse ended');
    return { outcome: await result, elapsed, urls };
}

test('a bounded Release browse outlasts its turn, two busy answers and the slowest page', async (t) => {
    const { outcome, elapsed, urls } = await browseOnFakeClock(t, (attempt) =>
        attempt < 3
            ? after(50, () => new Response('{}', { status: 503 }))
            : after(slowestPage, () =>
                  Response.json({ 'release-count': 0, releases: [] }),
              ),
    );
    assert.deepEqual(outcome, {
        releases: [],
        nextOffset: null,
        incomplete: false,
    });
    assert.equal(urls.length, 3);
    assert.equal(urls[0]?.searchParams.get('limit'), '100');
    assert.ok(elapsed < 8_000, `took ${elapsed} ms`);
});

test('a bounded Release browse gives up after 8 seconds', async (t) => {
    const { outcome, elapsed } = await browseOnFakeClock(t, () =>
        after(10_000, () => new Response('{}')),
    );
    assert.ok(outcome instanceof CatalogError);
    assert.match(outcome.message, /timed out/u);
    assert.equal(elapsed, 8_000);
});
