// Oxlint JS plugin with Discfolio's own lint rules.

const SHARED_COMPONENTS = /[\\/]src[\\/]components[\\/]/;
const BUTTON_CLASS = /^(?:button|secondary-button|toast-dismiss)$/;
const BUTTON_INPUT_TYPE = /^(?:submit|button)$/;
// Helpers that build class names from their arguments.
const CLASS_HELPERS = new Set(['cn', 'clsx', 'cva', 'cx', 'twMerge']);
// Base UI parts that render a raw button unless given a `render` prop.
const BASE_UI_BUTTON_PART = /^(?:Trigger|Close)$/;

function hasButtonClass(text) {
    return text.split(/\s+/).some((token) => BUTTON_CLASS.test(token));
}

// Collects the string pieces of a className value or a class helper's
// arguments (literals, template text, both branches of a conditional or
// logical expression, array elements and clsx-style object keys). Nested
// class helper calls are left to the CallExpression visitor.
function stringPieces(node, out = []) {
    if (!node) return out;
    switch (node.type) {
        case 'Literal':
            if (typeof node.value === 'string') out.push(node.value);
            break;
        case 'TemplateLiteral':
            for (const quasi of node.quasis) out.push(quasi.value.cooked ?? '');
            for (const expression of node.expressions)
                stringPieces(expression, out);
            break;
        case 'JSXExpressionContainer':
            stringPieces(node.expression, out);
            break;
        case 'ConditionalExpression':
            stringPieces(node.consequent, out);
            stringPieces(node.alternate, out);
            break;
        case 'LogicalExpression':
        case 'BinaryExpression':
            stringPieces(node.left, out);
            stringPieces(node.right, out);
            break;
        case 'ArrayExpression':
            for (const element of node.elements) stringPieces(element, out);
            break;
        case 'ObjectExpression':
            for (const property of node.properties) {
                if (property.type !== 'Property') continue;
                if (property.key.type === 'Identifier' && !property.computed)
                    out.push(property.key.name);
                else stringPieces(property.key, out);
            }
            break;
    }
    return out;
}

// The words a JSX attribute can be written with, such as the `button` of
// `role='button'` or of `type={busy ? 'button' : 'submit'}`.
function attributeTokens(element, name) {
    return element.attributes
        .filter(
            (attribute) =>
                attribute.type === 'JSXAttribute' &&
                attribute.name.name === name,
        )
        .flatMap((attribute) => stringPieces(attribute.value))
        .flatMap((piece) => piece.split(/\s+/));
}

const noRawButtons = {
    meta: {
        type: 'problem',
        docs: {
            description:
                'Forbid a raw button element, a submit or button input, `role="button"`, a button class, the Base UI button, or a Base UI trigger or close not rendered as a Button outside src/components; use the shared Button.',
        },
        schema: [],
    },
    create(context) {
        if (SHARED_COMPONENTS.test(context.filename)) return {};
        return {
            ImportDeclaration(node) {
                if (node.source.value === '@base-ui/react/button') {
                    context.report({
                        node,
                        message:
                            'Use the shared Button from `@/components/atoms/button`, not the Base UI button.',
                    });
                }
            },
            JSXOpeningElement(node) {
                if (
                    node.name.type === 'JSXIdentifier' &&
                    node.name.name === 'button'
                ) {
                    context.report({
                        node,
                        message:
                            'Use the shared Button from `@/components/atoms/button`, not a raw button element.',
                    });
                }
                if (
                    node.name.type === 'JSXIdentifier' &&
                    node.name.name === 'input' &&
                    attributeTokens(node, 'type').some((type) =>
                        BUTTON_INPUT_TYPE.test(type),
                    )
                ) {
                    context.report({
                        node,
                        message:
                            'Use the shared Button from `@/components/atoms/button`, not a submit or button input.',
                    });
                }
                if (attributeTokens(node, 'role').includes('button')) {
                    context.report({
                        node,
                        message:
                            'Use the shared Button from `@/components/atoms/button`, not `role="button"`.',
                    });
                }
                if (
                    node.name.type === 'JSXMemberExpression' &&
                    BASE_UI_BUTTON_PART.test(node.name.property.name) &&
                    !node.attributes.some(
                        (attribute) =>
                            attribute.type === 'JSXAttribute' &&
                            attribute.name.name === 'render',
                    )
                ) {
                    context.report({
                        node,
                        message:
                            'Render this trigger or close as the shared Button: `render={<Button />}`.',
                    });
                }
            },
            CallExpression(node) {
                if (
                    node.callee.type !== 'Identifier' ||
                    !CLASS_HELPERS.has(node.callee.name)
                )
                    return;
                const pieces = [];
                for (const argument of node.arguments)
                    stringPieces(argument, pieces);
                if (pieces.some(hasButtonClass)) {
                    context.report({
                        node,
                        message:
                            'Use the shared Button instead of a button class.',
                    });
                }
            },
            JSXAttribute(node) {
                if (node.name.name !== 'className') return;
                if (stringPieces(node.value).some(hasButtonClass)) {
                    context.report({
                        node,
                        message:
                            'Use the shared Button instead of a button class.',
                    });
                }
            },
        };
    },
};

