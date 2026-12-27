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

/** Something to drop, and whether an invalid value is the reason. */
type Drop = { path: Path; invalid: boolean };

/**
 * What to drop for an issue: an invalid value itself, whether an object
 * property or an array item, or, when the value is missing, what holds the
 * object that lacks it. An array item is dropped on its own when the required
 * value it lacks was sent but dropped as invalid. When MusicBrainz did not
 * send the value, as with a forgotten include, the whole array goes. `null`
 * means the issue is at the top level and cannot be dropped.
 */
function droppable(data: unknown, path: Path, dropped: Dropped): Drop | null {
    const missing = valueAt(data, path) === undefined;
    const last = path.at(-1);
    const holder = valueAt(data, path.slice(0, -1));
    const invalid =
        !missing ||
        (isRecord(holder) &&
            typeof last === 'string' &&
            dropped.invalid.get(holder)?.has(last) === true);
    for (let end = missing ? path.length - 1 : path.length; end > 0; end -= 1) {
        const key = path[end - 1];
        const parent = valueAt(data, path.slice(0, end - 1));
        if (
            typeof key === 'number'
                ? invalid && Array.isArray(parent)
                : typeof key === 'string' && isRecord(parent) && key in parent
        )
            return { path: path.slice(0, end), invalid };
    }
    return null;
}

/** What parsing dropped from the lists and objects of a response. */
type Dropped = {
    /** How many items each list lost. */
    items: Map<readonly unknown[], number>;
    /** Which properties each object lost, apart from those sent as null. */
    properties: Map<object, Set<string>>;
    /** Which properties were dropped as invalid, or for what they held. */
    invalid: Map<object, Set<string>>;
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

/** Whether parsing dropped items from a list of a parsed response. */
export function lostItems(list: readonly unknown[] | undefined): boolean {
    return list !== undefined && receivedCount(list) > list.length;
}

/**
 * The properties of an object in a parsed response that MusicBrainz sent but
 * parsing dropped as invalid. One sent as null is not among them, because it
 * had no value to lose.
 */
export function droppedFields(value: object): ReadonlySet<string> {
    return droppedProperties.get(value) ?? none;
}

/**
 * Whether parsing dropped anything from a value of a parsed response, however
 * deep: an item of a list or a property of an object.
 */
export function lostParts(value: unknown): boolean {
    if (Array.isArray(value)) return lostItems(value) || value.some(lostParts);
    return (
        isRecord(value) &&
        (droppedFields(value).size > 0 || Object.values(value).some(lostParts))
    );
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

function addKey(
    keys: Map<object, Set<string>>,
    object: object,
    key: string,
): void {
    keys.set(object, (keys.get(object) ?? new Set()).add(key));
}

function drop(data: unknown, drops: Drop[], dropped: Dropped): void {
    const items = new Map<unknown[], Set<number>>();
    for (const { path, invalid } of drops) {
        const parent = valueAt(data, path.slice(0, -1));
        const key = path.at(-1);
        if (Array.isArray(parent) && typeof key === 'number')
            items.set(parent, (items.get(parent) ?? new Set()).add(key));
        else if (isRecord(parent) && typeof key === 'string') {
            if (parent[key] !== null) addKey(dropped.properties, parent, key);
            delete parent[key];
            if (invalid) addKey(dropped.invalid, parent, key);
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
 * and logged, so that an optional field becomes unknown and a list item
 * without a valid required field, such as its ID, is lost; once a dropped value
 * leaves a required field missing at the top level, the response is invalid.
 * `receivedCount`, `lostItems`, `droppedFields` and `lostParts` tell what was
 * dropped.
 */
export function parseMusicBrainzResponse<S extends z.ZodType>(
    schema: S,
    response: unknown,
    label: string,
): MusicBrainzParseResult<z.output<S>> {
    const data: unknown = structuredClone(response);
    const dropped: Dropped = {
        items: new Map(),
        properties: new Map(),
        invalid: new Map(),
    };
    for (;;) {
        const result = schema.safeParse(data);
        if (result.success) {
            if (dropped.items.size > 0 || dropped.properties.size > 0)
                carryDropped(data, result.data, dropped);
            return { success: true, data: result.data };
        }
        const drops: Drop[] = [];
        for (const issue of result.error.issues) {
            const found = droppable(data, issue.path, dropped);
            const problem = `${describe(issue.path)}: ${issue.message}`;
            if (found === null) {
                console.error(`Invalid MusicBrainz ${label}: ${problem}`);
                return { success: false, problem };
            }
            console.warn(
                `Ignored ${describe(found.path)} in MusicBrainz ${label}: ${problem}`,
            );
            drops.push(found);
        }
        drop(data, drops, dropped);
    }
}
