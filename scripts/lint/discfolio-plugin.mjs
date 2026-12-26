// Oxlint JS plugin with Discfolio's own lint rules.

const SHARED_COMPONENTS = /[\\/]src[\\/]components[\\/]/;
const BUTTON_CLASS = /^(?:button|secondary-button|toast-dismiss)$/;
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

const noRawButtons = {
    meta: {
        type: 'problem',
        docs: {
            description:
                'Forbid a raw button element, a button class, the Base UI button, or a Base UI trigger or close not rendered as a Button outside src/components; use the shared Button.',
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

export default {
    meta: { name: 'discfolio' },
    rules: { 'no-raw-buttons': noRawButtons },
};
