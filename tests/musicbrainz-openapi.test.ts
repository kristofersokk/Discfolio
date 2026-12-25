import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

// A promisified execFile cannot pass the windowsHide option, so wrap it here.
function run(file: string, args: string[]) {
    return new Promise<{ stdout: string; stderr: string }>((resolve, reject) =>
        execFile(
            file,
            args,
            { windowsHide: true, encoding: 'utf8' },
            (error, stdout, stderr) =>
                error
                    ? reject(Object.assign(error, { stdout, stderr }))
                    : resolve({ stdout, stderr }),
        ),
    );
}
const downloadScript = fileURLToPath(
    new URL('../scripts/download-musicbrainz-openapi.mjs', import.meta.url),
);
const entities = ['releases', 'release-groups', 'artists', 'urls'];

function openapiFile(title: string) {
    return `openapi: 3.2.0\ninfo:\n  title: ${title}\n  version: '2.0'\npaths: {}\n`;
}

async function serve(
    respond: (path: string) => { status: number; body: string },
): Promise<{ server: Server; url: string; requested: string[] }> {
    const requested: string[] = [];
    const server = createServer((request, response) => {
        const path = request.url ?? '';
        requested.push(path);
        const { status, body } = respond(path);
        response.writeHead(status, { 'content-type': 'application/yaml' });
        response.end(body);
    });
    await new Promise<void>((resolve) =>
        server.listen(0, '127.0.0.1', resolve),
    );
    const { port } = server.address() as AddressInfo;
    return { server, url: `http://127.0.0.1:${port}/`, requested };
}

test('the download script saves the OpenAPI file of each entity Discfolio calls', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-openapi-'));
    const { server, url, requested } = await serve((path) => ({
        status: 200,
        body: openapiFile(path),
    }));
    try {
        await run(process.execPath, [
            downloadScript,
            '--base-url',
            url,
            '--directory',
            directory,
        ]);

        assert.deepEqual(requested.toSorted(), [
            '/musicbrainz-artists-api-openapi.yml',
            '/musicbrainz-release-groups-api-openapi.yml',
            '/musicbrainz-releases-api-openapi.yml',
            '/musicbrainz-urls-api-openapi.yml',
        ]);
        for (const entity of entities) {
            assert.equal(
                readFileSync(join(directory, `${entity}.yml`), 'utf8'),
                openapiFile(`/musicbrainz-${entity}-api-openapi.yml`),
            );
        }
    } finally {
        server.close();
        rmSync(directory, { recursive: true, force: true });
    }
});

test('the download script writes nothing when any file fails to download', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-openapi-'));
    const { server, url } = await serve((path) =>
        path.includes('urls')
            ? { status: 404, body: 'Not found' }
            : { status: 200, body: openapiFile(path) },
    );
    try {
        await assert.rejects(
            run(process.execPath, [
                downloadScript,
                '--base-url',
                url,
                '--directory',
                directory,
            ]),
            (error: Error & { stderr: string }) =>
                /musicbrainz-urls-api-openapi\.yml.*404/.test(error.stderr),
        );
        for (const entity of entities) {
            assert.equal(existsSync(join(directory, `${entity}.yml`)), false);
        }
    } finally {
        server.close();
        rmSync(directory, { recursive: true, force: true });
    }
});

test('the download script refuses a file that is not an OpenAPI document', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-openapi-'));
    const { server, url } = await serve((path) =>
        path.includes('artists')
            ? { status: 200, body: '<html>Maintenance</html>' }
            : { status: 200, body: openapiFile(path) },
    );
    try {
        await assert.rejects(
            run(process.execPath, [
                downloadScript,
                '--base-url',
                url,
                '--directory',
                directory,
            ]),
            (error: Error & { stderr: string }) =>
                /musicbrainz-artists-api-openapi\.yml.*not an OpenAPI/.test(
                    error.stderr,
                ),
        );
        assert.equal(existsSync(join(directory, 'releases.yml')), false);
    } finally {
        server.close();
        rmSync(directory, { recursive: true, force: true });
    }
});

const generateScript = fileURLToPath(
    new URL('../scripts/generate-musicbrainz-schemas.mjs', import.meta.url),
);
const committedSchemas = fileURLToPath(
    new URL('../src/catalog/musicbrainz-schemas.gen.ts', import.meta.url),
);

test('the committed MusicBrainz schemas are what the generator produces from the committed OpenAPI files and overlay', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-schemas-'));
    try {
        const output = join(directory, 'musicbrainz-schemas.gen.ts');
        await run(process.execPath, [generateScript, '--output', output]);
        assert.equal(
            readFileSync(output, 'utf8'),
            readFileSync(committedSchemas, 'utf8'),
            'The generated MusicBrainz schemas are stale or were edited by hand. Run `npm run musicbrainz:generate`.',
        );
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
});

test('the generator refuses OpenAPI files that disagree about a shared component', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-schemas-'));
    try {
        const input = join(directory, 'apis-io');
        mkdirSync(input);
        const document = (title: string) =>
            `openapi: 3.2.0\ninfo:\n  title: t\n  version: '2.0'\npaths: {}\ncomponents:\n  schemas:\n    Tag:\n      type: object\n      properties:\n        ${title}:\n          type: string\n`;
        writeFileSync(join(input, 'artists.yml'), document('name'));
        writeFileSync(join(input, 'releases.yml'), document('label'));
        writeFileSync(join(directory, 'overlay.yml'), '{}\n');
        const output = join(directory, 'schemas.gen.ts');

        await assert.rejects(
            run(process.execPath, [
                generateScript,
                '--input',
                input,
                '--overlay',
                join(directory, 'overlay.yml'),
                '--output',
                output,
            ]),
            (error: Error & { stderr: string }) =>
                /releases\.yml and artists\.yml define different schemas Tag/.test(
                    error.stderr,
                ),
        );
        assert.equal(existsSync(output), false);
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
});
