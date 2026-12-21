import type { z } from 'zod';

export type MusicBrainzParseResult<T> =
    | { success: true; data: T }
    | { success: false; problem: string };

type Path = readonly PropertyKey[];

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function valueAt(value: unknown, path: Path): unknown {
    let current = value;
    for (const key of path) {
        if (typeof current !== 'object' || current === null) return undefined;
        current = (current as Record<PropertyKey, unknown>)[key];
    }
    return current;
}

function describe(path: Path): string {
    return path.length > 0 ? path.map(String).join('.') : '(response)';
}

/**
 * What to drop for an issue: an invalid value itself, whether an object
 * property or an array item, or, when the value is missing, the property
 * holding the object that lacks it. An array item that lacks a required
 * value is not dropped on its own, so the whole array goes. `null` means the
 * issue is at the top level and cannot be dropped.
 */
function droppable(data: unknown, path: Path): Path | null {
    const missing = valueAt(data, path) === undefined;
    const last = path.at(-1);
    if (
        !missing &&
        typeof last === 'number' &&
        Array.isArray(valueAt(data, path.slice(0, -1)))
    )
        return path;
    for (let end = missing ? path.length - 1 : path.length; end > 0; end -= 1) {
        const key = path[end - 1];
        const parent = valueAt(data, path.slice(0, end - 1));
        if (typeof key === 'string' && isRecord(parent) && key in parent)
            return path.slice(0, end);
    }
    return null;
}

function drop(data: unknown, paths: Path[]): void {
    const items = new Map<unknown[], Set<number>>();
    for (const path of paths) {
        const parent = valueAt(data, path.slice(0, -1));
        const key = path.at(-1);
        if (Array.isArray(parent) && typeof key === 'number')
            items.set(parent, (items.get(parent) ?? new Set()).add(key));
        else if (isRecord(parent) && typeof key === 'string')
            delete parent[key];
    }
    for (const [array, indexes] of items)
        for (const index of [...indexes].sort((a, b) => b - a))
            array.splice(index, 1);
}

/**
 * Parses a MusicBrainz response leniently. Unknown keys are stripped by the
 * schema. An invalid value or list item, or an incomplete object, is dropped
 * and logged, so that an optional field becomes unknown; once a dropped
 * value leaves a required field missing at the top level, the response is
 * invalid.
 */
export function parseMusicBrainzResponse<S extends z.ZodType>(
    schema: S,
    response: unknown,
    label: string,
): MusicBrainzParseResult<z.output<S>> {
    const data: unknown = structuredClone(response);
    for (;;) {
        const result = schema.safeParse(data);
        if (result.success) return { success: true, data: result.data };
        const dropped: Path[] = [];
        for (const issue of result.error.issues) {
            const path = droppable(data, issue.path);
            const problem = `${describe(issue.path)}: ${issue.message}`;
            if (path === null) {
                console.error(`Invalid MusicBrainz ${label}: ${problem}`);
                return { success: false, problem };
            }
            console.warn(
                `Ignored ${describe(path)} in MusicBrainz ${label}: ${problem}`,
            );
            dropped.push(path);
        }
        drop(data, dropped);
    }
}
