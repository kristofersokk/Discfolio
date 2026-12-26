import { z } from 'zod';
import { parseFragment, type DefaultTreeAdapterMap } from 'parse5';
import { artistImageRelationships, CatalogError } from './musicbrainz.ts';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const WIKIDATA_URL = 'https://www.wikidata.org/';
const COMMONS_URL = 'https://commons.wikimedia.org/';
const COMMONS_FILES_HOST = 'upload.wikimedia.org';
const commonsResponse = z.object({
    query: z.object({
        pages: z.array(
            z.object({
                title: z.string(),
                imageinfo: z
                    .array(
                        z.object({
                            url: z.string(),
                            mime: z.string(),
                            // Commons mixes in non-text values (for example
                            // CommonsMetadataExtension: 1.2); only text is read.
                            extmetadata: z
                                .record(
                                    z.string(),
                                    z.object({ value: z.unknown() }),
                                )
                                .transform(
                                    (metadata) =>
                                        Object.fromEntries(
                                            Object.entries(metadata).flatMap(
                                                ([key, { value }]) =>
                                                    typeof value === 'string'
                                                        ? [[key, { value }]]
                                                        : [],
                                            ),
                                        ) as Record<string, { value: string }>,
                                ),
                        }),
                    )
                    .optional(),
            }),
        ),
    }),
});
const claim = z.object({
    rank: z.string(),
    mainsnak: z.object({
        snaktype: z.literal('value'),
        datavalue: z.object({ type: z.literal('string'), value: z.string() }),
    }),
});

export type VerifiedArtistImage = {
    contentType: string;
    data: string;
    /** The author; null when a CC0 or public-domain image names none. */
    credit: string | null;
    license: string;
    /** Null for a public-domain image that Commons gives no licence link. */
    licenseUrl: string | null;
    sourceUrl: string;
};

function plainCredit(html: string): string {
    function text(node: DefaultTreeAdapterMap['childNode']): string {
        if (node.nodeName === '#text' && 'value' in node) return node.value;
        if (
            node.nodeName === 'script' ||
            node.nodeName === 'style' ||
            node.nodeName === 'template'
        )
            return '';
        // Commons repeats some names in hidden elements for machines to read.
        if (
            'attrs' in node &&
            node.attrs.some(
                ({ name, value }) =>
                    name === 'style' && /display:\s*none/iu.test(value),
            )
        )
            return '';
        return 'childNodes' in node ? node.childNodes.map(text).join('') : '';
    }
    return parseFragment(html).childNodes.map(text).join('').trim();
}

/** The licence as the caption shows it, or null when it is not accepted. */
function acceptedLicense(
    name: string | undefined,
    link: string | undefined,
): { license: string; licenseUrl: string | null; needsAuthor: boolean } | null {
    if (!name) return null;
    if (/^CC BY(?:-SA)? (?:2\.0|2\.5|3\.0|4\.0)$/u.test(name)) {
        // Commons gives the licence link with or without its trailing slash.
        const path =
            /^https:\/\/creativecommons\.org\/(licenses\/by(?:-sa)?\/(?:2\.0|2\.5|3\.0|4\.0))\/?$/u.exec(
                link ?? '',
            )?.[1];
        return path
            ? {
                  license: name,
                  licenseUrl: `https://creativecommons.org/${path}/`,
                  needsAuthor: true,
              }
            : null;
    }
    if (name !== 'CC0' && name !== 'Public domain') return null;
    if (!link)
        return name === 'Public domain'
            ? { license: name, licenseUrl: null, needsAuthor: false }
            : null;
    // Commons links CC0 as http://creativecommons.org/…/zero/1.0/deed.en.
    const path =
        /^https?:\/\/creativecommons\.org\/(publicdomain\/[a-z]+\/[0-9.]+)(?:\/(?:deed\.[a-z_-]+)?)?$/u.exec(
            link,
        )?.[1];
    if (!path || (name === 'CC0' && path !== 'publicdomain/zero/1.0'))
        return null;
    return {
        license: name,
        licenseUrl: `https://creativecommons.org/${path}/`,
        needsAuthor: false,
    };
}

