// Reads and writes the statuses in docs/epics: a ticket's `**Status:**` line,
// an epic spec's `Status:` line, and their rows in the epic maps. Used by
// `npm run status` and by the status check in `npm run check`.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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

function requireValidStatus(status) {
    if (!validStatuses.includes(status))
        throw new Error(
            `Unknown status "${status}". Use one of: ${validStatuses.join(', ')}`,
        );
}

// An issue with any other status, `claimed` included, is still open work.
const closedStatuses = ['resolved', 'wontfix'];

function needsFollowUpRow(epic, ticket) {
    return (
        epic.specStatus === 'resolved' &&
        ticket.status !== null &&
        !closedStatuses.includes(ticket.status)
    );
}

const syncCommand = 'npm run status -- --sync';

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

// The heading without its number, or `fallback` for a file without a heading.
function titleOf(path, fallback) {
    return /^# (?:\d+: )?(.*?)\s*$/mu.exec(read(path))?.[1] ?? fallback;
}

function shown(path) {
    return relative(process.cwd(), path).replaceAll('\\', '/');
}

function cellsOf(row) {
    return row.split(/(?<!\\)\|/u);
}

const separatorRow = /^\|(?:\s*:?-+:?\s*\|)+\s*$/u;

// The tables in `lines`: the header line, unless the rows were cut off from it,
// the indexes of the rows, and which column is Status, counted from the end:
// -1 for the last one, the only place where a status is read or written.
function tablesOf(lines) {
    const tables = [];
    let index = 0;
    while (index < lines.length) {
        const start = index;
        while (lines[index]?.startsWith('|')) index += 1;
        if (index > start) {
            const hasHeader = separatorRow.test(lines[start + 1] ?? '');
            const names = cellsOf(lines[start])
                .slice(1, -1)
                .map((name) => name.trim());
            const status = names.lastIndexOf('Status');
            const first = start + (hasHeader ? 2 : 0);
            tables.push({
                start,
                header: hasHeader ? lines[start] : undefined,
                rows: Array.from(
                    { length: index - first },
                    (_, row) => first + row,
                ),
                statusColumn: hasHeader
                    ? status === -1
                        ? undefined
                        : status - names.length
                    : -1,
            });
        }
        index = Math.max(index, start + 1);
    }
    return tables;
}

function isMisplaced(table) {
    return table.statusColumn !== undefined && table.statusColumn !== -1;
}

function misplacedMessage(mapPath, header) {
    return `${shown(mapPath)}: Status is not the last column of the table ${compact(header)}: move it there, because statuses are only read and written in the last column`;
}

// Rows of tables with a Status column, or numbered list items ending
// `- status`, that link to a ticket or spec. `target` is the epic-relative link
// target, e.g. `./issues/01-x.md`; `misplacedIn` is the header of the row's
// table when Status is not its last column.
function tableRows(text) {
    const rows = [];
    const lines = text.split(/\r?\n/u);
    lines.forEach((line, index) => {
        const item = /^\d+\. .*\]\(([^)]+)\) - (\S+)\s*$/u.exec(line);
        if (item && validStatuses.includes(item[2]))
            rows.push({
                line: index,
                target: item[1],
                status: item[2],
                list: true,
            });
    });
    for (const table of tablesOf(lines)) {
        if (table.statusColumn === undefined) continue;
        for (const index of table.rows) {
            const cells = cellsOf(lines[index]);
            const link = /\]\(([^)]+)\)/u.exec(cells[1] ?? '');
            if (!link) continue;
            rows.push({
                line: index,
                target: link[1],
                status: cells.at(table.statusColumn - 1)?.trim() ?? '',
                misplacedIn: isMisplaced(table) ? table.header : undefined,
            });
        }
    }
    return rows;
}

