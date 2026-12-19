import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GET } from '../src/app/api/artists/[id]/image/route.ts';

test('the artist image endpoint rejects invalid identities', async () => {
    const response = await GET(new Request('http://localhost/image'), {
        params: Promise.resolve({ id: 'not-an-artist-id' }),
    });
    assert.equal(response.status, 400);
});
