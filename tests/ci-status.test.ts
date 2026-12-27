import assert from 'node:assert/strict';
import { test } from 'node:test';

const { githubRepository, reportCi } = (await import(
    new URL('../scripts/ci-status.mjs', import.meta.url).href
)) as typeof import('../scripts/ci-status.mjs');

const sha = 'a'.repeat(40);
const link = 'https://github.com/owner/repo/actions/runs/7';
const minute = 60_000;

const run = (status: string, conclusion: string | null = null) => ({
    workflow_runs: [{ status, conclusion, html_url: link, check_suite_id: 70 }],
});
const noRun = { workflow_runs: [] };

type Answer = object | (() => Response | Promise<Response>);

/**
 * Reports on a stubbed API. `runs` are its answers about the run, the last one
 * repeating; `others` are its answers for paths that contain the key.
 */
async function report(runs: Answer[], others: Record<string, Answer> = {}) {
    const requests: { url: URL; headers: Headers }[] = [];
    const lines: string[] = [];
    let time = 0;
    let looks = 0;
    const passed = await reportCi({
        repository: 'owner/repo',
        sha,
        log: (line) => lines.push(line),
        now: () => time,
        sleep: async (ms) => {
            time += ms;
        },
        fetch: async (url, init) => {
            const request = new URL(url);
            requests.push({
                url: request,
                headers: new Headers(init?.headers),
            });
            const answer = request.pathname.endsWith('/runs')
                ? runs[Math.min(looks++, runs.length - 1)]
                : Object.entries(others).find(([part]) =>
                      request.pathname.includes(part),
                  )?.[1];
            assert.ok(answer, `unexpected request ${url}`);
            return typeof answer === 'function'
                ? answer()
                : Response.json(answer);
        },
    });
    return { passed, output: lines.join('\n'), requests, time };
}

test('a passed run is reported with its link', async () => {
    const { passed, output, requests, time } = await report([
        run('completed', 'success'),
    ]);

    assert.equal(passed, true);
    assert.match(output, /CI passed for aaaaaaaa/u);
    assert.ok(output.includes(link));
    assert.equal(time, 0);
    assert.equal(requests.length, 1);
    const [request] = requests;
    assert.equal(request?.url.origin, 'https://api.github.com');
    assert.equal(
        request?.url.pathname,
        '/repos/owner/repo/actions/workflows/ci.yml/runs',
    );
    assert.equal(request?.url.searchParams.get('head_sha'), sha);
    assert.equal(request?.url.searchParams.get('branch'), 'main');
    assert.equal(request?.url.searchParams.get('event'), 'push');
    assert.equal(request?.headers.get('authorization'), null);
});

test('a failed run is reported with the annotations of its failed jobs', async () => {
    const { passed, output, requests } = await report(
        [run('completed', 'failure')],
        {
            '/check-suites/70/check-runs': {
                check_runs: [
                    {
                        id: 1,
                        conclusion: 'success',
                        output: { annotations_count: 1 },
                    },
                    {
                        id: 2,
                        conclusion: 'failure',
                        output: { annotations_count: 3 },
                    },
                ],
            },
            '/check-runs/2/annotations': () =>
                Response.json([
                    {
                        path: '.github',
                        start_line: 1,
                        annotation_level: 'warning',
                        title: '',
                        message: 'An action is outdated',
                    },
                    {
                        path: 'tests/a.test.ts',
                        start_line: 4,
                        annotation_level: 'failure',
                        title: 'first fails',
                        message: 'Error: boom\n\u001b[31mmore',
                    },
                    {
                        path: '.github',
                        start_line: 42,
                        annotation_level: 'failure',
                        title: '',
                        message: 'Process completed with exit code 1.',
                    },
                ]),
        },
    );

    assert.equal(passed, false);
    assert.equal(
        output,
        [
            `CI failed for aaaaaaaa: ${link}`,
            '- first fails (tests/a.test.ts:4)',
            '    Error: boom',
            '    more',
            '- Process completed with exit code 1.',
            '- warning: An action is outdated',
        ].join('\n'),
    );
    assert.equal(requests.length, 3);
});

