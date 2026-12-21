// Downloads the MusicBrainz OpenAPI files published by apis.io into
// openapi/musicbrainz/apis-io/, one file per entity that Discfolio calls. The
// files are committed unchanged so that upstream changes show up in review;
// corrections belong in openapi/musicbrainz/overlay.yml. Run
// `npm run musicbrainz:generate` afterwards to regenerate the Zod schemas.
//
// Usage: node scripts/download-musicbrainz-openapi.mjs
//            [--base-url <url>] [--directory <path>]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { parse } from 'yaml';

// Add an entity here when the MusicBrainz client starts calling it.
const MUSICBRAINZ_OPENAPI_ENTITIES = [
    'releases',
    'release-groups',
    'artists',
    'urls',
];

const { values: options } = parseArgs({
    options: {
        'base-url': {
            type: 'string',
            default: 'https://artifacts.apis.io/musicbrainz/openapi/',
        },
        directory: {
            type: 'string',
            default: join(
                import.meta.dirname,
                '..',
                'openapi',
                'musicbrainz',
                'apis-io',
            ),
        },
    },
});

async function download(entity) {
    const name = `musicbrainz-${entity}-api-openapi.yml`;
    const url = new URL(name, options['base-url']);
    const response = await fetch(url);
    if (!response.ok)
        throw new Error(
            `Downloading ${url} failed with HTTP ${response.status}.`,
        );
    const text = await response.text();
    let document;
    try {
        document = parse(text);
    } catch {
        document = null;
    }
    if (
        typeof document?.openapi !== 'string' ||
        typeof document.paths !== 'object'
    )
        throw new Error(`Downloaded ${url} is not an OpenAPI document.`);
    return { entity, text };
}

try {
    // Download everything before writing anything, so that a failure never
    // leaves a mix of old and new files.
    const files = await Promise.all(MUSICBRAINZ_OPENAPI_ENTITIES.map(download));
    mkdirSync(options.directory, { recursive: true });
    for (const { entity, text } of files)
        writeFileSync(join(options.directory, `${entity}.yml`), text);
    console.log(
        `Downloaded ${files.length} MusicBrainz OpenAPI files to ${options.directory}.`,
    );
} catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
}