const TIMED_WAITS = 'discfolio/no-timed-waits';
const TIMED_WAIT_MESSAGE =
    'A timed wait hides a race. Wait for the state the test needs, or hold the response with a promise. If it proves that nothing more happens, disable this rule with a reason: `-- <reason>`.';
const TIMER_PROMISES = /^(?:node:)?timers\/promises$/;
// What `node:timers/promises` exports that waits for a time.
const TIMER_EXPORTS = new Set(['setTimeout', 'setInterval', 'scheduler']);

function memberName(node) {
    if (node.type !== 'MemberExpression') return undefined;
    return node.computed ? node.property.value : node.property.name;
}

// Wrappers that keep the value of their `expression`.
const TYPE_WRAPPERS = new Set([
    'TSAsExpression',
    'TSSatisfiesExpression',
    'TSTypeAssertion',
    'TSNonNullExpression',
    'ParenthesizedExpression',
    'ChainExpression',
]);

// The object of an `x.unref()` call, which still waits when awaited.
function unrefObject(node) {
    return node?.type === 'CallExpression' &&
        memberName(node.callee) === 'unref'
        ? node.callee.object
        : undefined;
}

// The expression inside `void`, a type assertion or `.unref()`.
function unwrapped(node) {
    if (!node) return undefined;
    if (TYPE_WRAPPERS.has(node.type)) return unwrapped(node.expression);
    if (node.type === 'UnaryExpression' && node.operator === 'void')
        return unwrapped(node.argument);
    const object = unrefObject(node);
    return object ? unwrapped(object) : node;
}

// The timer of `const t = setTimeout(...); t.unref();`, if that is all there is.
function unrefedTimer(statements) {
    const [declaration, statement] = statements;
    if (
        statements.length !== 2 ||
        declaration.type !== 'VariableDeclaration' ||
        declaration.declarations.length !== 1 ||
        statement.type !== 'ExpressionStatement'
    )
        return undefined;
    const [{ id, init }] = declaration.declarations;
    const object = unrefObject(statement.expression);
    return id.type === 'Identifier' &&
        object?.type === 'Identifier' &&
        object.name === id.name
        ? (init ?? undefined)
        : undefined;
}

// Whether a promise is one of those in `Promise.race([...])`, where a wait is
// the time limit of the others.
function isInRace(node) {
    let element = node;
    while (TYPE_WRAPPERS.has(element.parent?.type)) element = element.parent;
    const array = element.parent;
    const call = array?.parent;
    return (
        array?.type === 'ArrayExpression' &&
        call?.type === 'CallExpression' &&
        call.arguments[0] === array &&
        memberName(call.callee) === 'race' &&
        call.callee.object.name === 'Promise'
    );
}

// The only expression a function evaluates, or undefined when it does more.
function onlyExpression(fn) {
    if (fn.body.type !== 'BlockStatement') return fn.body;
    if (fn.body.body.length !== 1) return unrefedTimer(fn.body.body);
    const [statement] = fn.body.body;
    if (statement.type === 'ExpressionStatement') return statement.expression;
    if (statement.type === 'ReturnStatement')
        return statement.argument ?? undefined;
    return undefined;
}

function isFunction(node) {
    return (
        node?.type === 'ArrowFunctionExpression' ||
        node?.type === 'FunctionExpression'
    );
}

// Whether a promise's executor only resolves it from a `setTimeout`.
function onlyWaits(executor) {
    if (!isFunction(executor)) return false;
    const [resolve] = executor.params;
    const timer = unwrapped(onlyExpression(executor));
    if (resolve?.type !== 'Identifier' || timer?.type !== 'CallExpression')
        return false;
    const { callee } = timer;
    if ((callee.name ?? memberName(callee)) !== 'setTimeout') return false;
    const callback = unwrapped(timer.arguments[0]);
    const isResolve = (node) =>
        node?.type === 'Identifier' && node.name === resolve.name;
    if (isResolve(callback)) return true;
    if (!isFunction(callback)) return false;
    const call = unwrapped(onlyExpression(callback));
    return call?.type === 'CallExpression' && isResolve(call.callee);
}

