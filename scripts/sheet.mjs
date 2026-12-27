import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';

const usage = `Usage: npm run sheet -- <sheet.json> <out.png>
The JSON file: { "title": "...", "columns": ["Today", "A"], "rows": [
  { "name": "Library, 390 wide", "cells": [
    "today.png", { "label": "A: what changed", "picture": ["a.png", "a-3x.png"] } ] } ] }`;

const types = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
};

const picturePath = z.string().min(1);
// A cell is a picture, a labelled picture, several pictures stacked, or empty.
const cell = z.union([
    z.null(),
    picturePath,
    z.strictObject({
        label: z.string().optional(),
        picture: z.union([picturePath, z.array(picturePath).min(1)]),
    }),
]);
const sheetSchema = z.strictObject({
    title: z.string().optional(),
    columns: z.array(z.string()).min(1),
    rows: z
        .array(z.strictObject({ name: z.string(), cells: z.array(cell) }))
        .min(1),
});

/**
 * Reads the sheet in `file`, with the picture paths resolved against `cwd`;
 * throws when the input is not a sheet or a picture is missing.
 */
export function loadSheet(file, cwd = process.cwd()) {
    const parsed = sheetSchema.safeParse(
        JSON.parse(readFileSync(file, 'utf8')),
    );
    if (!parsed.success)
        throw new Error(
            `${file} is not a sheet:\n${z.prettifyError(parsed.error)}\n${usage}`,
        );
    const { title, columns, rows } = parsed.data;
    const unusable = [];
    const resolved = rows.map(({ name, cells }) => {
        if (cells.length > columns.length)
            throw new Error(
                `Row "${name}" has more cells than the sheet has columns.`,
            );
        return {
            name,
            // A row may stop early: its last cells are then empty.
            cells: columns.map((_, index) => {
                const given = cells[index] ?? null;
                if (given === null) return null;
                const { label, picture } =
                    typeof given === 'string' ? { picture: given } : given;
                const pictures = [picture].flat().map((path) => {
                    const full = resolve(cwd, path);
                    if (
                        !Object.hasOwn(types, extname(full).toLowerCase()) ||
                        !existsSync(full) ||
                        !statSync(full).isFile()
                    )
                        unusable.push(full);
                    return full;
                });
                return { label, pictures };
            }),
        };
    });
    if (unusable.length > 0)
        throw new Error(
            `No PNG or JPEG picture at:\n${[...new Set(unusable)].join('\n')}`,
        );
    return { title, columns, rows: resolved };
}

const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapeHtml = (text) => text.replace(/[&<>"]/gu, (c) => escapes[c]);

// A cell is as wide as its widest picture, so a long label wraps above it.
const style = `
    body { margin: 0; padding: 24px; width: max-content; background: #fff;
        color: #111; font: 16px/1.4 Arial, sans-serif; }
    h1 { margin: 0 0 16px; font-size: 20px; }
    table { border-collapse: collapse; }
    th, td { padding: 8px 14px; text-align: left; vertical-align: top; }
    tr { border-top: 1px solid #ccc; }
    tbody th { white-space: pre-line; font-size: 15px; }
    .cell { width: min-content; min-width: 240px; }
    .label { margin-bottom: 6px; }
    img { display: block; max-width: none; }
    img + img { margin-top: 8px; }`;

function sheetHtml({ title, columns, rows }) {
    const picture = (path) =>
        `<img alt="" src="data:${types[extname(path).toLowerCase()]};base64,${readFileSync(path).toString('base64')}">`;
    const cellHtml = (cell) =>
        cell
            ? `<td><div class="cell">${cell.label ? `<div class="label">${escapeHtml(cell.label)}</div>` : ''}${cell.pictures.map(picture).join('')}</div></td>`
            : '<td></td>';
    return `<!doctype html><meta charset="utf-8"><style>${style}</style>
${title ? `<h1>${escapeHtml(title)}</h1>` : ''}
<table><thead><tr><th></th>${columns.map((column) => `<th>${escapeHtml(column)}</th>`).join('')}</tr></thead>
<tbody>${rows.map(({ name, cells }) => `<tr><th>${escapeHtml(name)}</th>${cells.map(cellHtml).join('')}</tr>`).join('')}</tbody></table>`;
}

/** Shows a loaded sheet on a Playwright page, with every picture decoded. */
export async function showSheet(page, sheet) {
    await page.setContent(sheetHtml(sheet));
    await page.evaluate(() =>
        Promise.all([...document.images].map((image) => image.decode())),
    );
}

async function main() {
    const [input, out, ...rest] = process.argv.slice(2);
    if (!input || !out || rest.length > 0) throw new Error(usage);
    // Loads first, so that a missing picture leaves nothing behind.
    const sheet = loadSheet(resolve(input));
    const { chromium } = await import('playwright');
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({
            viewport: { width: 800, height: 600 },
        });
        await showSheet(page, sheet);
        const file = resolve(out);
        mkdirSync(dirname(file), { recursive: true });
        await page.screenshot({ path: file, fullPage: true });
        console.log(file);
    } finally {
        await browser.close();
    }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    main().catch((error) => {
        console.error(error instanceof Error ? error.message : error);
        process.exit(1);
    });
}
