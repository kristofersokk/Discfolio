import { mkdir, rename, writeFile } from 'node:fs/promises';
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
 * downloaded cover, the Artist's verified image (the app's image JSON, with
 * its real credit and licence), or a 404 so the app shows its placeholder.
 *
 * @param {string} dir
 * @param {string} artworkPath
 * @returns {{ status: number, contentType?: string, body?: Buffer }}
 */
export function artworkResponse(dir, artworkPath) {
    const match = new RegExp(
        `^(?:(release-group|release)/(${idPattern})/front-250|(artist)/(${idPattern})/image)$`,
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

async function download(fetcher, item) {
    return getImage(
        fetcher,
        `https://coverartarchive.org/${item.kind}/${item.id}/front-250`,
    );
}

/**
 * Downloads each item's image into `dir` unless it is already there. Never
 * throws: an item that cannot be fetched counts as failed and is tried again
 * on the next run. Artist images come from `loadArtistImage`, the app's own
 * verified loader (licence and identity checks, MusicBrainz rate limit), and
 * are stored as its JSON. Once it throws (for example MusicBrainz is busy),
 * the remaining Artists are skipped for this run.
 *
 * @param {{ dir: string, items: readonly { kind: 'release-group' | 'release' | 'artist', id: string }[], fetcher?: (url: string) => Promise<Response>, loadArtistImage?: (id: string) => Promise<import('../src/catalog/artist-image.ts').VerifiedArtistImage | null>, onProgress?: (message: string) => void }} options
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
}) {
    const result = { downloaded: 0, skipped: 0, failed: 0 };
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
                await mkdir(join(dir, item.kind), { recursive: true });
                const path = join(dir, item.kind, `${item.id}.json`);
                await writeFile(`${path}.part`, JSON.stringify(image));
                await rename(`${path}.part`, path);
                result.downloaded += 1;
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
