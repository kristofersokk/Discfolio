// Reads and writes the statuses in docs/epics: a ticket's `**Status:**` line,
// an epic spec's `Status:` line, and their rows in the epic maps. Used by
// `npm run status` and by the status check in `npm run check`.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

// triage-labels.md plus `claimed` and `resolved` from issue-tracker.md.
export const validStatuses = [
    'needs-triage',
    'needs-info',
    'ready-for-agent',
    'ready-for-human',
    'wontfix',
    'claimed',
    'resolved',
];

const statusLine = /^(\*\*Status:\*\*|Status:)[ \t]*(.*?)[ \t]*$/mu;

function read(path) {
    return readFileSync(path, 'utf8');
}

function directories(path) {
    return readdirSync(path, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort();
}

function markdownFiles(path) {
    if (!existsSync(path)) return [];
    return readdirSync(path)
        .filter((name) => name.endsWith('.md'))
        .sort();
}

function fileStatus(path) {
    return statusLine.exec(read(path))?.[2] ?? null;
}

// Table rows, or numbered list items ending `- status`, that link to a ticket
// or spec; a table row has its status in the last cell.
// `target` is the epic-relative link target, e.g. `./issues/01-x.md`.
function tableRows(text) {
    const rows = [];
    text.split(/\r?\n/u).forEach((line, index) => {
        const item = /^\d+\. .*\]\(([^)]+)\) - (\S+)\s*$/u.exec(line);
        if (item && validStatuses.includes(item[2])) {
            rows.push({
                line: index,
                target: item[1],
                status: item[2],
                list: true,
            });
            return;
        }
        if (!line.startsWith('|')) return;
        const cells = line.split('|');
        const link = /\]\(([^)]+)\)/u.exec(cells[1] ?? '');
        if (!link) return;
        const status = cells.at(-2)?.trim() ?? '';
        rows.push({ line: index, target: link[1], status });
    });
    return rows;
}

const ticketTarget = /(?:^|\/)(\d+)-[^/]*\.md$/u;

// Every epic, ticket and map row under `root` (the docs/epics folder).
export function loadEpics(root) {
    const mainMapPath = join(root, 'map.md');
    const mainRows = existsSync(mainMapPath)
        ? tableRows(read(mainMapPath))
        : [];
    const epics = [];
    for (const name of directories(root)) {
        const number = /^(\d+)-/u.exec(name)?.[1];
        if (!number) continue;
        const dir = join(root, name);
        const mapPath = join(dir, 'map.md');
        const mapRows = existsSync(mapPath) ? tableRows(read(mapPath)) : [];
        const tickets = markdownFiles(join(dir, 'issues')).map((file) => {
            const ticketNumber = /^(\d+)-/u.exec(file)?.[1] ?? file;
            const path = join(dir, 'issues', file);
            return {
                number: ticketNumber,
                path,
                status: fileStatus(path),
                mapRow: mapRows.find(
                    (row) =>
                        row.target.endsWith(`issues/${file}`) &&
                        ticketTarget.test(row.target),
                ),
                followUp: mainRows.find((row) =>
                    row.target.endsWith(`${name}/issues/${file}`),
                ),
            };
        });
        const specPath = join(dir, 'spec.md');
        epics.push({
            number,
            name,
            dir,
            specPath,
            specStatus: existsSync(specPath) ? fileStatus(specPath) : null,
            mapPath,
            mainRow: mainRows.find((row) =>
                row.target.endsWith(`${name}/spec.md`),
            ),
            tickets,
        });
    }
    return { root, mainMapPath, epics };
}

// Messages naming both files and both statuses for every disagreement.
export function findMismatches(root) {
    const { epics, mainMapPath } = loadEpics(root);
    const shown = (path) => relative(process.cwd(), path).replaceAll('\\', '/');
    const problems = [];
    const compare = (aPath, aStatus, bPath, bStatus) => {
        if (aStatus !== bStatus)
            problems.push(
                `${shown(aPath)} says ${aStatus ?? 'nothing'} but ${shown(bPath)} says ${bStatus ?? 'nothing'}`,
            );
    };
    for (const epic of epics) {
        compare(
            epic.specPath,
            epic.specStatus,
            mainMapPath,
            epic.mainRow?.status,
        );
        for (const ticket of epic.tickets) {
            compare(
                ticket.path,
                ticket.status,
                epic.mapPath,
                ticket.mapRow?.status,
            );
            if (
                !ticket.followUp &&
                epic.specStatus === 'resolved' &&
                ticket.status !== null &&
                !['resolved', 'wontfix'].includes(ticket.status)
            )
                problems.push(
                    `${shown(mainMapPath)} has no row under Open follow-ups for ticket ${epic.number}/${ticket.number} (${ticket.status}) in resolved epic ${epic.number}`,
                );
            if (ticket.followUp)
                compare(
                    ticket.path,
                    ticket.status,
                    mainMapPath,
                    ticket.followUp.status,
                );
        }
    }
    return problems;
}

