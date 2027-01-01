import { randomBytes } from 'node:crypto';
import {
    mkdir,
    readdir,
    readFile,
    rename,
    rm,
    stat,
    writeFile,
} from 'node:fs/promises';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const extensions = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
};
const contentTypes = Object.fromEntries(
    Object.entries(extensions).map(([type, ext]) => [ext, type]),
);
const idPattern =
    '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
/** The app's own cap (`MAX_IMAGE_BYTES`): it would reject a larger cover. */
const maxImageBytes = 5 * 1024 * 1024;
const missingFile = 'missing.json';
/** How long a cover that the source does not have is left alone. */
const missingRetryMs = 7 * 24 * 60 * 60 * 1000;
/**
 * A temp file exists only while bytes already in memory are written, so one
 * not written to for an hour was left by a run that was stopped. Its age
 * decides, not its process id: the system reuses ids, and WSL has its own.
 */
const staleTempMs = 60 * 60 * 1000;
/** The temp files `writeWhole` makes, and the older ones without an id. */
const tempSuffix = String.raw`(?:\.\d+\.[0-9a-f]+)?\.part$`;
const tempFiles = [
    { folder: '.', name: new RegExp(`^missing\\.json${tempSuffix}`, 'u') },
    ...['release-group', 'release', 'artist'].map((folder) => ({
        folder,
        name: new RegExp(
            `^${idPattern}\\.(?:jpg|png|webp|gif|json)${tempSuffix}`,
            'iu',
        ),
    })),
];
const userAgent =
    'Discfolio-demo/0.1.0 ( https://github.com/kristofersokk/Discfolio )';

/** Where the downloaded images live: gitignored, and kept across demo runs. */
export function demoArtworkDirectory(root) {
    return join(root, '.scratch', 'demo-artwork');
}

function existingFile(dir, kind, id) {
    if (kind === 'artist') {
        const path = join(dir, kind, `${id}.json`);
        return existsSync(path)
            ? { path, contentType: 'application/json' }
            : null;
    }
    for (const ext of Object.keys(contentTypes)) {
        const path = join(dir, kind, `${id}.${ext}`);
        if (existsSync(path)) return { path, contentType: contentTypes[ext] };
    }
    return null;
}

/**
 * The mock artwork service's answer for a path below `/artwork/`: the
 * downloaded cover, or a 404 so the app shows its placeholder.
 *
 * @param {string} dir
 * @param {string} artworkPath
 * @returns {{ status: number, contentType?: string, body?: Buffer }}
 */
export function artworkResponse(dir, artworkPath) {
    const match = new RegExp(
        `^(release-group|release)/(${idPattern})/front-250$`,
        'iu',
    ).exec(artworkPath);
    if (!match) return { status: 404 };
    const file = existingFile(dir, match[1], match[2].toLowerCase());
    if (!file) return { status: 404 };
    return {
        status: 200,
        contentType: file.contentType,
        body: readFileSync(file.path),
    };
}

/**
 * The Artist image the downloader stored with its Commons title, such as
 * `File:A.jpg`, or null when there is none or its file is unreadable.
 *
 * @returns {import('../src/catalog/artist-image.ts').VerifiedArtistImage & { title: string } | null}
 */
function storedArtistImage(dir, id) {
    try {
        const image = JSON.parse(
            readFileSync(join(dir, 'artist', `${id}.json`), 'utf8'),
        );
        const { pathname } = new URL(image.sourceUrl);
        const title = decodeURIComponent(pathname.slice('/wiki/'.length));
        return { ...image, title };
    } catch {
        return null;
    }
}

/** The ids of the Artists whose image is downloaded. */
function storedArtistIds(dir) {
    const name = new RegExp(`^(${idPattern})\\.json$`, 'u');
    try {
        return readdirSync(join(dir, 'artist')).flatMap(
            (entry) => name.exec(entry)?.[1] ?? [],
        );
    } catch {
        return [];
    }
}