function commonsTitle(resource: string): string | null {
    try {
        const url = new URL(resource);
        if (
            url.protocol !== 'https:' ||
            url.hostname !== 'commons.wikimedia.org' ||
            url.port ||
            url.username ||
            url.password ||
            url.search ||
            url.hash ||
            !url.pathname.startsWith('/wiki/File:')
        )
            return null;
        const title = decodeURIComponent(url.pathname.slice('/wiki/'.length));
        return title.length <= 255 && !hasControlCharacter(title)
            ? title
            : null;
    } catch {
        return null;
    }
}

function hasControlCharacter(value: string): boolean {
    for (let index = 0; index < value.length; index += 1) {
        if (value.charCodeAt(index) <= 0x1f) return true;
    }
    return false;
}

/** The MediaWiki API of a service, at its configured or its public root. */
function mediaWikiApi(base: string): URL {
    return new URL('w/api.php', base.endsWith('/') ? base : `${base}/`);
}

/** Whether an image file is at Wikimedia or at the configured Commons service. */
function isCommonsFile(url: URL): boolean {
    if (url.username || url.password) return false;
    if (
        url.protocol === 'https:' &&
        url.hostname === COMMONS_FILES_HOST &&
        !url.port
    )
        return true;
    const configured = process.env.DISCFOLIO_COMMONS_URL;
    return (
        configured !== undefined && url.origin === new URL(configured).origin
    );
}

async function imageBytes(response: Response): Promise<Buffer | null> {
    if (!response.body) return null;
    const reader = response.body.getReader();
    const chunks: Buffer[] = [];
    let size = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_IMAGE_BYTES) {
            await reader.cancel();
            return null;
        }
        chunks.push(Buffer.from(value));
    }
    return size ? Buffer.concat(chunks, size) : null;
}

/** Whether a service failed, rather than answering that it has nothing. */
function serviceFailed(response: Response): boolean {
    return !response.ok && response.status !== 404;
}

/** The images a Wikidata item names, or null when Wikidata failed. */
async function wikidataImages(
    resource: string,
    artistId: string,
): Promise<string[] | null> {
    let url: URL;
    try {
        url = new URL(resource);
    } catch {
        return [];
    }
    if (
        url.protocol !== 'https:' ||
        url.hostname !== 'www.wikidata.org' ||
        url.port ||
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        !/^\/wiki\/Q[1-9][0-9]*$/u.test(url.pathname)
    )
        return [];
    const item = url.pathname.slice('/wiki/'.length);
    const api = mediaWikiApi(
        process.env.DISCFOLIO_WIKIDATA_URL ?? WIKIDATA_URL,
    );
    api.search = new URLSearchParams({
        action: 'wbgetentities',
        ids: item,
        props: 'claims',
        format: 'json',
    }).toString();
    const response = await fetch(api, {
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
        headers: {
            'User-Agent':
                'Discfolio/0.1.0 ( https://github.com/kristofersokk/Discfolio )',
        },
    });
    if (!response.ok) return serviceFailed(response) ? null : [];
    const parsed = z
        .object({
            entities: z.record(
                z.string(),
                z.object({
                    id: z.string(),
                    claims: z.object({
                        P434: z.array(z.unknown()).optional(),
                        P18: z.array(z.unknown()).optional(),
                    }),
                }),
            ),
        })
        .safeParse(await response.json());
    if (!parsed.success) return [];
    const entity = parsed.data.entities[item];
    if (!entity || entity.id !== item) return [];
    const validClaims = (values: unknown[] | undefined) =>
        (values ?? []).flatMap((value) => {
            const result = claim.safeParse(value);
            return result.success && result.data.rank !== 'deprecated'
                ? [result.data]
                : [];
        });
    if (
        !validClaims(entity.claims.P434).some(
            (value) =>
                value.mainsnak.datavalue.value.toLowerCase() ===
                artistId.toLowerCase(),
        )
    )
        return [];
    return validClaims(entity.claims.P18).map(
        (value) =>
            `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(value.mainsnak.datavalue.value)}`,
    );
}