const noTimedWaits = {
    meta: {
        type: 'problem',
        docs: {
            description:
                'Forbid waiting for a fixed time: `waitForTimeout`, a promise that only waits on `setTimeout`, and `node:timers/promises`.',
        },
        schema: [],
    },
    create(context) {
        const report = (node) =>
            context.report({ node, message: TIMED_WAIT_MESSAGE });
        // Local names of the timers, and of the module as a whole.
        const timers = new Set();
        const modules = new Set();
        return {
            ImportDeclaration(node) {
                if (!TIMER_PROMISES.test(node.source.value)) return;
                for (const { type, imported, local } of node.specifiers) {
                    if (type !== 'ImportSpecifier') modules.add(local.name);
                    else if (TIMER_EXPORTS.has(imported.name ?? imported.value))
                        timers.add(local.name);
                }
            },
            ImportExpression(node) {
                if (TIMER_PROMISES.test(node.source.value)) report(node);
            },
            CallExpression(node) {
                const { callee } = node;
                const root =
                    callee.type === 'MemberExpression' ? callee.object : callee;
                const waits =
                    memberName(callee) === 'waitForTimeout' ||
                    timers.has(root.name) ||
                    (modules.has(root.name) &&
                        TIMER_EXPORTS.has(memberName(callee))) ||
                    // `timers.scheduler.wait()`
                    (modules.has(root.object?.name) &&
                        TIMER_EXPORTS.has(memberName(root)));
                if (waits && !isInRace(node)) report(callee);
            },
            NewExpression(node) {
                if (
                    node.callee.name === 'Promise' &&
                    onlyWaits(node.arguments[0]) &&
                    !isInRace(node)
                )
                    report(node);
            },
        };
    },
};

// A rule of its own, because a comment that disables `no-timed-waits` would
// also hide that rule's own complaint about the comment.
const explainedTimedWaits = {
    meta: {
        type: 'problem',
        docs: {
            description:
                'Require a reason on a comment that disables `discfolio/no-timed-waits`.',
        },
        schema: [],
    },
    create(context) {
        return {
            Program() {
                for (const comment of context.sourceCode.getAllComments()) {
                    const disable =
                        /^\s*(?:oxlint|eslint)-disable(-next-line|-line)?(?![\w-])(.*)$/su.exec(
                            comment.value,
                        );
                    if (!disable) continue;
                    const [names, ...reason] =
                        disable[2].split(/(?:^|\s)--(?:\s|$)/u);
                    const rules = names.split(/[\s,]+/u).filter(Boolean);
                    if (rules.length > 0 && !rules.includes(TIMED_WAITS))
                        continue;
                    if (reason.join('').trim()) continue;
                    // Without rule names, a comment hides every problem from
                    // its own line on, so report that one at the file's
                    // start. Only such a comment on the first line escapes.
                    const hidden =
                        rules.length === 0 && disable[1] !== '-next-line';
                    context.report({
                        loc: hidden
                            ? {
                                  start: { line: 1, column: 0 },
                                  end: { line: 1, column: 0 },
                              }
                            : comment.loc,
                        message: `Say why the timed wait is needed: \`// oxlint-disable-next-line ${TIMED_WAITS} -- <reason>\`.`,
                    });
                }
            },
        };
    },
};

const WRITE_ENTITY_MANAGER = 'WriteEntityManager';
const SQLITE_DRIVER = /^(?:better-sqlite3|(?:node:)?sqlite)$/;
// MikroORM methods that write, start a transaction, or return something that
// can do either.
const WRITING_METHODS = new Set([
    'begin',
    'callRoutine',
    'commit',
    'createQueryBuilder',
    'executeDump',
    'flush',
    'getClient',
    'getKysely',
    'getNativeClient',
    'insert',
    'insertMany',
    'nativeDelete',
    'nativeInsert',
    'nativeInsertMany',
    'nativeUpdate',
    'nativeUpdateMany',
    'qb',
    'transactional',
    'upsert',
    'upsertMany',
]);
// Methods of `orm.schema` that change the database.
const SCHEMA_METHODS = new Set([
    'clear',
    'create',
    'createDatabase',
    'createNamespace',
    'drop',
    'dropDatabase',
    'dropNamespace',
    'dropTableIfExists',
    'ensureDatabase',
    'ensureIndexes',
    'execute',
    'refresh',
    'update',
]);
const READING_SQL = /^\s*(?:select\s|pragma\s+schema_version\s*$)/i;

function isReadingSql(node) {
    const text =
        node?.type === 'TemplateLiteral'
            ? node.quasis[0].value.cooked
            : node?.value;
    return typeof text === 'string' && READING_SQL.test(text);
}

function findVariable(scope, name) {
    for (let current = scope; current; current = current.upper) {
        const variable = current.set.get(name);
        if (variable) return variable;
    }
    return undefined;
}

