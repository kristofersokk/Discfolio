// A `node --test` reporter for the log of a test run: the results as the spec
// reporter prints them. It also records the timings of timings-reporter.mjs,
// because Node.js adds so many listeners for each reporter that a third one
// makes it print a MaxListenersExceededWarning.
import { Readable } from 'node:stream';
import { spec } from 'node:test/reporters';
import { recordTimings } from './timings-reporter.mjs';

/** @param {AsyncIterable<import('node:test/reporters').TestEvent>} source */
export default async function* logReporter(source) {
    yield* Readable.from(recordTimings(source)).compose(new spec());
}
