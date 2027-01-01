import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { CatalogError } from '@/catalog/catalog-error';
import { browseReleases } from '@/catalog/musicbrainz-releases';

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
): Promise<{
    outcome: unknown;
    elapsed: number;
    urls: URL[];
    times: number[];
}> {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
    const queue = globalThis.discfolioMusicBrainzQueue;
    assert.ok(queue);
    queue.nextRequestAt = requestInterval;
    const urls: URL[] = [];
    const times: number[] = [];
    t.mock.method(globalThis, 'fetch', (url: URL) => {
        urls.push(url);
        times.push(Date.now());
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
    return { outcome: await result, elapsed, urls, times };
}

const emptyPage = { releases: [], nextOffset: null, incomplete: false };

const page = () =>
    after(slowestPage, () =>
        Response.json({ 'release-count': 0, releases: [] }),
    );

const busy = (delay: number, headers: Record<string, string> = {}) =>
    after(delay, () => new Response('{}', { status: 503, headers }));

/** The time from each busy answer, sent `delay` after its try, to the next try. */
function waits(times: number[], delay: number): number[] {
    return times
        .slice(1)
        .map((time, index) => time - (times[index] ?? 0) - delay);
}

test('a bounded Release browse outlasts its turn, four slow busy answers and the slowest page', async (t) => {
    const { outcome, elapsed, urls, times } = await browseOnFakeClock(
        t,
        (attempt) => (attempt < 5 ? busy(slowestPage) : page()),
    );
    assert.deepEqual(outcome, emptyPage);
    assert.equal(urls[0]?.searchParams.get('limit'), '100');
    assert.deepEqual(waits(times, slowestPage), [1_000, 1_500, 2_250, 3_400]);
    assert.ok(elapsed < 14_000, `took ${elapsed} ms`);
});

test('a Release browse gives up after five busy answers', async (t) => {
    const { outcome, elapsed, times } = await browseOnFakeClock(t, () =>
        busy(50),
    );
    assert.ok(outcome instanceof CatalogError);
    assert.match(outcome.message, /busy or rate-limiting/u);
    assert.equal(times.length, 5);
    // The next request waits only its usual turn, so that it has room for all
    // of its own tries.
    assert.equal(
        globalThis.discfolioMusicBrainzQueue?.nextRequestAt,
        elapsed + requestInterval,
    );
});

test('a busy answer is retried after its Retry-After only when that is longer', async (t) => {
    const asked = ['3', '1'];
    const { outcome, times } = await browseOnFakeClock(t, (attempt) => {
        const seconds = asked[attempt - 1];
        return seconds ? busy(50, { 'Retry-After': seconds }) : page();
    });
    assert.deepEqual(outcome, emptyPage);
    assert.deepEqual(waits(times, 50), [3_000, 1_500]);
});

test('a Retry-After above the longest wait gives up at once', async (t) => {
    const { outcome, times } = await browseOnFakeClock(t, () =>
        busy(50, { 'Retry-After': '31' }),
    );
    assert.ok(outcome instanceof CatalogError);
    assert.match(outcome.message, /busy or rate-limiting/u);
    assert.equal(times.length, 1);
});

test('a bounded Release browse gives up after 14 seconds', async (t) => {
    const { outcome, elapsed } = await browseOnFakeClock(t, () =>
        after(20_000, () => new Response('{}')),
    );
    assert.ok(outcome instanceof CatalogError);
    assert.match(outcome.message, /timed out/u);
    assert.equal(elapsed, 14_000);
});