// The row that `matches`, first of all one whose status can be written.
function findRow(rows, matches) {
    const found = rows.filter(matches);
    return found.find((row) => !row.misplacedIn) ?? found[0];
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
                mapRow: findRow(
                    mapRows,
                    (row) =>
                        row.target.endsWith(`issues/${file}`) &&
                        ticketTarget.test(row.target),
                ),
                followUp: findRow(mainRows, (row) =>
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
            mainRow: findRow(mainRows, (row) =>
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
    const problems = [];
    const compare = (path, status, mapPath, row) => {
        if (row?.misplacedIn) {
            problems.push(misplacedMessage(mapPath, row.misplacedIn));
            return;
        }
        if (status === row?.status) return;
        const says = `${shown(path)} says ${status ?? 'nothing'}`;
        if (!row)
            problems.push(
                `${says} but ${shown(mapPath)} has no row for it: add one`,
            );
        else
            problems.push(
                `${says} but ${shown(mapPath)} says ${row.status}${status === null ? '' : `: run \`${syncCommand}\``}`,
            );
    };
    const { section } = existsSync(mainMapPath)
        ? splitFollowUps(read(mainMapPath).split(/\r?\n/u))
        : { section: null };
    const misplaced = tablesOf(section ?? []).find(isMisplaced);
    for (const epic of epics) {
        compare(epic.specPath, epic.specStatus, mainMapPath, epic.mainRow);
        for (const ticket of epic.tickets) {
            compare(ticket.path, ticket.status, epic.mapPath, ticket.mapRow);
            if (!ticket.followUp && needsFollowUpRow(epic, ticket))
                problems.push(
                    misplaced
                        ? misplacedMessage(mainMapPath, misplaced.header)
                        : `${shown(mainMapPath)} has no row under Open follow-ups for ticket ${epic.number}/${ticket.number} (${ticket.status}) in resolved epic ${epic.number}: run \`${syncCommand}\``,
                );
            if (ticket.followUp)
                compare(
                    ticket.path,
                    ticket.status,
                    mainMapPath,
                    ticket.followUp,
                );
        }
    }
    return [...new Set(problems)];
}

