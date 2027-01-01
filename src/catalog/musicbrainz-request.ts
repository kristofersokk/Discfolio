import { z } from 'zod';
import { parseMusicBrainzResponse } from './musicbrainz-response.ts';
import { CatalogError } from './catalog-error.ts';

const MUSICBRAINZ_URL = 'https://musicbrainz.org/ws/2/';
const USER_AGENT =
    'Discfolio/0.1.0 ( https://github.com/kristofersokk/Discfolio )';
export const PAGE_SIZE = 25;
const REQUEST_INTERVAL = 1000;
// The waits after busy answers, so a request is tried once more than these.
const RETRY_DELAYS = [1_000, 1_500, 2_250, 3_400];
const MAX_RETRY_DELAY = 30_000;
// Covers all five tries: a second for the request's turn, 8.15 seconds of
// RETRY_DELAYS and five answers. The largest Release browse pages took about
// 0.6 seconds, so the whole takes about 12.3 seconds. A longer Retry-After can
// end the request before its last try.
export const REFRESH_REQUEST_BUDGET = 14_000;

type RequestQueue = {
    tail: Promise<void>;
    nextRequestAt: number;
};

declare global {
    // Shared by route modules within the server process.
    var discfolioMusicBrainzQueue: RequestQueue | undefined;
}

const queue = (globalThis.discfolioMusicBrainzQueue ??= {
    tail: Promise.resolve(),
    nextRequestAt: 0,
});

function sleep(milliseconds: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function retryDelay(response: Response, attempt: number): number {
    const header = response.headers.get('retry-after');
    let delay = RETRY_DELAYS[attempt] ?? REQUEST_INTERVAL;
    if (header) {
        const seconds = Number(header);
        const date = Date.parse(header);
        if (Number.isFinite(seconds)) {
            delay = Math.max(delay, seconds * 1000);
        } else if (Number.isFinite(date)) {
            delay = Math.max(delay, date - Date.now());
        }
    }
    return delay;
}

/**
 * Once the signal aborts, the request is not sent, or not tried again after a
 * busy answer. An answer that still comes is returned.
 */
async function request(
    path: string,
    parameters: URLSearchParams,
    budget?: number,
    signal?: AbortSignal,
): Promise<unknown> {
    const deadline = budget === undefined ? Infinity : Date.now() + budget;
    const timeoutError = () =>
        new CatalogError('MusicBrainz request timed out. Please retry.', 503);
    const run = async (): Promise<unknown> => {
        const base = process.env.DISCFOLIO_MUSICBRAINZ_URL ?? MUSICBRAINZ_URL;
        const url = new URL(path, base.endsWith('/') ? base : `${base}/`);
        url.search = parameters.toString();

        for (let attempt = 0; ; attempt += 1) {
            const wait = Math.max(0, queue.nextRequestAt - Date.now());
            if (Date.now() + wait >= deadline) throw timeoutError();
            if (wait > MAX_RETRY_DELAY) {
                throw new CatalogError(
                    'MusicBrainz is busy or rate-limiting requests. Please retry later.',
                    503,
                );
            }
            await sleep(wait);
            if (Date.now() >= deadline) throw timeoutError();
            if (signal?.aborted)
                throw new CatalogError('The request was cancelled.', 499);
            queue.nextRequestAt = Date.now() + REQUEST_INTERVAL;
            let response: Response;
            try {
                response = await fetch(url, {
                    headers: {
                        'User-Agent': USER_AGENT,
                        Accept: 'application/json',
                    },
                    cache: 'no-store',
                    signal: AbortSignal.timeout(
                        Math.max(1, Math.min(15_000, deadline - Date.now())),
                    ),
                });
            } catch (error) {
                console.error('MusicBrainz request failed:', error);
                throw new CatalogError(
                    'MusicBrainz could not be reached. Please retry.',
                    502,
                );
            } finally {
                queue.nextRequestAt = Math.max(
                    queue.nextRequestAt,
                    Date.now() + REQUEST_INTERVAL,
                );
            }

            if (response.status === 429 || response.status === 503) {
                const delay = retryDelay(response, attempt);
                queue.nextRequestAt = Math.max(
                    queue.nextRequestAt,
                    Date.now() + delay,
                );
                if (attempt < RETRY_DELAYS.length && delay <= MAX_RETRY_DELAY)
                    continue;
                throw new CatalogError(
                    'MusicBrainz is busy or rate-limiting requests. Please retry.',
                    503,
                );
            }
            if (!response.ok) {
                if (
                    response.status === 404 &&
                    path.startsWith('release-group/')
                ) {
                    throw new CatalogError(
                        'Album not found in MusicBrainz.',
                        404,
                    );
                }
                throw new CatalogError(
                    `MusicBrainz returned HTTP ${response.status}. Please retry.`,
                    502,
                    response.status,
                );
            }
            try {
                return await response.json();
            } catch (error) {
                console.error('Invalid MusicBrainz JSON:', error);
                throw new CatalogError(
                    'MusicBrainz returned an invalid response. Please retry.',
                    502,
                );
            }
        }
    };

    const result = queue.tail.then(run);
    queue.tail = result.then(
        () => undefined,
        () => undefined,
    );
    if (budget === undefined) return result;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([
            result,
            new Promise<never>((_, reject) => {
                timer = setTimeout(() => reject(timeoutError()), budget);
            }),
        ]);
    } finally {
        clearTimeout(timer);
    }
}

export type MusicBrainzRequest<S extends z.ZodType> = {
    /**
     * The `inc` parameter. The schema requires the fields it adds, so that a
     * forgotten include fails loudly.
     */
    inc?: string;
    schema: S;
    /** What the response holds, for logs. */
    label: string;
    /** The error reported when the response is invalid. */
    invalid: string;
};

/**
 * Sends a request to MusicBrainz in its turn and validates the answer. Every
 * request goes through here: the queue and the unvalidated `request` stay in
 * this module.
 */
export async function requestValidated<S extends z.ZodType>(
    path: string,
    parameters: URLSearchParams,
    definition: MusicBrainzRequest<S>,
    budget?: number,
    signal?: AbortSignal,
): Promise<z.output<S>> {
    if (definition.inc !== undefined) parameters.set('inc', definition.inc);
    const parsed = parseMusicBrainzResponse(
        definition.schema,
        await request(path, parameters, budget, signal),
        definition.label,
    );
    if (!parsed.success) throw new CatalogError(definition.invalid, 502);
    return parsed.data;
}

export const count = z.int().nonnegative();

export function terms(value: string, fields: string[]): string[] {
    return value
        .trim()
        .split(/\s+/u)
        .filter(Boolean)
        .map((term) => {
            const escaped = term.replace(/[+\-&|!(){}[\]^"~*?:\\/]/gu, '\\$&');
            return `(${fields.map((field) => `${field}:${escaped}*`).join(' OR ')})`;
        });
}