// Messages for the `integration/NN-*` branches whose epic `mainMap`, the text of
// the epic map on `main`, shows as neither claimed nor resolved.
export function findUnclaimedEpics(mainMap, branches) {
    const rows = tableRows(mainMap);
    const problems = [];
    for (const branch of branches) {
        const number = /^integration\/(\d+)-/u.exec(branch)?.[1];
        if (!number) continue;
        const status = rows.find((row) => {
            const epic = /(?:^|\/)(\d+)-[^/]*\/spec\.md$/u.exec(row.target);
            return Number(epic?.[1]) === Number(number);
        })?.status;
        if (status === 'claimed' || status === 'resolved') continue;
        problems.push(
            `${branch} exists, but the epic map on main shows epic ${number} as ${status ?? 'nothing'}, not claimed: run \`npm run status -- ${number} claimed\` and commit it to main`,
        );
    }
    return problems;
}

// Replaces the status in table row `lineIndex`, keeping the column width. When
// the new status is wider than its column, widens the column in the whole table.
function setRowStatus(lines, lineIndex, status) {
    if (!lines[lineIndex].startsWith('|')) {
        lines[lineIndex] = lines[lineIndex].replace(
            / - \S+(\s*)$/u,
            ` - ${status}$1`,
        );
        return;
    }
    const cells = lines[lineIndex].split('|');
    cells[cells.length - 2] = ` ${status} `;
    lines[lineIndex] = cells.join('|');
    let start = lineIndex;
    while (start > 0 && lines[start - 1].startsWith('|')) start -= 1;
    let end = lineIndex;
    while (end < lines.length - 1 && lines[end + 1].startsWith('|')) end += 1;
    const statusCell = (line) => line.split('|').at(-2);
    const separator = (line) => /^\s*:?-+:?\s*$/u.test(statusCell(line));
    let width = 0;
    for (let i = start; i <= end; i += 1)
        if (!separator(lines[i]))
            width = Math.max(width, statusCell(lines[i]).trim().length);
    for (let i = start; i <= end; i += 1) {
        const parts = lines[i].split('|');
        parts[parts.length - 2] = separator(lines[i])
            ? ` ${'-'.repeat(width)} `
            : ` ${statusCell(lines[i]).trim().padEnd(width)} `;
        lines[i] = parts.join('|');
    }
}

function editFile(path, edit) {
    const text = read(path);
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const lines = text.split(/\r?\n/u);
    edit(lines);
    writeFileSync(path, lines.join(eol));
}

function setStatusLine(path, status) {
    const text = read(path);
    writeFileSync(
        path,
        text.replace(statusLine, (_, prefix) => `${prefix} ${status}`),
    );
}

function removeRow(lines, lineIndex) {
    lines.splice(lineIndex, 1);
}

// `reference` is `NN/MM` for a ticket or `NN` for an epic. Returns the files
// changed. A ticket set to `resolved` or `wontfix` leaves the main map's open
// follow-ups table. `warn` gets a message for each map row that is missing.
// Throws an Error with a plain message when the input is wrong.
/** @param {(message: string) => void} [warn] */
export function setStatus(root, reference, status, warn = () => {}) {
    if (!validStatuses.includes(status))
        throw new Error(
            `Unknown status "${status}". Use one of: ${validStatuses.join(', ')}`,
        );
    const match = /^(\d+)(?:\/(\d+))?$/u.exec(reference);
    if (!match) throw new Error(`Expected NN or NN/MM, got "${reference}"`);
    const { epics, mainMapPath } = loadEpics(root);
    const epic = epics.find((item) => Number(item.number) === Number(match[1]));
    if (!epic) throw new Error(`No epic ${match[1]} under ${root}`);
    const changed = [];
    const shown = (path) => relative(process.cwd(), path).replaceAll('\\', '/');
    const updateRow = (path, row, what) => {
        if (!row) {
            if (what) warn(`warning: ${shown(path)} has no row for ${what}`);
            return;
        }
        editFile(path, (lines) => setRowStatus(lines, row.line, status));
        changed.push(path);
    };
    if (match[2] === undefined) {
        if (epic.specStatus === null)
            throw new Error(`${epic.specPath} has no Status line`);
        setStatusLine(epic.specPath, status);
        changed.push(epic.specPath);
        updateRow(mainMapPath, epic.mainRow, `epic ${epic.number}`);
        return changed;
    }
    const ticket = epic.tickets.find(
        (item) => Number(item.number) === Number(match[2]),
    );
    if (!ticket) throw new Error(`No ticket ${reference} under ${root}`);
    if (ticket.status === null)
        throw new Error(`${ticket.path} has no Status line`);
    setStatusLine(ticket.path, status);
    changed.push(ticket.path);
    updateRow(epic.mapPath, ticket.mapRow, `ticket ${reference}`);
    if (status === 'resolved' || status === 'wontfix') {
        if (ticket.followUp) {
            editFile(mainMapPath, (lines) =>
                removeRow(lines, ticket.followUp.line),
            );
            changed.push(mainMapPath);
        }
    } else {
        updateRow(mainMapPath, ticket.followUp);
    }
    return changed;
}
