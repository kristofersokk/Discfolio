import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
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
const userAgent =
    'Discfolio-demo/0.1.0 ( https://github.com/kristofersokk/Discfolio )';

/** Where the downloaded images live: gitignored, and kept across demo runs. */
export function demoArtworkDirectory(root) {
    return join(root, '.scratch', 'demo-artwork');
}

function existingFile(dir, kind, id) {
    for (const ext of Object.keys(contentTypes)) {
        const path = join(dir, kind, `${id}.${ext}`);
        if (existsSync(path)) return { path, contentType: contentTypes[ext] };
    }
    return null;
}

/**
 * The mock artwork service's answer for a path below `/artwork/`: the
 * downloaded image, or a 404 so the app shows its placeholder.
 *
 * @param {string} dir
 * @param {string} artworkPath
 * @returns {{ status: number, contentType?: string, body?: Buffer }}
 */
export function artworkResponse(dir, artworkPath) {
    const match = new RegExp(
        `^(?:(release-group|release)/(${idPattern})/front-250|(artist)/(${idPattern})/portrait)$`,
        'iu',
    ).exec(artworkPath);
    if (!match) return { status: 404 };
    const kind = match[1] ?? match[3];
    const id = (match[2] ?? match[4]).toLowerCase();
    const file = existingFile(dir, kind, id);
    if (!file) return { status: 404 };
    return {
        status: 200,
        contentType: file.contentType,
        body: readFileSync(file.path),
    };
}

async function getImage(fetcher, url) {
    const response = await fetcher(url);
    if (!response.ok) return null;
    const type = response.headers
        .get('content-type')
        ?.split(';')[0]
        ?.trim()
        .toLowerCase();
    if (!type || !extensions[type]) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    return bytes.length ? { type, bytes } : null;
}

async function getJson(fetcher, url) {
    const response = await fetcher(url);
    if (!response.ok) return null;
    return response.json();
}

async function portraitUrl(fetcher, id) {
    const artist = await getJson(
        fetcher,
        `https://musicbrainz.org/ws/2/artist/${id}?inc=url-rels&fmt=json`,
    );
    const wikidata = (artist?.relations ?? []).find(
        (relation) => relation.type === 'wikidata',
    )?.url?.resource;
    const item = /^https:\/\/www\.wikidata\.org\/wiki\/(Q[1-9][0-9]*)$/u.exec(
        wikidata ?? '',
    )?.[1];
    if (!item) return null;
    const entities = await getJson(
        fetcher,
        `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${item}&props=claims&format=json`,
    );
    const claim = (entities?.entities?.[item]?.claims?.P18 ?? []).find(
        (value) => value.rank !== 'deprecated',
    );
    const name = claim?.mainsnak?.datavalue?.value;
    return typeof name === 'string'
        ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(name)}?width=250`
        : null;
}

async function download(fetcher, item) {
    const url =
        item.kind === 'artist'
            ? await portraitUrl(fetcher, item.id)
            : `https://coverartarchive.org/${item.kind}/${item.id}/front-250`;
    if (!url) return null;
    return getImage(fetcher, url);
}

/**
 * Downloads each item's image into `dir` unless it is already there. Never
 * throws: an item that cannot be fetched counts as failed and is tried again
 * on the next run.
 *
 * @param {{ dir: string, items: readonly { kind: 'release-group' | 'release' | 'artist', id: string }[], fetcher?: (url: string) => Promise<Response>, onProgress?: (message: string) => void }} options
 */
export async function downloadDemoArtwork({
    dir,
    items,
    fetcher = (url) =>
        fetch(url, {
            headers: { 'User-Agent': userAgent },
            signal: AbortSignal.timeout(15_000),
        }),
    onProgress,
}) {
    const result = { downloaded: 0, skipped: 0, failed: 0 };
    for (const item of items) {
        try {
            if (existingFile(dir, item.kind, item.id)) {
                result.skipped += 1;
                continue;
            }
            const image = await download(fetcher, item);
            if (!image) {
                result.failed += 1;
                continue;
            }
            await mkdir(join(dir, item.kind), { recursive: true });
            const path = join(
                dir,
                item.kind,
                `${item.id}.${extensions[image.type]}`,
            );
            await writeFile(`${path}.part`, image.bytes);
            await rename(`${path}.part`, path);
            result.downloaded += 1;
        } catch {
            result.failed += 1;
        }
    }
    onProgress?.(
        `Demo artwork: ${result.downloaded} downloaded, ${result.skipped} already present, ${result.failed} unavailable (retried on the next start).`,
    );
    return result;
}
