// Usage: npm run ci:status
// Waits for the CI run of the commit at origin/main and prints its result, its
// link and, when it failed, its annotations. Exits with an error unless the run
// passed. It reads the public GitHub API without credentials, which allows 60
// requests an hour for all programs of this internet address together, so it
// asks once a minute.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';

const API = 'https://api.github.com';
const API_VERSION = '2026-03-10';
const WORKFLOW = 'ci.yml';
const POLL_MS = 60_000;
const MOST_MINUTES = 30;
// GitHub creates the run within seconds of the push, but its answers can be a
// minute old.
const APPEAR_MS = 3 * 60_000;
const REQUEST_LIMIT_MS = 30_000;
const MOST_FAILED_REQUESTS = 3;

/** A failure that the next request would meet too. */
class LastingError extends Error {}

/**
 * The `owner/name` of a repository on GitHub, from the address of its remote.
 *
 * @param {string} address
 */
export function githubRepository(address) {
    const path =
        /^(?:https?:\/\/(?:[^@/]*@)?github\.com\/|(?:ssh:\/\/)?git@github\.com[:/])([^/]+\/[^/]+?)(?:\.git)?\/?$/u.exec(
            address,
        )?.[1];
    // The address may hold a password, so it is not printed.
    if (!path)
        throw new Error('The remote origin is not a repository on github.com.');
    return path;
}

/**
 * Why GitHub refused a request, when it was for making too many.
 *
 * @param {Response} response
 */
function limitMessage({ status, headers }) {
    if (status !== 403 && status !== 429) return undefined;
    if (headers.get('x-ratelimit-remaining') === '0') {
        const reset = Number(headers.get('x-ratelimit-reset'));
        const until = reset
            ? ` until ${new Date(reset * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC`
            : '';
        return `GitHub's limit of 60 requests an hour is reached${until}. Run npm run ci:status again after that.`;
    }
    const wait = headers.get('retry-after');
    if (wait || status === 429)
        return `GitHub refuses requests for now. Run npm run ci:status again in ${wait ?? 60} seconds.`;
    return undefined;
}

/**
 * Prints the result of the CI run of a commit on `main`, waiting for it to
 * finish. Resolves to whether it passed.
 *
 * @param {{
 *   repository: string,
 *   sha: string,
 *   log: (line: string) => void,
 *   fetch?: (url: string, init?: RequestInit) => Promise<Response>,
 *   sleep?: (ms: number) => Promise<unknown>,
 *   now?: () => number,
 * }} options `repository` is `owner/name`
 * @returns {Promise<boolean>}
 */
export async function reportCi({
    repository,
    sha,
    log,
    fetch = globalThis.fetch,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now = Date.now,
}) {
    const commit = sha.slice(0, 8);

    /** @param {string} path */
    async function get(path) {
        const response = await fetch(`${API}/repos/${repository}/${path}`, {
            headers: {
                accept: 'application/vnd.github+json',
                'user-agent': 'ci-status',
                'x-github-api-version': API_VERSION,
            },
            signal: AbortSignal.timeout(REQUEST_LIMIT_MS),
        });
        if (response.ok) return response.json();
        const limit = limitMessage(response);
        if (limit) throw new LastingError(limit);
        const message = `GitHub answered ${response.status} for ${path}`;
        throw response.status < 500
            ? new LastingError(message)
            : new Error(message);
    }

    async function finishedRun() {
        const query = new URLSearchParams({
            head_sha: sha,
            branch: 'main',
            event: 'push',
            per_page: '1',
        });
        const started = now();
        let link;
        let failedRequests = 0;
        while (true) {
            try {
                const { workflow_runs: runs } = await get(
                    `actions/workflows/${WORKFLOW}/runs?${query}`,
                );
                failedRequests = 0;
                const run = runs[0];
                if (run?.status === 'completed') return run;
                if (run && !link) {
                    link = run.html_url;
                    log(`wait  for the CI run of ${commit}: ${link}`);
                }
            } catch (error) {
                failedRequests += 1;
                if (
                    error instanceof LastingError ||
                    failedRequests === MOST_FAILED_REQUESTS
                )
                    throw error;
            }
            const waited = now() - started;
            if (!link && failedRequests === 0 && waited >= APPEAR_MS)
                throw new Error(
                    `No CI run was found for ${commit}, the commit at origin/main.`,
                );
            if (waited >= MOST_MINUTES * 60_000)
                throw new Error(
                    `The CI run of ${commit} did not finish within ${MOST_MINUTES} minutes${link ? `: ${link}` : '.'}`,
                );
            await sleep(POLL_MS);
        }
    }

    /** @param {number} suite the check suite of a failed run */
    async function printAnnotations(suite) {
        const { check_runs: jobs } = await get(
            `check-suites/${suite}/check-runs?per_page=100`,
        );
        const annotations = [];
        for (const { id, conclusion, output } of jobs)
            if (
                !['success', 'skipped', 'neutral'].includes(conclusion) &&
                output.annotations_count > 0
            )
                annotations.push(
                    ...(await get(`check-runs/${id}/annotations?per_page=100`)),
                );
        if (annotations.length === 0)
            log(
                'It has no annotations. Its log, which can be read only when signed in to GitHub, may say why it failed.',
            );
        const isError = (annotation) =>
            annotation.annotation_level === 'failure';
        for (const annotation of [
            ...annotations.filter(isError),
            ...annotations.filter((other) => !isError(other)),
        ])
            log(annotationText(annotation, isError(annotation)));
    }

    try {
        const run = await finishedRun();
        if (run.conclusion === 'success') {
            log(`CI passed for ${commit}: ${run.html_url}`);
            return true;
        }
        const reason =
            run.conclusion === 'failure' ? '' : ` (${run.conclusion})`;
        log(`CI failed for ${commit}${reason}: ${run.html_url}`);
        await printAnnotations(run.check_suite_id);
    } catch (error) {
        const { message, cause } = /** @type {Error} */ (error);
        log(cause instanceof Error ? `${message}: ${cause.message}` : message);
    }
    return false;
}

/** One annotation as text: its title and place, then its message, indented. */
function annotationText(
    { annotation_level: level, title, message, path, start_line: line },
    isError,
) {
    const [first = '', ...rest] = stripVTControlCharacters(message ?? '').split(
        /\r?\n/u,
    );
    // GitHub names this folder when an annotation has no file.
    const place = path === '.github' ? '' : ` (${path}:${line})`;
    const heading = title ? stripVTControlCharacters(title) : first;
    const body = title ? [first, ...rest] : rest;
    return [
        `- ${isError ? '' : `${level}: `}${heading}${place}`,
        ...body.map((text) => `    ${text}`),
    ].join('\n');
}

/** @param {string[]} args */
function git(...args) {
    return execFileSync('git', args, {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
    }).trim();
}

async function main() {
    /** @param {string} line */
    const log = (line) => console.log(line);
    try {
        const repository = githubRepository(git('remote', 'get-url', 'origin'));
        const sha = git('rev-parse', '--verify', 'refs/remotes/origin/main');
        const unpushed = Number(
            git(
                'rev-list',
                '--count',
                'refs/remotes/origin/main..refs/heads/main',
            ),
        );
        if (unpushed > 0)
            log(
                `note  main has ${unpushed} ${unpushed === 1 ? 'commit that is' : 'commits that are'} not pushed; this is about ${sha.slice(0, 8)}, the commit at origin/main.`,
            );
        if (!(await reportCi({ repository, sha, log }))) process.exitCode = 1;
    } catch (error) {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 1;
    }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