/** A made-up Wikidata item for an Artist: the stored image does not name one. */
function wikidataItem(artistId) {
    return `Q${Number.parseInt(artistId.slice(0, 8), 16) + 1}`;
}

function escapeHtml(text) {
    return text
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;');
}

/**
 * What the mock Wikidata and Wikipedia know besides the downloaded images.
 *
 * @typedef {object} DemoSources
 * @property {string} [failingArtistId] The Artist whose Wikidata item is
 * answered with a 503, to show an Artist image that failed to load.
 * @property {readonly { artistId: string, title: string, url: string, text: string }[]} [descriptions]
 * The Artists with an article, and its introduction.
 */

/**
 * The relationships the mock MusicBrainz gives an Artist: a link to Wikidata
 * when the Artist has a description, or an image that is downloaded or meant
 * to fail, and none otherwise.
 *
 * @param {string} dir
 * @param {string} artistId
 * @param {DemoSources} [sources]
 */
export function artistRelations(
    dir,
    artistId,
    { failingArtistId, descriptions = [] } = {},
) {
    const id = artistId.toLowerCase();
    if (
        id !== failingArtistId &&
        !storedArtistImage(dir, id) &&
        !descriptions.some((description) => description.artistId === id)
    )
        return [];
    return [
        {
            type: 'wikidata',
            'target-type': 'url',
            url: {
                resource: `https://www.wikidata.org/wiki/${wikidataItem(id)}`,
            },
        },
    ];
}

function wikidataEntities(dir, item, descriptions) {
    const isItem = (id) => wikidataItem(id) === item;
    const storedId = storedArtistIds(dir).find(isItem);
    const image = storedId && storedArtistImage(dir, storedId);
    const article = descriptions.find(({ artistId }) => isItem(artistId));
    if (!image && !article) return null;
    const statement = (value) => ({
        rank: 'normal',
        mainsnak: {
            snaktype: 'value',
            datavalue: { type: 'string', value },
        },
    });
    return {
        entities: {
            [item]: {
                id: item,
                claims: {
                    // The MusicBrainz artist ID, and the image.
                    P434: [statement(article?.artistId ?? storedId)],
                    ...(image && {
                        P18: [statement(image.title.slice('File:'.length))],
                    }),
                },
                sitelinks: article
                    ? { enwiki: { site: 'enwiki', title: article.title } }
                    : {},
            },
        },
    };
}

function commonsImageInfo(dir, title, origin) {
    for (const id of storedArtistIds(dir)) {
        const image = storedArtistImage(dir, id);
        if (image?.title !== title) continue;
        return {
            query: {
                pages: [
                    {
                        title,
                        imageinfo: [
                            {
                                url: `${origin}/commons/files/${id}`,
                                mime: image.contentType,
                                extmetadata: {
                                    // Commons leaves out what it does not know.
                                    ...(image.credit && {
                                        Artist: {
                                            value: escapeHtml(image.credit),
                                        },
                                    }),
                                    LicenseShortName: { value: image.license },
                                    ...(image.licenseUrl && {
                                        LicenseUrl: { value: image.licenseUrl },
                                    }),
                                },
                            },
                        ],
                    },
                ],
            },
        };
    }
    return null;
}

function wikipediaPages(title, descriptions) {
    const article = descriptions.find((value) => value.title === title);
    return {
        query: {
            pages: [
                article
                    ? {
                          title,
                          extract: article.text,
                          canonicalurl: article.url,
                      }
                    : { title, missing: true },
            ],
        },
    };
}

/**
 * The answer of the mock Wikidata (`/wikidata/`), Commons (`/commons/`) and
 * Wikipedia (`/wikipedia/`) services, made from the downloaded Artist images
 * and the given descriptions, so that the app's own loaders run in the demo.
 * Undefined for a path of another service.
 *
 * @param {string} dir
 * @param {URL} url The whole request URL; image links use its origin.
 * @param {DemoSources} [sources]
 * @returns {{ status: number, contentType?: string, body?: Buffer | string } | undefined}
 */
