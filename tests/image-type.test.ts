import assert from 'node:assert/strict';
import { test } from 'node:test';
import { imageTypeOf } from '@/lib/image-type';

const typeOf = (bytes: string) =>
    imageTypeOf(Buffer.from(bytes, 'latin1').toString('base64'));

test('the first bytes tell the accepted image types apart', () => {
    for (const [bytes, type] of [
        ['\xff\xd8\xff\xe0rest', 'image/jpeg'],
        ['\x89PNG\r\n\x1a\nrest', 'image/png'],
        ['GIF87arest', 'image/gif'],
        ['GIF89arest', 'image/gif'],
        ['RIFF\x24\x00\x00\x00WEBPVP8 ', 'image/webp'],
    ] as const)
        assert.equal(typeOf(bytes), type);
});

test('other or cut off first bytes are no accepted image', () => {
    for (const bytes of [
        '',
        '\xff\xd8',
        '\x89PNG',
        'GIF88a',
        'RIFF\x24\x00\x00\x00WAVEfmt ',
        'RIFF\x24\x00\x00\x00WEB',
        '<svg xmlns="http://www.w3.org/2000/svg"/>',
        ' \xff\xd8\xff',
    ])
        assert.equal(typeOf(bytes), null, JSON.stringify(bytes));
});
