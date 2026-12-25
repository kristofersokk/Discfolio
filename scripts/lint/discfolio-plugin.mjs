// Oxlint JS plugin with Discfolio's own lint rules.

const SHARED_COMPONENTS = /[\\/]src[\\/]components[\\/]/;
const BUTTON_CLASS = /^(?:button|secondary-button|toast-dismiss)$/;

function hasButtonClass(text) {
    return text.split(/\s+/).some((token) => BUTTON_CLASS.test(token));
}

// Collects the string pieces of a className value (literals, template text,
// and both branches of a conditional or logical expression).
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
    }
    return out;
}

const noRawButtons = {
    meta: {
        type: 'problem',
        docs: {
            description:
                'Forbid a raw button element or a button class outside src/components; use the shared Button.',
        },
        schema: [],
    },
    create(context) {
        if (SHARED_COMPONENTS.test(context.filename)) return {};
        return {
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