export function artistSourceResponse(
    dir,
    url,
    { failingArtistId, descriptions = [] } = {},
) {
    if (!/^\/(?:wikidata|commons|wikipedia)\//u.test(url.pathname))
        return undefined;
    const file = new RegExp(`^/commons/files/(${idPattern})$`, 'u').exec(
        url.pathname,
    );
    if (file) {
        const image = storedArtistImage(dir, file[1]);
        if (!image) return { status: 404 };
        return {
            status: 200,
            contentType: image.contentType,
            body: Buffer.from(image.data, 'base64'),
        };
    }
    let value = null;
    if (url.pathname === '/wikidata/w/api.php') {
        const item = url.searchParams.get('ids') ?? '';
        if (failingArtistId && item === wikidataItem(failingArtistId))
            return { status: 503 };
        value = wikidataEntities(dir, item, descriptions);
    } else if (url.pathname === '/commons/w/api.php')
        value = commonsImageInfo(
            dir,
            url.searchParams.get('titles') ?? '',
            url.origin,
        );
    else if (url.pathname === '/wikipedia/w/api.php')
        value = wikipediaPages(
            url.searchParams.get('titles') ?? '',
            descriptions,
        );
    if (!value) return { status: 404 };
    return {
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(value),
    };
}

/** Writes a file under a name of its own first, so no reader sees half of it. */
async function writeWhole(path, data) {
    const temp = `${path}.${process.pid}.${randomBytes(4).toString('hex')}.part`;
    try {
        await writeFile(temp, data);
        await rename(temp, path);
    } catch (error) {
        await rm(temp, { force: true }).catch(() => undefined);
        throw error;
    }
}

/** Stores an item's file; another run storing the same item first is fine. */
async function store(dir, item, ext, data) {
    await mkdir(join(dir, item.kind), { recursive: true });
    try {
        await writeWhole(join(dir, item.kind, `${item.id}.${ext}`), data);
    } catch (error) {
        // Windows refuses to replace a file that is being read.
        const path = existingFile(dir, item.kind, item.id)?.path;
        if (!path || !(await stat(path)).isFile()) throw error;
    }
}

/** Deletes what stopped runs left behind, and never throws. */
async function removeStaleTempFiles(dir) {
    const staleBefore = Date.now() - staleTempMs;
    for (const { folder, name } of tempFiles) {
        const entries = await readdir(join(dir, folder), {
            withFileTypes: true,
        }).catch(() => []);
        for (const entry of entries) {
            if (!entry.isFile() || !name.test(entry.name)) continue;
            const path = join(dir, folder, entry.name);
            try {
                if ((await stat(path)).mtimeMs < staleBefore) await rm(path);
            } catch {
                // Gone already, or in use: a later run tries again.
            }
        }
    }
}

/**
 * The covers found missing in the last 7 days, as `kind/id` and the time of
 * the last try. A time in the future, from a wrong clock, does not count.
 *
 * @returns {Promise<Record<string, string>>}
 */
async function readMissing(dir, now) {
    let content;
    try {
        content = JSON.parse(await readFile(join(dir, missingFile), 'utf8'));
    } catch {
        return {};
    }
    return Object.fromEntries(
        Object.entries(content ?? {}).filter(([, triedAt]) => {
            const age = now - Date.parse(String(triedAt));
            return age >= 0 && age < missingRetryMs;
        }),
    );
}

/** Reads the list again before each write, to keep what another run added. */
async function rememberMissing(dir, key, now) {
    const missing = await readMissing(dir, now);
    missing[key] = new Date(now).toISOString();
    await mkdir(dir, { recursive: true });
    await writeWhole(
        join(dir, missingFile),
        `${JSON.stringify(missing, null, 4)}\n`,
    );
}

/** The whole body, or null once it is larger than the cap. */
async function readCapped(response) {
    const chunks = [];
    let size = 0;
    // Leaving the loop early cancels the rest of the download.
    for await (const chunk of response.body ?? []) {
        size += chunk.byteLength;
        if (size > maxImageBytes) return null;
        chunks.push(chunk);
    }
    return Buffer.concat(chunks, size);
}

/** The image, `'missing'` when the source has none, or null for a failure. */
async function getImage(fetcher, url) {
    const response = await fetcher(url);
    const type = response.headers
        .get('content-type')
        ?.split(';')[0]
        ?.trim()
        .toLowerCase();
    if (
        !response.ok ||
        !type ||
        !extensions[type] ||
        Number(response.headers.get('content-length')) > maxImageBytes
    ) {
        await response.body?.cancel();
        return response.status === 404 ? 'missing' : null;
    }
    const bytes = await readCapped(response);
    return bytes?.length ? { type, bytes } : null;
}

async function download(fetcher, item) {
    return getImage(
        fetcher,
        `https://coverartarchive.org/${item.kind}/${item.id}/front-250`,
    );
}

/**
 * Downloads each item's image into `dir` unless it is already there. Never
 * throws: an item that cannot be fetched counts as failed and is tried again
 * on the next run. A cover the source answers 404 for counts as missing and is
 * tried again 7 days later; `missing.json` in `dir` remembers it. Artist
 * images come from `loadArtistImage`, the app's own verified loader (licence
 * and identity checks, MusicBrainz rate limit), and are stored as its JSON.
 * Once it throws (for example MusicBrainz is busy), the remaining Artists are
 * skipped for this run.
 *
 * @param {{ dir: string, items: readonly { kind: 'release-group' | 'release' | 'artist', id: string }[], fetcher?: (url: string) => Promise<Response>, loadArtistImage?: (id: string) => Promise<import('../src/catalog/artist-image.ts').VerifiedArtistImage | null>, onProgress?: (message: string) => void, now?: () => number }} options
 */
export async function downloadDemoArtwork({
    dir,
    items,
    fetcher = (url) =>
        fetch(url, {
            headers: { 'User-Agent': userAgent },
            signal: AbortSignal.timeout(15_000),
        }),
    loadArtistImage,
    onProgress,
    now = Date.now,
}) {
    const result = { downloaded: 0, skipped: 0, missing: 0, failed: 0 };
    await removeStaleTempFiles(dir);
    const missing = await readMissing(dir, now());
    let artistsRefused = !loadArtistImage;
    for (const item of items) {
        try {
            if (existingFile(dir, item.kind, item.id)) {
                result.skipped += 1;
                continue;
            }
            if (item.kind === 'artist') {
                if (artistsRefused) {
                    result.failed += 1;
                    continue;
                }
                let image;
                try {
                    image = await loadArtistImage(item.id);
                } catch {
                    artistsRefused = true;
                    result.failed += 1;
                    continue;
                }
                if (!image) {
                    result.failed += 1;
                    continue;
                }
                await store(dir, item, 'json', JSON.stringify(image));
                result.downloaded += 1;
                continue;
            }
            const key = `${item.kind}/${item.id}`;
            if (missing[key]) {
                result.missing += 1;
                continue;
            }
            const image = await download(fetcher, item);
            if (image === 'missing') {
                result.missing += 1;
                // Not remembered, it is only tried again on the next run.
                await rememberMissing(dir, key, now()).catch(() => undefined);
                continue;
            }
            if (!image) {
                result.failed += 1;
                continue;
            }
            await store(dir, item, extensions[image.type], image.bytes);
            result.downloaded += 1;
        } catch {
            result.failed += 1;
        }
    }
    onProgress?.(
        `Demo artwork: ${result.downloaded} downloaded, ${result.skipped} already present, ${result.missing} missing at the source (retried after 7 days), ${result.failed} unavailable (retried on the next start).`,
    );
    return result;
}
