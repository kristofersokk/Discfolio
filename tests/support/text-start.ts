import type { Locator } from 'playwright';

/**
 * How far from a field's left edge its text starts, in CSS pixels, read from
 * a screenshot: a select's text has no box of its own to measure. Two fields
 * are comparable when their texts start with the same letter.
 */
export async function textStart(field: Locator): Promise<number> {
    const image = (await field.screenshot({ scale: 'css' })).toString('base64');
    return field.page().evaluate(async (data) => {
        const bytes = Uint8Array.from(atob(data), (character) =>
            character.charCodeAt(0),
        );
        const bitmap = await createImageBitmap(
            new Blob([bytes], { type: 'image/png' }),
        );
        const { width, height } = bitmap;
        const context = new OffscreenCanvas(width, height).getContext('2d');
        if (!context) throw new Error('No canvas');
        context.drawImage(bitmap, 0, 0);
        const { data: pixels } = context.getImageData(0, 0, width, height);
        const pixel = (x: number, y: number) =>
            pixels.subarray((y * width + x) * 4, (y * width + x) * 4 + 3);
        // Inside the border, away from the rounded corners.
        const background = pixel(4, Math.floor(height / 2));
        for (let x = 4; x < width; x++)
            for (let y = 8; y < height - 8; y++) {
                const difference = pixel(x, y).reduce(
                    (sum, value, channel) =>
                        sum + Math.abs(value - background[channel]!),
                    0,
                );
                if (difference > 120) return x;
            }
        throw new Error('The field shows no text');
    }, image);
}