function hasQueuedType(parameter) {
    const type = parameter.typeAnnotation?.typeAnnotation;
    return (
        type?.type === 'TSTypeReference' &&
        type.typeName.name === WRITE_ENTITY_MANAGER
    );
}

function isQueueCallback(fn) {
    const call = fn.parent;
    return (
        call?.type === 'CallExpression' &&
        call.callee.name === 'queueWrite' &&
        call.arguments[1] === fn
    );
}

// Whether a parameter is the entity manager of a queued write: the one
// `queueWrite` passes to its callback, or one with the type of it.
function isQueuedParameter({ name, node: fn }) {
    return (
        hasQueuedType(name) || (fn.params[0] === name && isQueueCallback(fn))
    );
}

// Whether the code runs inside a queued write: in the callback of
// `queueWrite`, or in a function that takes the write's entity manager.
function isInQueuedWrite(node) {
    for (let current = node.parent; current; current = current.parent)
        if (
            isQueueCallback(current) ||
            (current.params?.some?.(hasQueuedType) ?? false)
        )
            return true;
    return false;
}

// Whether a call is one such as `orm.migrator.up()` or `orm.schema.update()`.
function changesSchema(callee) {
    const owner = memberName(unwrapped(callee.object));
    return (
        owner === 'migrator' ||
        owner === 'seeder' ||
        (owner === 'schema' && SCHEMA_METHODS.has(memberName(callee)))
    );
}

// Whether an expression, such as `em.getRepository(CopyEntity)`, comes from
// the entity manager of a queued write. A fork of it leaves the transaction.
function isQueued(node, scope) {
    const value = unwrapped(node);
    if (value?.type === 'AwaitExpression')
        return isQueued(value.argument, scope);
    if (value?.type === 'CallExpression') return isQueued(value.callee, scope);
    if (value?.type === 'MemberExpression')
        return memberName(value) !== 'fork' && isQueued(value.object, scope);
    if (value?.type !== 'Identifier') return false;
    const definitions = findVariable(scope, value.name)?.defs ?? [];
    if (definitions.length !== 1) return false;
    const [definition] = definitions;
    if (definition.type === 'Parameter') return isQueuedParameter(definition);
    return (
        definition.type === 'Variable' &&
        definition.parent.kind === 'const' &&
        definition.node.id.type === 'Identifier' &&
        isQueued(definition.node.init, scope)
    );
}

const queuedWrites = {
    meta: {
        type: 'problem',
        docs: {
            description:
                'Forbid a database write that does not use the entity manager of a queued write (`queueWrite` in src/db/write-queue.ts), and another entity manager inside one.',
        },
        schema: [],
    },
    create(context) {
        const refuseDriver = (node) => {
            if (SQLITE_DRIVER.test(node.source.value))
                context.report({
                    node,
                    message:
                        'Use MikroORM, and `queueWrite` from `@/db/write-queue` to write, not the SQLite driver.',
                });
        };
        const refuseAssertion = (node) => {
            if (node.typeAnnotation.typeName?.name === WRITE_ENTITY_MANAGER)
                context.report({
                    node,
                    message:
                        'Only `queueWrite` makes a WriteEntityManager. Take it as a parameter instead of asserting it.',
                });
        };
        return {
            ImportDeclaration: refuseDriver,
            ImportExpression: refuseDriver,
            TSAsExpression: refuseAssertion,
            TSTypeAssertion: refuseAssertion,
            CallExpression(node) {
                if (node.callee.type !== 'MemberExpression') return;
                const name = memberName(node.callee);
                const opens =
                    name === 'fork' ||
                    (name === 'init' && node.callee.object.name === 'MikroORM');
                if (opens && isInQueuedWrite(node))
                    context.report({
                        node: node.callee.property,
                        message:
                            'Use the entity manager of the queued write. Another one may wait forever for the connection that the write holds.',
                    });
                if (changesSchema(node.callee))
                    context.report({
                        node: node.callee.property,
                        message:
                            'Only the startup migration uses the migrator, the schema generator or a seeder.',
                    });
                const writes =
                    WRITING_METHODS.has(name) ||
                    (name === 'execute' && !isReadingSql(node.arguments[0]));
                if (
                    writes &&
                    !isQueued(
                        node.callee.object,
                        context.sourceCode.getScope(node),
                    )
                )
                    context.report({
                        node: node.callee.property,
                        message:
                            'Write to the database through `queueWrite` from `@/db/write-queue`, on the entity manager it gives. A function that a queued write calls takes a WriteEntityManager.',
                    });
            },
        };
    },
};

export default {
    meta: { name: 'discfolio' },
    rules: {
        'no-raw-buttons': noRawButtons,
        'no-timed-waits': noTimedWaits,
        'explained-timed-waits': explainedTimedWaits,
        'queued-writes': queuedWrites,
    },
};