/**
 * The Artist's first image with an accepted licence, or null when it has none.
 * Throws when a service failed and no other source had an image.
 */
export async function loadVerifiedArtistImage(
    id: string,
): Promise<VerifiedArtistImage | null> {
    let relationships;
    try {
        relationships = await artistImageRelationships(id);
    } catch (error) {
        // MusicBrainz does not have this Artist, so there is no image either.
        if (error instanceof CatalogError && error.sourceStatus === 404)
            return null;
        throw error;
    }
    let failed = false;
    const resources: string[] = [];
    for (const relation of relationships) {
        if (relation.type === 'image') resources.push(relation.resource);
        else {
            const images = await wikidataImages(relation.resource, id);
            if (images) resources.push(...images);
            else failed = true;
        }
    }
    for (const resource of resources) {
        const title = commonsTitle(resource);
        if (!title) continue;
        const api = mediaWikiApi(
            process.env.DISCFOLIO_COMMONS_URL ?? COMMONS_URL,
        );
        api.search = new URLSearchParams({
            action: 'query',
            format: 'json',
            formatversion: '2',
            prop: 'imageinfo',
            iiprop: 'url|mime|extmetadata',
            titles: title,
        }).toString();
        const response = await fetch(api, {
            signal: AbortSignal.timeout(8000),
            redirect: 'error',
            headers: {
                'User-Agent':
                    'Discfolio/0.1.0 ( https://github.com/kristofersokk/Discfolio )',
            },
        });
        if (!response.ok) {
            failed ||= serviceFailed(response);
            continue;
        }
        const parsed = commonsResponse.safeParse(await response.json());
        if (!parsed.success) continue;
        const page = parsed.data.query.pages[0];
        if (page?.title.replaceAll('_', ' ') !== title.replaceAll('_', ' '))
            continue;
        const info = page.imageinfo?.[0];
        if (!info) continue;
        const creditHtml =
            info.extmetadata.Attribution?.value ??
            info.extmetadata.Artist?.value;
        const credit = creditHtml ? plainCredit(creditHtml) : '';
        const accepted = acceptedLicense(
            info.extmetadata.LicenseShortName?.value,
            info.extmetadata.LicenseUrl?.value,
        );
        if (!accepted) continue;
        const { license, licenseUrl, needsAuthor } = accepted;
        const authorKnown =
            credit !== '' &&
            !/^(?:unknown(?: author| photographer| artist)?|anonymous)$/iu.test(
                credit,
            );
        if (
            (needsAuthor && !credit) ||
            credit.length > 1000 ||
            !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(
                info.mime,
            )
        )
            continue;
        let imageUrl: URL;
        try {
            imageUrl = new URL(info.url);
        } catch {
            continue;
        }
        if (!isCommonsFile(imageUrl)) continue;
        const image = await fetch(imageUrl, {
            signal: AbortSignal.timeout(8000),
            redirect: 'error',
        });
        if (!image.ok) {
            failed ||= serviceFailed(image);
            continue;
        }
        if (
            image.headers.get('content-type')?.split(';')[0]?.trim() !==
                info.mime ||
            Number(image.headers.get('content-length')) > MAX_IMAGE_BYTES
        )
            continue;
        const data = await imageBytes(image);
        if (!data) continue;
        return {
            contentType: info.mime,
            data: data.toString('base64'),
            credit: needsAuthor || authorKnown ? credit : null,
            license,
            licenseUrl,
            sourceUrl: resource,
        };
    }
    if (failed) throw new Error('Artist image could not be loaded.');
    return null;
}
