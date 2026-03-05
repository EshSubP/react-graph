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
/**
 * Convert an SWC expression AST node to a short human-readable string.
 * Truncated to ~50 chars.
 */
function expressionToString(expr) {
    let result;
    switch (expr.type) {
        case 'StringLiteral':
            result = `"${expr.value}"`;
            break;
        case 'NumericLiteral':
            result = String(expr.value);
            break;
        case 'BooleanLiteral':
            result = String(expr.value);
            break;
        case 'NullLiteral':
            result = 'null';
            break;
        case 'Identifier':
            result = expr.value;
            break;
        case 'MemberExpression':
            if (expr.object.type === 'Identifier') {
                const prop = expr.property.type === 'Identifier' ? expr.property.value : '?';
                result = `${expr.object.value}.${prop}`;
            }
            else {
                result = '...';
            }
            break;
        case 'ArrayExpression':
            result = '[...]';
            break;
        case 'ObjectExpression':
            result = '{...}';
            break;
        case 'ArrowFunctionExpression':
        case 'FunctionExpression':
            result = '() => ...';
            break;
        case 'CallExpression': {
            const callee = expr.callee;
            if (callee.type === 'Identifier') {
                result = `${callee.value}(...)`;
            }
            else if (callee.type === 'MemberExpression' &&
                callee.object.type === 'Identifier' &&
                callee.property.type === 'Identifier') {
                result = `${callee.object.value}.${callee.property.value}(...)`;
            }
            else {
                result = 'fn(...)';
            }
            break;
        }
        case 'TemplateLiteral':
            result = '`...`';
            break;
        case 'UnaryExpression':
            if (expr.operator === '-' && expr.argument.type === 'NumericLiteral') {
                result = `-${expr.argument.value}`;
            }
            else {
                result = `${expr.operator}...`;
            }
            break;
        default:
            result = '...';
    }
    if (result.length > 50) {
        result = result.slice(0, 47) + '...';
    }
    return result;
}
/**
 * Build a map from call expression span start to the VariableDeclarator
 * that contains it, so hook calls can access their destructured bindings.
 */
