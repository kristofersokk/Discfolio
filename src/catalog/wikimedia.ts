import { z } from 'zod';

const WIKIDATA_URL = 'https://www.wikidata.org/';
const mediaWikiError = z.object({
    error: z.object({ code: z.unknown().optional() }),
});

/**
 * The response, or null when the service does not have what was asked for.
 * Throws when the service failed.
 */
export async function requestWikimedia(
    url: URL,
    headers?: Record<string, string>,
): Promise<Response | null> {
    const response = await fetch(url, {
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
        ...(headers && { headers }),
    });
    if (response.status === 404) return null;
    if (!response.ok)
        throw new Error(`${url.hostname} returned HTTP ${response.status}.`);
    return response;
}

/**
 * The JSON answer of the MediaWiki API of a service, at its configured or its
 * public root, or null when it does not have what was asked for. Throws when
 * the service failed.
 */
export async function askMediaWiki(
    base: string,
    parameters: Record<string, string>,
): Promise<unknown> {
    const api = new URL('w/api.php', base.endsWith('/') ? base : `${base}/`);
    api.search = new URLSearchParams(parameters).toString();
    const response = await requestWikimedia(api, {
        'User-Agent':
            'Discfolio/0.1.0 ( https://github.com/kristofersokk/Discfolio )',
    });
    if (!response) return null;
    const body: unknown = await response.json();
    // MediaWiki sends its errors, such as `ratelimited`, with status 200.
    const failure = mediaWikiError.safeParse(body);
    if (!failure.success) return body;
    const { code } = failure.data.error;
    if (code === 'no-such-entity') return null;
    throw new Error(`${api.hostname} answered with the error ${String(code)}.`);
}

/**
 * An answer, or a part of it, in the expected shape. Throws for another one:
 * it says nothing, so it must not count as an answer that there is nothing.
 */
export function readAnswer<S extends z.ZodType>(
    schema: S,
    answer: unknown,
    service: string,
): z.output<S> {
    const parsed = schema.safeParse(answer);
    if (!parsed.success)
        throw new Error(`${service} sent an answer that cannot be read.`, {
            cause: parsed.error,
        });
    return parsed.data;
}

/** An object that MediaWiki writes as an empty list when it has no entries. */
export function mediaWikiObject<S extends z.ZodType>(schema: S) {
    return z.preprocess(
        (value) => (Array.isArray(value) && value.length === 0 ? {} : value),
        schema,
    );
}

const claim = z.object({
    rank: z.string(),
    mainsnak: z.object({
        snaktype: z.literal('value'),
        datavalue: z.object({ type: z.literal('string'), value: z.string() }),
    }),
});
const entitySchema = z.union([
    z.object({ missing: z.unknown().refine((value) => value !== undefined) }),
    z.object({
        id: z.string(),
        claims: mediaWikiObject(
            z.object({
                P434: z.array(z.unknown()).optional(),
                P18: z.array(z.unknown()).optional(),
            }),
        ),
        sitelinks: mediaWikiObject(
            z.object({ enwiki: z.object({ title: z.string() }).optional() }),
        ).optional(),
    }),
]);

/** The values of a property's statements that are not deprecated. */
function claimValues(values: unknown[] | undefined): string[] {
    return (values ?? []).flatMap((value) => {
        const result = claim.safeParse(value);
        return result.success && result.data.rank !== 'deprecated'
            ? [result.data.mainsnak.datavalue.value]
            : [];
    });
}

/** The ID in the address of a Wikidata item, or null for another address. */
function itemId(resource: string): string | null {
    let url: URL;
    try {
        url = new URL(resource);
    } catch {
        return null;
    }
    return url.protocol === 'https:' &&
        url.hostname === 'www.wikidata.org' &&
        !url.port &&
        !url.username &&
        !url.password &&
        !url.search &&
        !url.hash &&
        /^\/wiki\/Q[1-9][0-9]*$/u.test(url.pathname)
        ? url.pathname.slice('/wiki/'.length)
        : null;
}

export type ArtistItem = {
    /** The names of its image files at Commons. */
    images: string[];
    /**
     * The title of its article in the English Wikipedia, null when it has none
     * and undefined when Wikidata did not say.
     */
    article: string | null | undefined;
};

/**
 * What a Wikidata item says about an Artist, or null when there is no such
 * item or it names another MusicBrainz ID. Throws when Wikidata failed.
 */
export async function wikidataItem(
    resource: string,
    artistId: string,
): Promise<ArtistItem | null> {
    const item = itemId(resource);
    if (!item) return null;
    const answer = await askMediaWiki(
        process.env.DISCFOLIO_WIKIDATA_URL ?? WIKIDATA_URL,
        {
            action: 'wbgetentities',
            ids: item,
            props: 'claims|sitelinks',
            sitefilter: 'enwiki',
            format: 'json',
        },
    );
    if (answer === null) return null;
    // An item that was merged into another is answered with the other one's
    // ID, so only the MusicBrainz ID tells whether it is the Artist's.
    const entity = readAnswer(
        z.object({ entities: z.object({ [item]: entitySchema }) }),
        answer,
        'Wikidata',
    ).entities[item];
    if (!entity || !('claims' in entity)) return null;
    const isArtist = claimValues(entity.claims.P434).some(
        (value) => value.toLowerCase() === artistId.toLowerCase(),
    );
    if (!isArtist) return null;
    return {
        images: claimValues(entity.claims.P18),
        article: entity.sitelinks && (entity.sitelinks.enwiki?.title ?? null),
    };
}
