import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timeAgo } from '@/app/search/time-ago';

const now = Date.parse('2026-12-27T12:00:00.000Z');
const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;

test('timeAgo counts whole minutes, hours and days', () => {
    const cases: [number, string][] = [
        [0, 'less than a minute ago'],
        [minute - 1, 'less than a minute ago'],
        [minute, '1 minute ago'],
        [10 * minute, '10 minutes ago'],
        [hour - 1, '59 minutes ago'],
        [hour, '1 hour ago'],
        [day - 1, '23 hours ago'],
        [day, '1 day ago'],
        [2 * day + 5 * hour, '2 days ago'],
        // The server's clock may run ahead of the browser's.
        [-5 * minute, 'less than a minute ago'],
    ];
    for (const [age, expected] of cases)
        assert.equal(timeAgo(new Date(now - age).toISOString(), now), expected);
});