test('a failed run without annotations says where the cause is', async () => {
    const { passed, output } = await report([run('completed', 'timed_out')], {
        '/check-suites/70/check-runs': { check_runs: [] },
    });

    assert.equal(passed, false);
    assert.match(output, /CI failed for aaaaaaaa \(timed_out\)/u);
    assert.match(output, /no annotations.*signed in/u);
});

test('a run that is not there yet or still running is waited for', async () => {
    const { passed, output, requests } = await report([
        noRun,
        run('queued'),
        run('in_progress'),
        run('completed', 'success'),
    ]);

    assert.equal(passed, true);
    assert.equal(requests.length, 4);
    // The link is known before the run ends, and printed once.
    assert.match(output, /^wait .*actions\/runs\/7\nCI passed/u);
});

test('a commit without a run fails after a few minutes', async () => {
    const { passed, output, time } = await report([noRun]);

    assert.equal(passed, false);
    assert.match(output, /No CI run was found for aaaaaaaa/u);
    assert.ok(time >= 2 * minute && time <= 5 * minute);
});

test('a run that does not finish fails, within the hourly limit of requests', async () => {
    const { passed, output, requests, time } = await report([
        run('in_progress'),
    ]);

    assert.equal(passed, false);
    assert.match(output, /did not finish within 30 minutes/u);
    assert.ok(output.includes(link));
    assert.ok(time >= 30 * minute);
    assert.ok(requests.length <= 40, `${requests.length} requests`);
});

const limitReached = () =>
    Response.json(
        { message: 'API rate limit exceeded for 192.0.2.1.' },
        {
            status: 403,
            headers: {
                'x-ratelimit-remaining': '0',
                'x-ratelimit-reset': String(
                    Date.UTC(2026, 0, 1, 12, 30) / 1000,
                ),
            },
        },
    );

test('reaching the limit of requests is said, with when it ends', async () => {
    const { passed, output, requests } = await report([limitReached]);

    assert.equal(passed, false);
    assert.match(output, /limit of 60 requests an hour is reached/u);
    assert.match(output, /2026-01-01 12:30 UTC/u);
    // It names the machine's address.
    assert.doesNotMatch(output, /192\.0\.2\.1/u);
    assert.equal(requests.length, 1);
});

test('a failed run is still reported when its annotations hit the limit', async () => {
    const { passed, output } = await report([run('completed', 'failure')], {
        '/check-suites/': limitReached,
    });

    assert.equal(passed, false);
    assert.ok(output.startsWith(`CI failed for aaaaaaaa: ${link}\n`));
    assert.match(output, /limit of 60 requests an hour is reached/u);
});

test('a temporary limit is told apart from the hourly one', async () => {
    const { passed, output } = await report([
        () =>
            Response.json(
                {},
                { status: 429, headers: { 'retry-after': '90' } },
            ),
    ]);

    assert.equal(passed, false);
    assert.match(output, /again in 90 seconds/u);
    assert.doesNotMatch(output, /60 requests an hour/u);
});

test('a failed request is tried again, and three in a row are reported', async () => {
    const broken = () => new Response('oops', { status: 502 });
    const offline = () => Promise.reject(new TypeError('fetch failed'));

    const recovered = await report([
        broken,
        offline,
        run('completed', 'success'),
    ]);
    assert.equal(recovered.passed, true);

    const failed = await report([broken]);
    assert.equal(failed.passed, false);
    assert.equal(failed.requests.length, 3);
    assert.match(failed.output, /502/u);
});

test('an unknown repository or workflow is reported at once', async () => {
    const { passed, output, requests } = await report([
        () => new Response('{}', { status: 404 }),
    ]);

    assert.equal(passed, false);
    assert.equal(requests.length, 1);
    assert.match(output, /404/u);
});

test('the repository is read from the address of the remote', () => {
    for (const address of [
        'https://github.com/owner/some.repo',
        'https://github.com/owner/some.repo.git',
        'https://someone:secret@github.com/owner/some.repo.git',
        'git@github.com:owner/some.repo.git',
        'ssh://git@github.com/owner/some.repo.git',
    ])
        assert.equal(githubRepository(address), 'owner/some.repo');

    assert.throws(
        () => githubRepository('https://x:secret@example.com/owner/repo'),
        (error: Error) =>
            /not a repository on github\.com/u.test(error.message) &&
            !error.message.includes('secret'),
    );
});
