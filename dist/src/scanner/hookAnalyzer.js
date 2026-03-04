const BUILT_IN_HOOKS = [
    'useState',
    'useEffect',
    'useContext',
    'useReducer',
    'useCallback',
    'useMemo',
    'useRef',
    'useImperativeHandle',
    'useLayoutEffect',
    'useDebugValue',
    'useDeferredValue',
    'useTransition',
    'useId',
    'useSyncExternalStore',
    'useInsertionEffect',
];
export function analyzeHooks(body) {
    if (!body)
        return [];
    const hooks = [];
    walkNode(body, (node) => {
        if (node.type === 'CallExpression') {
            const call = node;
            const hookInfo = extractHookCall(call);
            if (hookInfo) {
                hooks.push(hookInfo);
            }
        }
    });
    return hooks;
}
function extractHookCall(call) {
    let hookName = null;
    // Direct call: useState()
    if (call.callee.type === 'Identifier') {
        const name = call.callee.value;
        if (isHookName(name)) {
            hookName = name;
        }
    }
    // Member call: React.useState()
    else if (call.callee.type === 'MemberExpression' &&
        call.callee.object.type === 'Identifier' &&
        call.callee.object.value === 'React' &&
        call.callee.property.type === 'Identifier') {
        const name = call.callee.property.value;
        if (isHookName(name)) {
            hookName = name;
        }
    }
    if (!hookName)
        return null;
    const isCustom = !BUILT_IN_HOOKS.includes(hookName);
    const details = extractHookDetails(hookName, call);
    return {
        hookName,
        isCustom,
        details,
    };
}
function extractHookDetails(hookName, call) {
    const details = {};
    switch (hookName) {
        case 'useState':
            extractUseStateDetails(call, details);
            break;
        case 'useEffect':
        case 'useLayoutEffect':
        case 'useInsertionEffect':
            extractUseEffectDetails(call, details);
            break;
        case 'useContext':
            extractUseContextDetails(call, details);
            break;
        case 'useMemo':
        case 'useCallback':
            extractUseMemoDetails(call, details);
            break;
    }
    return details;
}
function extractUseStateDetails(call, details) {
    // Look for parent: const [state, setState] = useState()
    // This is done by checking if the call is part of a variable declaration
    // We'll need to handle this at a higher level, but we can extract initial value
    if (call.arguments.length > 0) {
        const initialValue = call.arguments[0].expression;
        if (initialValue.type === 'Identifier') {
            details.stateName = initialValue.value;
        }
    }
}
function extractUseEffectDetails(call, details) {
    // useEffect(callback, [deps])
    if (call.arguments.length >= 1) {
        const callback = call.arguments[0].expression;
        // Check for cleanup function (return statement in callback)
        if (callback.type === 'ArrowFunctionExpression' ||
            callback.type === 'FunctionExpression') {
            details.hasCleanup = hasReturnStatement(callback.body);
        }
    }
    if (call.arguments.length >= 2) {
        const deps = call.arguments[1].expression;
        if (deps.type === 'ArrayExpression') {
            details.dependencies = deps.elements
                .filter((el) => el !== null && el !== undefined)
                .map((el) => {
                if (el.expression.type === 'Identifier') {
                    return el.expression.value;
                }
                if (el.expression.type === 'MemberExpression' &&
                    el.expression.object.type === 'Identifier') {
                    const obj = el.expression.object.value;
                    const prop = el.expression.property.type === 'Identifier'
                        ? el.expression.property.value
                        : '?';
                    return `${obj}.${prop}`;
                }
                return '?';
            });
        }
    }
}
function extractUseContextDetails(call, details) {
    if (call.arguments.length > 0) {
        const context = call.arguments[0].expression;
        if (context.type === 'Identifier') {
            details.contextName = context.value;
        }
    }
}
function extractUseMemoDetails(call, details) {
    if (call.arguments.length >= 2) {
        const deps = call.arguments[1].expression;
        if (deps.type === 'ArrayExpression') {
            details.dependencies = deps.elements
                .filter((el) => el !== null && el !== undefined)
                .map((el) => {
                if (el.expression.type === 'Identifier') {
                    return el.expression.value;
                }
                return '?';
            });
        }
    }
}
function hasReturnStatement(body) {
    if (!body)
        return false;
    let found = false;
    walkNode(body, (node) => {
        if (node.type === 'ReturnStatement') {
            const ret = node;
            // Check if returning a function (cleanup function)
            if (ret.argument &&
                (ret.argument.type === 'ArrowFunctionExpression' ||
                    ret.argument.type === 'FunctionExpression' ||
                    ret.argument.type === 'Identifier')) {
                found = true;
            }
        }
    });
    return found;
}
function isHookName(name) {
    return name.startsWith('use') && name.length > 3 && /[A-Z]/.test(name[3]);
}
export function extractStateVariables(ast) {
    const stateVars = new Map();
    walkNode(ast, (node) => {
        if (node.type === 'VariableDeclarator') {
            const decl = node;
            // const [state, setState] = useState()
            if (decl.id.type === 'ArrayPattern' &&
                decl.init?.type === 'CallExpression') {
                const call = decl.init;
                let isUseState = false;
                if (call.callee.type === 'Identifier' &&
                    call.callee.value === 'useState') {
                    isUseState = true;
                }
                else if (call.callee.type === 'MemberExpression' &&
                    call.callee.object.type === 'Identifier' &&
                    call.callee.object.value === 'React' &&
                    call.callee.property.type === 'Identifier' &&
                    call.callee.property.value === 'useState') {
                    isUseState = true;
                }
                if (isUseState && decl.id.elements.length >= 2) {
                    const stateEl = decl.id.elements[0];
                    const setterEl = decl.id.elements[1];
                    if (stateEl?.type === 'Identifier' && setterEl?.type === 'Identifier') {
                        stateVars.set(stateEl.value, setterEl.value);
                    }
                }
            }
        }
    });
    return stateVars;
}
function walkNode(node, callback) {
    if (!node || typeof node !== 'object')
        return;
    const n = node;
    if (n.type) {
        callback(node);
    }
    for (const key of Object.keys(n)) {
        const value = n[key];
        if (Array.isArray(value)) {
            for (const item of value) {
                walkNode(item, callback);
            }
        }
        else if (value && typeof value === 'object') {
            walkNode(value, callback);
        }
    }
}
//# sourceMappingURL=hookAnalyzer.js.map