// A `node --test` reporter that records how long each test file took, slowest
// first, in .scratch/check-logs/test-timings.json. It prints nothing, so it
// runs beside the reporter that prints the results.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const path = join('.scratch', 'check-logs', 'test-timings.json');

// The file is rewritten after every test file, so an interrupted run keeps the
// timings it got to.
/** @param {AsyncIterable<import('node:test/reporters').TestEvent>} source */
export default async function* timingsReporter(source) {
    /** @type {{ file: string, seconds: number, passed: boolean }[]} */
    const timings = [];
    const write = () => {
        mkdirSync(join(path, '..'), { recursive: true });
        writeFileSync(path, `${JSON.stringify(timings, null, 4)}\n`);
    };
    write();
    for await (const { type, data } of source) {
        // Besides its tests, each file completes as a top-level test named
        // after it, which lasts as long as the file's process.
        if (
            type !== 'test:complete' ||
            data.nesting !== 0 ||
            !data.file ||
            resolve(data.name) !== resolve(data.file)
        )
            continue;
        timings.push({
            file: relative('.', data.file).replaceAll('\\', '/'),
            seconds: Math.round(data.details.duration_ms) / 1000,
            passed: data.details.passed,
        });
        timings.sort((a, b) => b.seconds - a.seconds);
        write();
    }
    yield* [];
}