// Messages for the `integration/NN-*` branches whose epic `mainMap`, the text of
// the epic map on `main`, shows as neither claimed nor resolved.
export function findUnclaimedEpics(mainMap, branches) {
    const rows = tableRows(mainMap);
    const problems = [];
    for (const branch of branches) {
        const number = /^integration\/(\d+)-/u.exec(branch)?.[1];
        if (!number) continue;
        const status = findRow(rows, (row) => {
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

// The specs and tickets whose status is one of `statuses`, in the order of the
// epic map: each spec before its tickets, and epics without a row last. Throws
// an Error with a plain message when a status is unknown or none is given.
/**
 * @param {string} root
 * @param {string[]} statuses
 */
export function listByStatus(root, statuses) {
    if (statuses.length === 0)
        throw new Error(
            `Name the statuses to list, one or more of: ${validStatuses.join(', ')}`,
        );
    for (const status of statuses) requireValidStatus(status);
    const byNumber = (a, b) => Number(a.number) - Number(b.number);
    const mapLine = (epic) => epic.mainRow?.line ?? Number.MAX_SAFE_INTEGER;
    const epics = loadEpics(root).epics.sort(
        (a, b) => mapLine(a) - mapLine(b) || byNumber(a, b),
    );
    return epics
        .flatMap((epic) => [
            {
                number: epic.number,
                status: epic.specStatus,
                path: epic.specPath,
            },
            ...epic.tickets.sort(byNumber).map((ticket) => ({
                number: `${epic.number}/${ticket.number}`,
                status: ticket.status,
                path: ticket.path,
            })),
        ])
        .filter((item) => statuses.includes(item.status))
        .map((item) => ({ ...item, title: titleOf(item.path, item.number) }));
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

// `reference` is `NN/MM` for a ticket or `NN` for an epic. Returns the files
// changed. A ticket set to `resolved` or `wontfix` leaves the main map's open
// follow-ups table, and that map is left as Oxfmt formats it. When an open
// ticket of a resolved epic has no row there, the main map is synced as
// `syncMaps` does. `warn` gets a message for each map row that is missing.
// Throws an Error with a plain message, before writing, when the input is wrong
// or the main map has conflict markers and rows would be added or removed.
/**
 * @param {string} root
 * @param {string} reference
 * @param {string} status
 * @param {(message: string) => void} [warn]
 */
export async function setStatus(root, reference, status, warn = () => {}) {
    requireValidStatus(status);
    const match = /^(\d+)(?:\/(\d+))?$/u.exec(reference);
    if (!match) throw new Error(`Expected NN or NN/MM, got "${reference}"`);
    const loaded = loadEpics(root);
    const { mainMapPath } = loaded;
    const epic = requireEpic(loaded, match[1]);
    const changed = [];
    const updateRow = (path, row, what) => {
        if (!row) {
            if (what) warn(`warning: ${shown(path)} has no row for ${what}`);
            return;
        }
        if (row.misplacedIn) {
            warn(`warning: ${misplacedMessage(path, row.misplacedIn)}`);
            return;
        }
        editFile(path, (lines) => setRowStatus(lines, row.line, status));
        changed.push(path);
    };
    const missesFollowUp = (ticket) =>
        existsSync(mainMapPath) &&
        !ticket.followUp &&
        needsFollowUpRow(epic, ticket);
    const writeMainMap = ({ writes, notes }) => {
        for (const [path, text] of writes) {
            writeFileSync(path, text);
            changed.push(path);
        }
        for (const note of new Set(notes)) warn(`warning: ${note}`);
    };
    if (match[2] === undefined) {
        if (epic.specStatus === null)
            throw new Error(`${epic.specPath} has no Status line`);
        if (status === 'resolved' && existsSync(mainMapPath))
            refuseConflicts([mainMapPath]);
        // Planned with the new status, before any file is written, so that a
        // refusal leaves everything as it was.
        epic.specStatus = status;
        const plan = epic.tickets.some(missesFollowUp)
            ? await planSync(loaded, [mainMapPath])
            : undefined;
        setStatusLine(epic.specPath, status);
        changed.push(epic.specPath);
        if (plan) writeMainMap(plan);
        else updateRow(mainMapPath, epic.mainRow, `epic ${epic.number}`);
        return changed;
    }
    const { ticket } = requireTicket(loaded, reference);
    ticket.status = status;
    const plan = missesFollowUp(ticket)
        ? await planSync(loaded, [mainMapPath])
        : undefined;
    const closes = closedStatuses.includes(status);
    let mapWithoutRow;
    if (closes && ticket.followUp && !ticket.followUp.misplacedIn) {
        refuseConflicts([mainMapPath]);
        const lines = read(mainMapPath)
            .split(/\r?\n/u)
            .toSpliced(ticket.followUp.line, 1);
        mapWithoutRow = await formatMap(mainMapPath, lines.join('\n'));
    }
    setStatusLine(ticket.path, status);
    changed.push(ticket.path);
    updateRow(epic.mapPath, ticket.mapRow, `ticket ${reference}`);
    if (mapWithoutRow !== undefined) {
        writeFileSync(mainMapPath, mapWithoutRow);
        changed.push(mainMapPath);
    } else if (plan) {
        writeMainMap(plan);
    } else {
        updateRow(mainMapPath, ticket.followUp);
    }
    return changed;
}

const conflictMarker = /^(?:<{7}|\|{7}|={7}|>{7})(?=\s|$)/mu;

// Lays out a map as `npm run format` does.
async function formatMap(path, text) {
    const { format } = await import('oxfmt');
    const config = JSON.parse(
        read(fileURLToPath(new URL('../.oxfmtrc.json', import.meta.url))),
    );
    delete config.$schema;
    delete config.ignorePatterns;
    const result = await format(path, text, config);
    if (result.errors.length > 0)
        throw new Error(
            `Formatting ${shown(path)} failed: ${result.errors.map((error) => error.message).join('; ')}`,
        );
    return result.code;
}

// The indexes of the rows, without headers, of every table in `lines` whose
// last column is Status. Rows cut off from their header count too.
function statusRowIndexes(lines) {
    return tablesOf(lines)
        .filter((table) => table.statusColumn === -1)
        .flatMap((table) => table.rows);
}

function withStatus(row, status) {
    const cells = cellsOf(row);
    cells[cells.length - 2] = ` ${status} `;
    return cells.join('|');
}

// A row as one short line for a message.
function compact(row) {
    return row.replace(/ {2,}/gu, ' ').trim();
}

// Splits the epic map around the lines under its Open follow-ups heading.
function splitFollowUps(lines) {
    const start =
        lines.findIndex((line) => /^## Open follow-ups\s*$/u.test(line)) + 1;
    if (start === 0) return { before: lines, section: null, after: [] };
    const next = lines.findIndex(
        (line, index) => index >= start && /^#{1,2} /u.test(line),
    );
    const end = next === -1 ? lines.length : next;
    return {
        before: lines.slice(0, start),
        section: lines.slice(start, end),
        after: lines.slice(end),
    };
}

// Every spec and ticket by its full path, with whether its status is one that
// can be copied to a map.
function linkableItems(epics) {
    const items = new Map();
    const add = (path, item) =>
        items.set(resolve(path), {
            ...item,
            path,
            known: validStatuses.includes(item.status),
        });
    for (const epic of epics) {
        if (existsSync(epic.specPath))
            add(epic.specPath, { name: epic.number, status: epic.specStatus });
        for (const ticket of epic.tickets)
            add(ticket.path, {
                name: `${epic.number}/${ticket.number}`,
                status: ticket.status,
                epic,
                ticket,
            });
    }
    return items;
}

function refuseConflicts(paths) {
    const conflicted = paths.filter((path) => conflictMarker.test(read(path)));
    if (conflicted.length > 0)
        throw new Error(
            `Remove the conflict markers first, keeping the rows of both sides once each: ${conflicted.map(shown).join(', ')}`,
        );
}

// `columns` is the number of columns of the table that gets the row.
function newFollowUpRow(root, item, columns) {
    const title = titleOf(item.path, item.name).replaceAll('|', '\\|');
    const target = relative(root, item.path).replaceAll('\\', '/');
    const between = '  |'.repeat(Math.max(columns - 2, 0));
    return `| [${item.name}: ${title}](${target}) |${between} ${item.status} |`;
}

// Sets every status cell in the epic map and the epics' own maps from the
// `Status:` line of the spec or ticket its row links, and rebuilds the epic
// map's Open follow-ups table from the open tickets of resolved epics. `changes`
// has a message for each change; `notes` one for each row or file that needs a
// look: rows that link no spec or ticket and duplicates are kept. The maps are
// left as Oxfmt formats them. Throws, before writing anything, when a file
// still has conflict markers.
/**
 * @param {string} root
 * @returns {Promise<{ changes: string[], notes: string[] }>}
 */
export async function syncMaps(root) {
    const loaded = loadEpics(root);
    const { epics, mainMapPath } = loaded;
    if (!existsSync(mainMapPath))
        throw new Error(`${shown(mainMapPath)} does not exist`);
    const mapPaths = [mainMapPath, ...epics.map((epic) => epic.mapPath)].filter(
        (path) => existsSync(path),
    );
    const { writes, changes, notes } = await planSync(loaded, mapPaths);
    for (const [path, text] of writes) writeFileSync(path, text);
    return { changes, notes: [...new Set(notes)] };
}

// What `syncMaps` does to the maps at `mapPaths`, with the statuses in
// `loaded`, without writing: `writes` has the path and new text of each map
// that changes.
async function planSync({ root, epics, mainMapPath }, mapPaths) {
    const changes = [];
    const notes = [];

    const items = linkableItems(epics);
    refuseConflicts([
        ...mapPaths,
        ...[...items.values()].map((item) => item.path),
    ]);

    for (const item of items.values()) {
        if (!item.known)
            notes.push(
                item.status === null
                    ? `${shown(item.path)} has no Status line: its rows are left as they are`
                    : `${shown(item.path)} has the unknown status "${item.status}": its rows are left as they are`,
            );
    }

    const linkedItem = (mapPath, target) =>
        items.get(resolve(dirname(mapPath), target.replace(/#.*$/u, '')));
    const rowItem = (mapPath, row) => {
        const target = /\]\(([^)]+)\)/u.exec(cellsOf(row)[1] ?? '')?.[1];
        return target === undefined ? undefined : linkedItem(mapPath, target);
    };
    const noteUnmatched = (mapPath, row) =>
        notes.push(
            `${shown(mapPath)}: kept a row that links no spec or ticket: ${compact(row)}`,
        );
    const noteDuplicates = (mapPath, found) => {
        for (const item of new Set(found)) {
            const count = found.filter((other) => other === item).length;
            if (count > 1)
                notes.push(
                    `${shown(mapPath)}: ${count} rows for ${item.name}: remove all but one`,
                );
        }
    };
    const updated = (mapPath, row, item) => {
        const old = cellsOf(row).at(-2)?.trim();
        if (!item.known || old === item.status) return row;
        changes.push(
            `${shown(mapPath)}: ${item.name} ${old || 'nothing'} -> ${item.status}`,
        );
        return withStatus(row, item.status);
    };

    // Updates `lines` in place and returns the items that have a row.
    const syncCells = (mapPath, lines) => {
        const found = [];
        for (const index of statusRowIndexes(lines)) {
            const item = rowItem(mapPath, lines[index]);
            if (!item) {
                noteUnmatched(mapPath, lines[index]);
                continue;
            }
            found.push(item);
            lines[index] = updated(mapPath, lines[index], item);
        }
        for (const row of tableRows(lines.join('\n'))) {
            if (!row.list) continue;
            const item = linkedItem(mapPath, row.target);
            if (!item) {
                noteUnmatched(mapPath, lines[row.line]);
                continue;
            }
            found.push(item);
            if (!item.known || row.status === item.status) continue;
            changes.push(
                `${shown(mapPath)}: ${item.name} ${row.status} -> ${item.status}`,
            );
            setRowStatus(lines, row.line, item.status);
        }
        noteDuplicates(mapPath, found);
        return found;
    };

    const order = [...items.values()]
        .filter((item) => item.ticket)
        .sort(
            (a, b) =>
                Number(a.epic.number) - Number(b.epic.number) ||
                Number(a.ticket.number) - Number(b.ticket.number),
        );

    const syncFollowUps = (section) => {
        const tables = tablesOf(section);
        const headed = tables.filter(
            (table) => table.header && table.statusColumn === -1,
        );
        const misplaced = tables.filter(isMisplaced);
        for (const { header } of misplaced)
            notes.push(misplacedMessage(mainMapPath, header));
        const other = headed.find(
            ({ header }) => compact(header) !== compact(headed[0].header),
        );
        if (other)
            notes.push(
                `${shown(mainMapPath)}: the tables under Open follow-ups have different columns, so they are not rebuilt: move the rows of ${compact(other.header)} to the first table`,
            );
        if (other || (misplaced.length > 0 && headed.length === 0)) {
            const lines = [...section];
            syncCells(mainMapPath, lines);
            return lines;
        }
        // The rows of a second table, left by a conflict, go to the first.
        const extraHeaders = headed
            .slice(1)
            .flatMap(({ start }) => [start, start + 1]);
        if (extraHeaders.length > 0)
            changes.push(
                `${shown(mainMapPath)}: merged a second Open follow-ups table into the first`,
            );
        const columns = headed[0] ? cellsOf(headed[0].header).length - 2 : 2;
        const indexes = statusRowIndexes(section);
        const matched = [];
        // Rows without a ticket stay at their place in the table.
        const unmatched = [];
        for (const index of indexes) {
            const row = section[index];
            const item = rowItem(mainMapPath, row);
            if (!item?.ticket) {
                noteUnmatched(mainMapPath, row);
                unmatched.push({
                    place: matched.length + unmatched.length,
                    row,
                });
                continue;
            }
            const epicItem = items.get(resolve(item.epic.specPath));
            if (
                item.known &&
                epicItem?.known &&
                !needsFollowUpRow(item.epic, item.ticket)
            ) {
                const reason = closedStatuses.includes(item.status)
                    ? item.status
                    : `epic ${item.epic.number} is ${epicItem.status}`;
                changes.push(
                    `${shown(mainMapPath)}: removed the follow-up row of ${item.name} (${reason}): ${compact(row)}`,
                );
                continue;
            }
            matched.push({ item, row: updated(mainMapPath, row, item) });
        }
        noteDuplicates(
            mainMapPath,
            matched.map(({ item }) => item),
        );
        const position = ({ item }) => order.indexOf(item);
        if (
            matched.some(
                (entry, index) =>
                    index > 0 && position(matched[index - 1]) > position(entry),
            )
        )
            changes.push(
                `${shown(mainMapPath)}: reordered the follow-up rows by ticket`,
            );
        for (const item of order) {
            if (!item.known || !needsFollowUpRow(item.epic, item.ticket))
                continue;
            if (matched.some((entry) => entry.item === item)) continue;
            matched.push({ item, row: newFollowUpRow(root, item, columns) });
            changes.push(
                `${shown(mainMapPath)}: added a follow-up row for ${item.name} (${item.status})`,
            );
        }
        const rows = matched
            .toSorted((a, b) => position(a) - position(b))
            .map(({ row }) => row);
        for (const { place, row } of unmatched) rows.splice(place, 0, row);

        const rest = section.filter(
            (_, index) =>
                !indexes.includes(index) && !extraHeaders.includes(index),
        );
        const separator = rest.findIndex(
            (line, index) =>
                separatorRow.test(line) &&
                cellsOf(rest[index - 1] ?? '')
                    .at(-2)
                    ?.trim() === 'Status',
        );
        if (separator !== -1) return rest.toSpliced(separator + 1, 0, ...rows);
        if (rows.length === 0) return section;
        return [
            ...rest,
            '',
            '| Issue | Status |',
            '| --- | --- |',
            ...rows,
            '',
        ];
    };

    const writes = [];
    for (const mapPath of mapPaths) {
        const text = read(mapPath);
        const changesBefore = changes.length;
        const lines = (await formatMap(mapPath, text)).split('\n');
        let result = lines;
        let found;
        if (mapPath === mainMapPath) {
            const { before, section, after } = splitFollowUps(lines);
            found = [
                ...syncCells(mapPath, before),
                ...syncCells(mapPath, after),
            ];
            const followUps = syncFollowUps(section ?? []);
            const heading =
                section === null && followUps.length > 0
                    ? ['', '## Open follow-ups']
                    : [];
            result = [...before, ...heading, ...followUps, ...after];
        } else found = syncCells(mapPath, lines);
        for (const item of items.values()) {
            const expected = item.ticket
                ? item.epic.mapPath === mapPath
                : mapPath === mainMapPath;
            if (!expected || found.includes(item)) continue;
            const misplacedIn = tableRows(result.join('\n')).find(
                (row) =>
                    row.misplacedIn && linkedItem(mapPath, row.target) === item,
            )?.misplacedIn;
            notes.push(
                misplacedIn
                    ? misplacedMessage(mapPath, misplacedIn)
                    : `${shown(mapPath)}: no row for ${item.name}, ${shown(item.path)}: add it`,
            );
        }
        const synced = await formatMap(mapPath, result.join('\n'));
        if (synced === text) continue;
        if (changes.length === changesBefore)
            changes.push(`${shown(mapPath)}: formatted`);
        writes.push([mapPath, synced]);
    }
    return { writes, changes, notes };
}

function requireEpic({ epics, root }, number) {
    if (!/^\d+$/u.test(number)) throw new Error(`Expected NN, got "${number}"`);
    const epic = epics.find((item) => Number(item.number) === Number(number));
    if (!epic) throw new Error(`No epic ${number} under ${shown(root)}`);
    return epic;
}

// The epic and ticket that `reference`, `NN/MM`, names.
function requireTicket(loaded, reference) {
    const [epicNumber, ticketNumber] = reference.split('/');
    const epic = requireEpic(loaded, epicNumber);
    const ticket = epic.tickets.find(
        (item) => Number(item.number) === Number(ticketNumber),
    );
    if (!ticket)
        throw new Error(`No ticket ${reference} under ${shown(loaded.root)}`);
    if (ticket.status === null)
        throw new Error(`${shown(ticket.path)} has no Status line`);
    return { epic, ticket };
}

// The lines of the epic map, the index of the row of `epic` and the names of
// the columns of its table.
function epicMapRow({ mainMapPath }, epic) {
    refuseConflicts([mainMapPath]);
    const row = epic.mainRow;
    if (!row)
        throw new Error(
            `${shown(mainMapPath)} has no row for epic ${epic.number}`,
        );
    if (row.misplacedIn)
        throw new Error(misplacedMessage(mainMapPath, row.misplacedIn));
    const lines = read(mainMapPath).split(/\r?\n/u);
    const table = tablesOf(lines).find((item) => item.rows.includes(row.line));
    const columns = cellsOf(table?.header ?? '')
        .slice(1, -1)
        .map((name) => name.trim());
    if (!columns.includes('Blocked by'))
        throw new Error(
            `${shown(mainMapPath)}: the table with epic ${epic.number} has no "Blocked by" column`,
        );
    return { lines, line: row.line, columns };
}

// The numbers in the Blocked by column of the epic map, by epic number.
function blockersInMap({ epics }, lines) {
    const tables = tablesOf(lines);
    const blockers = new Map();
    for (const { number, mainRow } of epics) {
        const table = tables.find((item) => item.rows.includes(mainRow?.line));
        const column = cellsOf(table?.header ?? '').findIndex(
            (name) => name.trim() === 'Blocked by',
        );
        if (column === -1) continue;
        const cell = cellsOf(lines[mainRow.line])[column] ?? '';
        blockers.set(Number(number), (cell.match(/\d+/gu) ?? []).map(Number));
    }
    return blockers;
}

// The shortest way from epic `number` through `blockedBy` and the blockers in
// the epic map back to the epic, or undefined when there is none.
function findCycle(loaded, lines, number, blockedBy) {
    const blockers = blockersInMap(loaded, lines);
    const start = Number(number);
    const seen = new Set();
    const paths = blockedBy.map((blocker) => [start, Number(blocker)]);
    // `paths` grows while it is read, so shorter paths come first.
    for (const path of paths) {
        const last = path.at(-1);
        if (last === start) return path;
        if (seen.has(last)) continue;
        seen.add(last);
        for (const next of blockers.get(last) ?? [])
            paths.push([...path, next]);
    }
    return undefined;
}

// The Blocked by cell for `epic`. `lines` are those of the epic map.
function blockersCell(loaded, lines, epic, blockedBy) {
    const numbers = blockedBy.map(
        (number) => requireEpic(loaded, number).number,
    );
    if (numbers.includes(epic.number))
        throw new Error(`Epic ${epic.number} cannot block itself`);
    const cycle = findCycle(loaded, lines, epic.number, numbers);
    if (cycle)
        throw new Error(
            `Epic ${epic.number} would wait for itself: ${cycle.map((number) => requireEpic(loaded, String(number)).number).join(' → ')}`,
        );
    return [...new Set(numbers)].join(', ');
}

// Adds a row for epic `number` to the epic map, right after the row of epic
// `after`, with the spec's title and status and the epics in `blockedBy` as its
// blockers. Changes no other epic's blockers. Returns the files changed. Throws
// an Error with a plain message, before writing, when the input is wrong.
/**
 * @param {string} root
 * @param {string} number
 * @param {{ after: string, blockedBy?: string[] }} options
 */
export async function addEpic(root, number, { after, blockedBy = [] }) {
    const loaded = loadEpics(root);
    const { mainMapPath } = loaded;
    const epic = requireEpic(loaded, number);
    if (!existsSync(epic.specPath))
        throw new Error(`${shown(epic.specPath)} does not exist`);
    if (epic.specStatus === null)
        throw new Error(`${shown(epic.specPath)} has no Status line`);
    requireValidStatus(epic.specStatus);
    if (epic.mainRow)
        throw new Error(
            `${shown(mainMapPath)} already has a row for epic ${epic.number}`,
        );
    const { lines, line, columns } = epicMapRow(
        loaded,
        requireEpic(loaded, after),
    );
    const blockers = blockersCell(loaded, lines, epic, blockedBy);
    const title = titleOf(epic.specPath, epic.name).replaceAll('|', '\\|');
    const cells = columns.map((name, index) => {
        if (index === 0)
            return `[${epic.number}: ${title}](${epic.name}/spec.md)`;
        if (name === 'Blocked by') return blockers;
        return name === 'Status' ? epic.specStatus : '';
    });
    lines.splice(line + 1, 0, `| ${cells.join(' | ')} |`);
    writeFileSync(mainMapPath, await formatMap(mainMapPath, lines.join('\n')));
    return [mainMapPath];
}

// Sets the blockers of epic `number` in the epic map to the epics in
// `blockedBy`, and changes no other row's. Returns the files changed. Throws an
// Error with a plain message, before writing, when the input is wrong.
/**
 * @param {string} root
 * @param {string} number
 * @param {string[]} blockedBy
 */
export async function setBlockers(root, number, blockedBy) {
    const loaded = loadEpics(root);
    const { mainMapPath } = loaded;
    const epic = requireEpic(loaded, number);
    const { lines, line, columns } = epicMapRow(loaded, epic);
    const cells = cellsOf(lines[line]);
    cells[columns.indexOf('Blocked by') + 1] =
        ` ${blockersCell(loaded, lines, epic, blockedBy)} `;
    lines[line] = cells.join('|');
    writeFileSync(mainMapPath, await formatMap(mainMapPath, lines.join('\n')));
    return [mainMapPath];
}

// Writes the decision `text` under the map's Decisions-so-far heading: in place
// of the list item that starts with `prefix`, with its continuation lines, or
// else at the end of the list. Expects lines that Oxfmt has formatted, so that
// the continuation lines of an item are indented.
function writeDecision(mapPath, lines, prefix, text) {
    const item = `${prefix} ${text}`;
    const heading = lines.findIndex((line) =>
        /^## Decisions-so-far\s*$/u.test(line),
    );
    if (heading === -1)
        throw new Error(
            `${shown(mapPath)} has no "Decisions-so-far" section for the note`,
        );
    const next = lines.findIndex(
        (line, index) => index > heading && /^#{1,2} /u.test(line),
    );
    const end = next === -1 ? lines.length : next;
    const existing = lines.findIndex(
        (line, index) =>
            index > heading && index < end && line.startsWith(prefix),
    );
    if (existing !== -1) {
        let after = existing + 1;
        // A blank line belongs to the item only when an indented one follows.
        for (let i = after; i < end && /^(?:\s|$)/u.test(lines[i]); i += 1)
            if (lines[i].trim() !== '') after = i + 1;
        lines.splice(existing, after - existing, item);
        return;
    }
    let last = end - 1;
    while (lines[last].trim() === '') last -= 1;
    const inList = /^(?:- |\s)/u.test(lines[last]);
    lines.splice(last + 1, 0, ...(inList ? [item] : ['', item, '']));
}

// Sets a ticket to `resolved` as `setStatus` does, and records `note` as its
// decision in the epic's map, replacing an earlier one. The map is written first;
// when a later write fails, the same call can be made again. Returns the files
// changed. Throws an Error with a plain message, before writing, when the input
// is wrong.
/**
 * @param {string} root
 * @param {string} reference
 * @param {string} status
 * @param {string} note
 * @param {(message: string) => void} [warn]
 */
export async function setStatusWithNote(root, reference, status, note, warn) {
    if (!/^\d+\/\d+$/u.test(reference))
        throw new Error(`A note needs a ticket, NN/MM, got "${reference}"`);
    if (status !== 'resolved')
        throw new Error(
            `A note goes only with the status resolved, got "${status}"`,
        );
    const text = note.trim().replace(/\s+/gu, ' ');
    if (text === '') throw new Error('The note is empty');
    const loaded = loadEpics(root);
    const { epic, ticket } = requireTicket(loaded, reference);
    const { mapPath } = epic;
    if (!existsSync(mapPath))
        throw new Error(`${shown(mapPath)} does not exist`);
    // `setStatus` also writes the epic map when it removes a follow-up row, and
    // would refuse its markers only after the decision is written.
    const followUp = ticket.followUp && !ticket.followUp.misplacedIn;
    refuseConflicts(followUp ? [mapPath, loaded.mainMapPath] : [mapPath]);
    const lines = (await formatMap(mapPath, read(mapPath))).split('\n');
    writeDecision(
        mapPath,
        lines,
        `- [${ticket.number}](./issues/${basename(ticket.path)}):`,
        text,
    );
    writeFileSync(mapPath, await formatMap(mapPath, lines.join('\n')));
    const changed = await setStatus(root, reference, status, warn);
    // Without a row for the ticket, `setStatus` leaves the map alone.
    return changed.includes(mapPath) ? changed : [...changed, mapPath];
}