function buildDeclaratorMap(body) {
    const map = new Map();
    if (body.stmts) {
        for (const stmt of body.stmts) {
            if (stmt.type === 'VariableDeclaration') {
                for (const decl of stmt.declarations) {
                    if (decl.init?.type === 'CallExpression') {
                        map.set(decl.init.span.start, decl);
                    }
                }
            }
        }
    }
    return map;
}
export function analyzeHooks(body) {
    if (!body)
        return [];
    const declaratorMap = buildDeclaratorMap(body);
    const hooks = [];
    walkNode(body, (node) => {
        if (node.type === 'CallExpression') {
            const call = node;
            const hookInfo = extractHookCall(call, declaratorMap);
            if (hookInfo) {
                hooks.push(hookInfo);
            }
        }
    });
    return hooks;
}
function extractHookCall(call, declaratorMap) {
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
    const declarator = declaratorMap.get(call.span.start);
    const details = extractHookDetails(hookName, call, isCustom, declarator);
    details.description = generateHookDescription(hookName, details, isCustom);
    return {
        hookName,
        isCustom,
        details,
    };
}
function extractHookDetails(hookName, call, isCustom, declarator) {
    const details = {};
    switch (hookName) {
        case 'useState':
            extractUseStateDetails(call, details, declarator);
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
        case 'useRef':
            extractUseRefDetails(call, details, declarator);
            break;
        case 'useReducer':
            extractUseReducerDetails(call, details, declarator);
            break;
        case 'useTransition':
            extractUseTransitionDetails(details, declarator);
            break;
        case 'useId':
            extractUseIdDetails(details, declarator);
            break;
        default:
            if (isCustom) {
                extractCustomHookDetails(call, details, declarator);
            }
            break;
    }
    return details;
}
function extractUseStateDetails(call, details, declarator) {
    // Extract names from const [state, setState] = useState(...)
    if (declarator?.id.type === 'ArrayPattern' && declarator.id.elements.length >= 2) {
        const stateEl = declarator.id.elements[0];
        const setterEl = declarator.id.elements[1];
        if (stateEl?.type === 'Identifier') {
            details.stateName = stateEl.value;
        }
        if (setterEl?.type === 'Identifier') {
            details.setterName = setterEl.value;
        }
    }
    // Extract initial value
    if (call.arguments.length > 0) {
        details.initialValue = expressionToString(call.arguments[0].expression);
    }
}
function extractUseEffectDetails(call, details) {
    if (call.arguments.length >= 1) {
        const callback = call.arguments[0].expression;
        if (callback.type === 'ArrowFunctionExpression' ||
            callback.type === 'FunctionExpression') {
            details.hasCleanup = hasReturnStatement(callback.body);
            // Extract top-level function calls in the callback body
            const calls = extractTopLevelCalls(callback.body);
            if (calls.length > 0) {
                details.effectCalls = calls.slice(0, 5);
            }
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
/**
 * Extract top-level function call names from a callback body.
 */
function extractTopLevelCalls(body) {
    if (!body)
        return [];
    const calls = [];
    if (body.stmts) {
        for (const stmt of body.stmts) {
            if (stmt.type === 'ExpressionStatement' && stmt.expression.type === 'CallExpression') {
                const name = getCallName(stmt.expression);
                if (name)
                    calls.push(name);
            }
        }
    }
    return calls;
}
function getCallName(call) {
    if (call.callee.type === 'Identifier') {
        return call.callee.value;
    }
    if (call.callee.type === 'MemberExpression' &&
        call.callee.object.type === 'Identifier' &&
        call.callee.property.type === 'Identifier') {
        return `${call.callee.object.value}.${call.callee.property.value}`;
    }
    return null;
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
function extractUseRefDetails(call, details, declarator) {
    if (declarator?.id.type === 'Identifier') {
        details.refName = declarator.id.value;
    }
    if (call.arguments.length > 0) {
        details.refInitialValue = expressionToString(call.arguments[0].expression);
    }
}
function extractUseReducerDetails(call, details, declarator) {
    // useReducer(reducer, initialState)
    if (call.arguments.length > 0) {
        const reducer = call.arguments[0].expression;
        if (reducer.type === 'Identifier') {
            details.reducerName = reducer.value;
        }
    }
    if (call.arguments.length > 1) {
        details.reducerInitialState = expressionToString(call.arguments[1].expression);
    }
    // const [state, dispatch] = useReducer(...)
    if (declarator?.id.type === 'ArrayPattern' && declarator.id.elements.length >= 2) {
        const stateEl = declarator.id.elements[0];
        const dispatchEl = declarator.id.elements[1];
        if (stateEl?.type === 'Identifier') {
            details.reducerStateName = stateEl.value;
        }
        if (dispatchEl?.type === 'Identifier') {
            details.dispatchName = dispatchEl.value;
        }
    }
}
function extractUseTransitionDetails(details, declarator) {
    if (declarator?.id.type === 'ArrayPattern' && declarator.id.elements.length >= 2) {
        const pendingEl = declarator.id.elements[0];
        const transEl = declarator.id.elements[1];
        if (pendingEl?.type === 'Identifier') {
            details.isPendingName = pendingEl.value;
        }
        if (transEl?.type === 'Identifier') {
            details.startTransitionName = transEl.value;
        }
    }
}
function extractUseIdDetails(details, declarator) {
    if (declarator?.id.type === 'Identifier') {
        details.generatedIdName = declarator.id.value;
    }
}
function extractCustomHookDetails(call, details, declarator) {
    if (call.arguments.length > 0) {
        details.customArgs = call.arguments.map((arg) => expressionToString(arg.expression));
    }
    if (declarator?.id.type === 'Identifier') {
        details.returnVariable = declarator.id.value;
    }
    else if (declarator?.id.type === 'ArrayPattern') {
        const names = declarator.id.elements
            .filter((el) => el?.type === 'Identifier')
            .map((el) => el.value);
        if (names.length > 0) {
            details.returnVariable = `[${names.join(', ')}]`;
        }
    }
    else if (declarator?.id.type === 'ObjectPattern') {
        const names = declarator.id.properties
            .filter((p) => p.type === 'KeyValuePatternProperty' && p.key.type === 'Identifier')
            .map((p) => p.key.value);
        // Also handle shorthand: { foo } pattern (AssignmentPatternProperty)
        const shorthandNames = declarator.id.properties
            .filter((p) => p.type === 'AssignmentPatternProperty' && p.key.type === 'Identifier')
            .map((p) => p.key.value);
        const allNames = [...names, ...shorthandNames];
        if (allNames.length > 0) {
            details.returnVariable = `{ ${allNames.join(', ')} }`;
        }
    }
}
/**
 * Generate a human-readable description for a hook call.
 */
function generateHookDescription(hookName, details, isCustom) {
    switch (hookName) {
        case 'useState': {
            const name = details.stateName ? `"${details.stateName}"` : '';
            const init = details.initialValue ? ` (initial: ${details.initialValue})` : '';
            return name ? `State ${name}${init}` : `State${init}`;
        }
        case 'useEffect':
        case 'useLayoutEffect':
        case 'useInsertionEffect': {
            const prefix = hookName === 'useEffect' ? 'Effect' :
                hookName === 'useLayoutEffect' ? 'Layout effect' : 'Insertion effect';
            const parts = [];
            if (details.effectCalls && details.effectCalls.length > 0) {
                parts.push(`calls ${details.effectCalls.map(c => `${c}()`).join(', ')}`);
            }
            if (details.dependencies) {
                if (details.dependencies.length === 0) {
                    if (parts.length === 0) {
                        return `${prefix} on mount (empty deps)`;
                    }
                    parts.push('on mount');
                }
                else {
                    parts.push(`deps: [${details.dependencies.join(', ')}]`);
                }
            }
            else {
                if (parts.length === 0) {
                    return `${prefix} every render (no dep array)`;
                }
                parts.push('every render');
            }
            if (details.hasCleanup) {
                parts.push('with cleanup');
            }
            return `${prefix}: ${parts.join(', ')}`;
        }
        case 'useContext':
            return details.contextName
                ? `Consumes ${details.contextName}`
                : 'Consumes context';
        case 'useMemo': {
            if (details.dependencies && details.dependencies.length > 0) {
                return `Memoized value, deps: [${details.dependencies.join(', ')}]`;
            }
            return 'Memoized value';
        }
        case 'useCallback': {
            if (details.dependencies && details.dependencies.length > 0) {
                return `Memoized callback, deps: [${details.dependencies.join(', ')}]`;
            }
            return 'Memoized callback';
        }
        case 'useRef': {
            const name = details.refName ? `"${details.refName}"` : '';
            const init = details.refInitialValue ? ` (initial: ${details.refInitialValue})` : '';
            return name ? `Ref ${name}${init}` : `Ref${init}`;
        }
        case 'useReducer':
            return details.reducerName
                ? `Reducer "${details.reducerName}"`
                : 'Reducer';
        case 'useTransition':
            return details.isPendingName
                ? `Transition (${details.isPendingName})`
                : 'Transition';
        case 'useId':
            return details.generatedIdName
                ? `Generated ID "${details.generatedIdName}"`
                : 'Generated ID';
        case 'useDeferredValue':
            return 'Deferred value';
        case 'useImperativeHandle':
            return 'Imperative handle';
        case 'useDebugValue':
            return 'Debug value';
        case 'useSyncExternalStore':
            return 'Sync external store';
        default:
            if (isCustom) {
                const args = details.customArgs && details.customArgs.length > 0
                    ? `(${details.customArgs.join(', ')})`
                    : '';
                return `Custom hook${args}`;
            }
            return hookName;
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