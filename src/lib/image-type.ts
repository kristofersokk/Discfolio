/**
 * The type that an image's first bytes show, or null when they are not those
 * of an accepted type. `data` is the image as stored, in base64. Whatever its
 * content type says, an image is stored and served only as this type.
 */
export function imageTypeOf(data: string): string | null {
    // 16 base64 characters hold the 12 bytes of the longest signature.
    const start = Buffer.from(data.slice(0, 16), 'base64').toString('latin1');
    if (start.startsWith('\xff\xd8\xff')) return 'image/jpeg';
    if (start.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
    if (/^GIF8[79]a/u.test(start)) return 'image/gif';
    // The four bytes after `RIFF` are the file's size.
    if (start.startsWith('RIFF') && start.startsWith('WEBP', 8))
        return 'image/webp';
    return null;
}
