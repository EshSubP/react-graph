import type * as swc from '@swc/core';
import type { HookUsage, HookDetails } from '../types.js';

type ExprOrSpread = swc.ExprOrSpread;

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

export function analyzeHooks(
  body: swc.BlockStatement | swc.Expression | undefined | null
): HookUsage[] {
  if (!body) return [];

  const hooks: HookUsage[] = [];

  walkNode(body, (node) => {
    if (node.type === 'CallExpression') {
      const call = node as swc.CallExpression;
      const hookInfo = extractHookCall(call);
      if (hookInfo) {
        hooks.push(hookInfo);
      }
    }
  });

  return hooks;
}

function extractHookCall(call: swc.CallExpression): HookUsage | null {
  let hookName: string | null = null;

  // Direct call: useState()
  if (call.callee.type === 'Identifier') {
    const name = call.callee.value;
    if (isHookName(name)) {
      hookName = name;
    }
  }
  // Member call: React.useState()
  else if (
    call.callee.type === 'MemberExpression' &&
    call.callee.object.type === 'Identifier' &&
    call.callee.object.value === 'React' &&
    call.callee.property.type === 'Identifier'
  ) {
    const name = call.callee.property.value;
    if (isHookName(name)) {
      hookName = name;
    }
  }

  if (!hookName) return null;

  const isCustom = !BUILT_IN_HOOKS.includes(hookName);
  const details = extractHookDetails(hookName, call);

  return {
    hookName,
    isCustom,
    details,
  };
}

function extractHookDetails(
  hookName: string,
  call: swc.CallExpression
): HookDetails {
  const details: HookDetails = {};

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

function extractUseStateDetails(
  call: swc.CallExpression,
  details: HookDetails
): void {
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

function extractUseEffectDetails(
  call: swc.CallExpression,
  details: HookDetails
): void {
  // useEffect(callback, [deps])
  if (call.arguments.length >= 1) {
    const callback = call.arguments[0].expression;

    // Check for cleanup function (return statement in callback)
    if (
      callback.type === 'ArrowFunctionExpression' ||
      callback.type === 'FunctionExpression'
    ) {
      details.hasCleanup = hasReturnStatement(callback.body);
    }
  }

  if (call.arguments.length >= 2) {
    const deps = call.arguments[1].expression;

    if (deps.type === 'ArrayExpression') {
      details.dependencies = deps.elements
        .filter((el): el is ExprOrSpread => el !== null && el !== undefined)
        .map((el) => {
          if (el.expression.type === 'Identifier') {
            return el.expression.value;
          }
          if (
            el.expression.type === 'MemberExpression' &&
            el.expression.object.type === 'Identifier'
          ) {
            const obj = el.expression.object.value;
            const prop =
              el.expression.property.type === 'Identifier'
                ? el.expression.property.value
                : '?';
            return `${obj}.${prop}`;
          }
          return '?';
        });
    }
  }
}

function extractUseContextDetails(
  call: swc.CallExpression,
  details: HookDetails
): void {
  if (call.arguments.length > 0) {
    const context = call.arguments[0].expression;
    if (context.type === 'Identifier') {
      details.contextName = context.value;
    }
  }
}

function extractUseMemoDetails(
  call: swc.CallExpression,
  details: HookDetails
): void {
  if (call.arguments.length >= 2) {
    const deps = call.arguments[1].expression;

    if (deps.type === 'ArrayExpression') {
      details.dependencies = deps.elements
        .filter((el): el is ExprOrSpread => el !== null && el !== undefined)
        .map((el) => {
          if (el.expression.type === 'Identifier') {
            return el.expression.value;
          }
          return '?';
        });
    }
  }
}

function hasReturnStatement(
  body: swc.BlockStatement | swc.Expression | undefined
): boolean {
  if (!body) return false;

  let found = false;

  walkNode(body, (node) => {
    if (node.type === 'ReturnStatement') {
      const ret = node as swc.ReturnStatement;
      // Check if returning a function (cleanup function)
      if (
        ret.argument &&
        (ret.argument.type === 'ArrowFunctionExpression' ||
          ret.argument.type === 'FunctionExpression' ||
          ret.argument.type === 'Identifier')
      ) {
        found = true;
      }
    }
  });

  return found;
}

function isHookName(name: string): boolean {
  return name.startsWith('use') && name.length > 3 && /[A-Z]/.test(name[3]);
}

export function extractStateVariables(ast: swc.Module): Map<string, string> {
  const stateVars = new Map<string, string>();

  walkNode(ast, (node) => {
    if (node.type === 'VariableDeclarator') {
      const decl = node as swc.VariableDeclarator;

      // const [state, setState] = useState()
      if (
        decl.id.type === 'ArrayPattern' &&
        decl.init?.type === 'CallExpression'
      ) {
        const call = decl.init;
        let isUseState = false;

        if (
          call.callee.type === 'Identifier' &&
          call.callee.value === 'useState'
        ) {
          isUseState = true;
        } else if (
          call.callee.type === 'MemberExpression' &&
          call.callee.object.type === 'Identifier' &&
          call.callee.object.value === 'React' &&
          call.callee.property.type === 'Identifier' &&
          call.callee.property.value === 'useState'
        ) {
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

function walkNode(node: unknown, callback: (node: swc.Node) => void): void {
  if (!node || typeof node !== 'object') return;

  const n = node as Record<string, unknown>;
  if (n.type) {
    callback(node as swc.Node);
  }

  for (const key of Object.keys(n)) {
    const value = n[key];
    if (Array.isArray(value)) {
      for (const item of value) {
        walkNode(item, callback);
      }
    } else if (value && typeof value === 'object') {
      walkNode(value, callback);
    }
  }
}
