import type { z } from 'zod';
import { isRecord } from '@/lib/records';

export type MusicBrainzParseResult<T> =
    | { success: true; data: T }
    | { success: false; problem: string };

type Path = readonly PropertyKey[];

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

/** What parsing dropped from the lists and objects of a response. */
type Dropped = {
    /** How many items each list lost. */
    items: Map<readonly unknown[], number>;
    /** Which properties each object lost. */
    properties: Map<object, Set<string>>;
};

const droppedItems = new WeakMap<readonly unknown[], number>();
const droppedProperties = new WeakMap<object, ReadonlySet<string>>();
const none: ReadonlySet<string> = new Set();

/**
 * How many items MusicBrainz sent in a list of a parsed response, counting
 * the invalid items that parsing dropped. Use it for paging offsets and to
 * tell a complete list from one that lost items.
 */
export function receivedCount(list: readonly unknown[]): number {
    return list.length + (droppedItems.get(list) ?? 0);
}

/**
 * The properties of an object in a parsed response that MusicBrainz sent but
 * parsing dropped as invalid.
 */
export function droppedFields(value: object): ReadonlySet<string> {
    return droppedProperties.get(value) ?? none;
}

/** Records what `source` lost on the matching values of `output`. */
function carryDropped(
    source: unknown,
    output: unknown,
    dropped: Dropped,
): void {
    if (Array.isArray(source) && Array.isArray(output)) {
        const count = dropped.items.get(source);
        if (count !== undefined) droppedItems.set(output, count);
        source.forEach((item, index) =>
            carryDropped(item, output[index], dropped),
        );
    } else if (isRecord(source) && isRecord(output)) {
        const keys = dropped.properties.get(source);
        if (keys !== undefined) droppedProperties.set(output, keys);
        for (const key of Object.keys(output))
            carryDropped(source[key], output[key], dropped);
    }
}

function drop(data: unknown, paths: Path[], dropped: Dropped): void {
    const items = new Map<unknown[], Set<number>>();
    for (const path of paths) {
        const parent = valueAt(data, path.slice(0, -1));
        const key = path.at(-1);
        if (Array.isArray(parent) && typeof key === 'number')
            items.set(parent, (items.get(parent) ?? new Set()).add(key));
        else if (isRecord(parent) && typeof key === 'string') {
            delete parent[key];
            dropped.properties.set(
                parent,
                (dropped.properties.get(parent) ?? new Set()).add(key),
            );
        }
    }
    for (const [array, indexes] of items) {
        dropped.items.set(
            array,
            (dropped.items.get(array) ?? 0) + indexes.size,
        );
        for (const index of [...indexes].sort((a, b) => b - a))
            array.splice(index, 1);
    }
}

/**
 * Parses a MusicBrainz response leniently. Unknown keys are stripped by the
 * schema. An invalid value or list item, or an incomplete object, is dropped
 * and logged, so that an optional field becomes unknown; once a dropped
 * value leaves a required field missing at the top level, the response is
 * invalid. `receivedCount` and `droppedFields` tell what was dropped.
 */
export function parseMusicBrainzResponse<S extends z.ZodType>(
    schema: S,
    response: unknown,
    label: string,
): MusicBrainzParseResult<z.output<S>> {
    const data: unknown = structuredClone(response);
    const dropped: Dropped = { items: new Map(), properties: new Map() };
    for (;;) {
        const result = schema.safeParse(data);
        if (result.success) {
            if (dropped.items.size > 0 || dropped.properties.size > 0)
                carryDropped(data, result.data, dropped);
            return { success: true, data: result.data };
        }
        const paths: Path[] = [];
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
            paths.push(path);
        }
        drop(data, paths, dropped);
    }
}
