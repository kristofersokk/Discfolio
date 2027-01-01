import { z } from 'zod';
import { parseFragment, type DefaultTreeAdapterMap } from 'parse5';
import { imageTypeOf } from '@/lib/image-type';
import { artistImageRelationships, CatalogError } from './musicbrainz.ts';
import {
    askMediaWiki,
    mediaWikiObject,
    readAnswer,
    requestWikimedia,
    wikidataItem,
} from './wikimedia.ts';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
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
                            extmetadata: mediaWikiObject(
                                z
                                    .record(
                                        z.string(),
                                        z.object({ value: z.unknown() }),
                                    )
                                    .transform(
                                        (metadata) =>
                                            Object.fromEntries(
                                                Object.entries(
                                                    metadata,
                                                ).flatMap(([key, { value }]) =>
                                                    typeof value === 'string'
                                                        ? [[key, { value }]]
                                                        : [],
                                                ),
                                            ) as Record<
                                                string,
                                                { value: string }
                                            >,
                                    ),
                            ),
                        }),
                    )
                    .optional(),
            }),
        ),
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

/** Elements that start a line of their own where Commons shows a credit. */
const blockElements = new Set(
    'br p div ul ol li dl dt dd table tr blockquote h1 h2 h3 h4 h5 h6'.split(
        ' ',
    ),
);

/** The lines of a credit as Commons shows it, without the empty ones. */
function creditLines(html: string): string[] {
    function text(node: DefaultTreeAdapterMap['childNode']): string {
        // A line break in the HTML source is shown as a space.
        if (node.nodeName === '#text' && 'value' in node)
            return node.value.replace(/[\t\n\f\r ]+/gu, ' ');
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
        const content =
            'childNodes' in node ? node.childNodes.map(text).join('') : '';
        if (node.nodeName === 'td' || node.nodeName === 'th')
            return ` ${content} `;
        return blockElements.has(node.nodeName) ? `\n${content}\n` : content;
    }
    return parseFragment(html)
        .childNodes.map(text)
        .join('')
        .split('\n')
        .map((line) => line.replace(/ {2,}/gu, ' ').trim())
        .filter((line) => line !== '');
}

const PUBLIC_DOMAIN_MARK =
    /^https?:\/\/creativecommons\.org\/publicdomain\/mark\/1\.0(?:\/(?:deed\.[a-z_-]+)?)?$/u;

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
    // A copyright holder's Public Domain Mark. Commons gives no licence link
    // for it, so the name is enough and the app supplies the Mark's link.
    if (name === 'PDM-owner')
        return !link || PUBLIC_DOMAIN_MARK.test(link)
            ? {
                  license: 'Public domain',
                  licenseUrl:
                      'https://creativecommons.org/publicdomain/mark/1.0/',
                  needsAuthor: false,
              }
            : null;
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

/** The bytes of a file, or null when it is too large. */
async function imageBytes(response: Response): Promise<Buffer | null> {
    if (!response.body) return Buffer.alloc(0);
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
    return Buffer.concat(chunks, size);
}

/**
 * The image of a Commons file page, or null when there is none with an
 * accepted licence. Throws when Commons failed, or sent an answer or a file that
 * cannot be read.
 */
export async function commonsImage(
    resource: string,
): Promise<VerifiedArtistImage | null> {
    const title = commonsTitle(resource);
    if (!title) return null;
    const answer = await askMediaWiki(
        process.env.DISCFOLIO_COMMONS_URL ?? COMMONS_URL,
        {
            action: 'query',
            format: 'json',
            formatversion: '2',
            prop: 'imageinfo',
            iiprop: 'url|mime|extmetadata',
            titles: title,
        },
    );
    if (answer === null) return null;
    const page = readAnswer(commonsResponse, answer, 'Commons').query.pages[0];
    if (page?.title.replaceAll('_', ' ') !== title.replaceAll('_', ' '))
        return null;
    const info = page.imageinfo?.[0];
    if (!info) return null;
    const creditHtml =
        info.extmetadata.Attribution?.value ?? info.extmetadata.Artist?.value;
    const accepted = acceptedLicense(
        info.extmetadata.LicenseShortName?.value,
        info.extmetadata.LicenseUrl?.value,
    );
    if (!accepted) return null;
    const { license, licenseUrl, needsAuthor } = accepted;
    const lines = creditHtml ? creditLines(creditHtml) : [];
    // CC BY and CC BY-SA require the credit, so it stays whole. CC0 and public
    // domain do not, and the lines after the name are mostly archive notes.
    const credit = needsAuthor ? lines.join(' ') : (lines[0] ?? '');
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
        return null;
    let imageUrl: URL;
    try {
        imageUrl = new URL(info.url);
    } catch {
        return null;
    }
    if (!isCommonsFile(imageUrl)) return null;
    const image = await requestWikimedia(imageUrl);
    if (!image) return null;
    if (Number(image.headers.get('content-length')) > MAX_IMAGE_BYTES)
        return null;
    const bytes = await imageBytes(image);
    if (!bytes) return null;
    const data = bytes.toString('base64');
    const contentType = imageTypeOf(data);
    if (!contentType)
        throw new Error(`${imageUrl.hostname} sent a file that is no image.`);
    return {
        contentType,
        data,
        credit: needsAuthor || authorKnown ? credit : null,
        license,
        licenseUrl,
        sourceUrl: resource,
    };
}

/**
 * The Artist's first image with an accepted licence, or null when it has none.
 * A source that fails, by an error status or a MediaWiki error, a network
 * error, a timeout or an unreadable answer, does not stop the others from
 * being tried. Throws when MusicBrainz failed, or when another source failed
 * and none had an image.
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
    const failures: unknown[] = [];
    const resources: string[] = [];
    for (const relation of relationships) {
        if (relation.type === 'image') {
            resources.push(relation.resource);
            continue;
        }
        try {
            const item = await wikidataItem(relation.resource, id);
            for (const name of item?.images ?? [])
                resources.push(
                    `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(name)}`,
                );
        } catch (error) {
            failures.push(error);
        }
    }
    for (const resource of resources) {
        try {
            const image = await commonsImage(resource);
            if (image) return image;
        } catch (error) {
            failures.push(error);
        }
    }
    if (failures.length)
        throw new Error('Artist image could not be loaded.', {
            cause: failures[0],
        });
    return null;
}
