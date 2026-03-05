import type * as swc from '@swc/core';
import type { ComponentInfo, PropInfo, ExportInfo } from '../types.js';
import { getLineNumber } from './parser.js';
import { analyzeHooks } from './hookAnalyzer.js';

export interface DetectedComponents {
  components: ComponentInfo[];
  exports: ExportInfo[];
}

// Type guard helpers
function isIdentifier(node: unknown): node is swc.Identifier {
  return !!node && typeof node === 'object' && (node as swc.Node).type === 'Identifier';
}

function isFunctionDeclaration(node: unknown): node is swc.FunctionDeclaration {
  return !!node && typeof node === 'object' && (node as swc.Node).type === 'FunctionDeclaration';
}

function isClassDeclaration(node: unknown): node is swc.ClassDeclaration {
  return !!node && typeof node === 'object' && (node as swc.Node).type === 'ClassDeclaration';
}

function isArrowFunctionExpression(node: unknown): node is swc.ArrowFunctionExpression {
  return !!node && typeof node === 'object' && (node as swc.Node).type === 'ArrowFunctionExpression';
}

function isVariableDeclaration(node: unknown): node is swc.VariableDeclaration {
  return !!node && typeof node === 'object' && (node as swc.Node).type === 'VariableDeclaration';
}

export function extractDirective(ast: swc.Module): 'use client' | 'use server' | undefined {
  for (const item of ast.body) {
    if (
      item.type === 'ExpressionStatement' &&
      item.expression.type === 'StringLiteral'
    ) {
      const value = item.expression.value;
      if (value === 'use client' || value === 'use server') {
        return value;
      }
    } else {
      // Stop at the first non-directive statement
      break;
    }
  }
  return undefined;
}

export function detectComponents(
  ast: swc.Module,
  filePath: string,
  source: string
): DetectedComponents {
  const components: ComponentInfo[] = [];
  const exports: ExportInfo[] = [];
  const exportedNames = new Set<string>();
  let defaultExportName: string | null = null;

  // First pass: collect exports
  for (const item of ast.body) {
    if (item.type === 'ExportDefaultDeclaration') {
      const decl = item.decl as unknown;
      const declType = (decl as { type?: string })?.type;

      if (declType === 'Identifier') {
        const name = (decl as swc.Identifier).value;
        exportedNames.add(name);
        defaultExportName = name;
        exports.push({ name, isDefault: true, isReExport: false });
      } else if (declType === 'FunctionDeclaration') {
        const funcDecl = decl as swc.FunctionDeclaration;
        if (funcDecl.identifier) {
          exportedNames.add(funcDecl.identifier.value);
          defaultExportName = funcDecl.identifier.value;
          exports.push({
            name: funcDecl.identifier.value,
            isDefault: true,
            isReExport: false,
          });
        }
      } else if (declType === 'ClassDeclaration') {
        const classDecl = decl as swc.ClassDeclaration;
        if (classDecl.identifier) {
          exportedNames.add(classDecl.identifier.value);
          defaultExportName = classDecl.identifier.value;
          exports.push({
            name: classDecl.identifier.value,
            isDefault: true,
            isReExport: false,
          });
        }
      }
    } else if (item.type === 'ExportDeclaration') {
      // export function X() or export const X = (SWC uses ExportDeclaration for inline exports)
      const decl = item.declaration as swc.Declaration;
      const names = getDeclarationNames(decl);
      for (const name of names) {
        exportedNames.add(name);
        exports.push({ name, isDefault: false, isReExport: false });
      }
    } else if (item.type === 'ExportNamedDeclaration') {
      if (item.source) {
        // Re-export
        for (const spec of item.specifiers) {
          if (spec.type === 'ExportSpecifier') {
            const exported = spec.exported || spec.orig;
            const name = isIdentifier(exported) ? exported.value : String(exported);
            exports.push({
              name,
              isDefault: false,
              isReExport: true,
              source: item.source.value,
            });
          }
        }
      } else if ('declaration' in item && item.declaration) {
        // export function X() or export const X =
        const decl = item.declaration as swc.Declaration;
        const names = getDeclarationNames(decl);
        for (const name of names) {
          exportedNames.add(name);
          exports.push({ name, isDefault: false, isReExport: false });
        }
      } else {
        // export { X, Y }
        for (const spec of item.specifiers) {
          if (spec.type === 'ExportSpecifier') {
            const orig = spec.orig;
            const name = isIdentifier(orig) ? orig.value : String(orig);
            exportedNames.add(name);
            exports.push({ name, isDefault: false, isReExport: false });
          }
        }
      }
    }
  }

  // Second pass: find components
  for (const item of ast.body) {
    const detected = detectComponentInStatement(
      item,
      filePath,
      source,
      exportedNames,
      defaultExportName
    );
    components.push(...detected);
  }

  return { components, exports };
}

function detectComponentInStatement(
  item: swc.ModuleItem,
  filePath: string,
  source: string,
  exportedNames: Set<string>,
  defaultExportName: string | null
): ComponentInfo[] {
  const components: ComponentInfo[] = [];
  const itemType = item.type;

  if (itemType === 'FunctionDeclaration') {
    const comp = detectFunctionComponent(item as swc.FunctionDeclaration, filePath, source);
    if (comp) {
      comp.isExported = exportedNames.has(comp.name);
      comp.isDefault = comp.name === defaultExportName;
      components.push(comp);
    }
  } else if (itemType === 'VariableDeclaration') {
    const varDecl = item as swc.VariableDeclaration;
    for (const decl of varDecl.declarations) {
      const comp = detectArrowComponent(decl, filePath, source);
      if (comp) {
        comp.isExported = exportedNames.has(comp.name);
        comp.isDefault = comp.name === defaultExportName;
        components.push(comp);
      }
    }
  } else if (itemType === 'ClassDeclaration') {
    const comp = detectClassComponent(item as swc.ClassDeclaration, filePath, source);
    if (comp) {
      comp.isExported = exportedNames.has(comp.name);
      comp.isDefault = comp.name === defaultExportName;
      components.push(comp);
    }
  } else if (itemType === 'ExportDefaultDeclaration') {
    const exportDefault = item as swc.ExportDefaultDeclaration;
    const decl = exportDefault.decl as unknown;
    const declType = (decl as { type?: string })?.type;

    if (declType === 'FunctionDeclaration') {
      const comp = detectFunctionComponent(decl as swc.FunctionDeclaration, filePath, source);
      if (comp) {
        comp.isExported = true;
        comp.isDefault = true;
        components.push(comp);
      }
    } else if (declType === 'ClassDeclaration') {
      const comp = detectClassComponent(decl as swc.ClassDeclaration, filePath, source);
      if (comp) {
        comp.isExported = true;
        comp.isDefault = true;
        components.push(comp);
      }
    } else if (declType === 'ArrowFunctionExpression') {
      const comp = detectArrowFunctionExpression(
        'default',
        decl as swc.ArrowFunctionExpression,
        filePath,
        source
      );
      if (comp) {
        comp.isExported = true;
        comp.isDefault = true;
        components.push(comp);
      }
    } else if (declType === 'FunctionExpression') {
      const func = decl as swc.FunctionExpression;
      const funcName = func.identifier?.value || 'default';
      if (isComponentName(funcName) && returnsJSX(func.body)) {
        const comp: ComponentInfo = {
          name: funcName,
          type: 'functional',
          filePath,
          line: getLineNumber(func.span, source),
          props: extractPropsFromParams(func.params),
          childComponents: findChildComponents(func.body),
          hooks: analyzeHooks(func.body),
          isExported: true,
          isDefault: true,
        };
        components.push(comp);
      }
    } else if (declType === 'ClassExpression') {
      const classExpr = decl as swc.ClassExpression;
      const className = classExpr.identifier?.value || 'default';
      if (isComponentName(className)) {
        const comp = detectClassExpression(classExpr, filePath, source);
        if (comp) {
          comp.name = className;
          comp.isExported = true;
          comp.isDefault = true;
          components.push(comp);
        }
      }
    }
  } else if (itemType === 'ExportDeclaration') {
    // SWC uses ExportDeclaration for: export function X(), export const X =, export class X
    const exportDecl = item as swc.ExportDeclaration;
    const decl = exportDecl.declaration as unknown;
    const declType = (decl as { type?: string })?.type;

    if (declType === 'FunctionDeclaration') {
      const comp = detectFunctionComponent(decl as swc.FunctionDeclaration, filePath, source)
        || detectHookFunction(decl as swc.FunctionDeclaration, filePath, source);
      if (comp) {
        comp.isExported = true;
        components.push(comp);
      }
    } else if (declType === 'VariableDeclaration') {
      const varDecl = decl as swc.VariableDeclaration;
      for (const d of varDecl.declarations) {
        const comp = detectArrowComponent(d, filePath, source)
          || detectHookArrow(d, filePath, source);
        if (comp) {
          comp.isExported = true;
          components.push(comp);
        }
      }
    } else if (declType === 'ClassDeclaration') {
      const comp = detectClassComponent(decl as swc.ClassDeclaration, filePath, source);
      if (comp) {
        comp.isExported = true;
        components.push(comp);
      }
    }
  } else if (itemType === 'ExportNamedDeclaration') {
    const exportNamed = item as swc.ExportNamedDeclaration;
    if ('declaration' in exportNamed && exportNamed.declaration) {
      const decl = exportNamed.declaration as unknown;
      const declType = (decl as { type?: string })?.type;

      if (declType === 'FunctionDeclaration') {
        const comp = detectFunctionComponent(decl as swc.FunctionDeclaration, filePath, source)
          || detectHookFunction(decl as swc.FunctionDeclaration, filePath, source);
        if (comp) {
          comp.isExported = true;
          components.push(comp);
        }
      } else if (declType === 'VariableDeclaration') {
        const varDecl = decl as swc.VariableDeclaration;
        for (const d of varDecl.declarations) {
          const comp = detectArrowComponent(d, filePath, source)
            || detectHookArrow(d, filePath, source);
          if (comp) {
            comp.isExported = true;
            components.push(comp);
          }
        }
      } else if (declType === 'ClassDeclaration') {
        const comp = detectClassComponent(decl as swc.ClassDeclaration, filePath, source);
        if (comp) {
          comp.isExported = true;
          components.push(comp);
        }
      }
    }
  }

  return components;
}

function detectFunctionComponent(
  decl: swc.FunctionDeclaration,
  filePath: string,
  source: string
): ComponentInfo | null {
  if (!decl.identifier) return null;

  const name = decl.identifier.value;
  if (!isComponentName(name)) return null;

  // Check if returns JSX
  if (!returnsJSX(decl.body)) return null;

  const props = extractPropsFromParams(decl.params);
  const childComponents = findChildComponents(decl.body);
  const hooks = analyzeHooks(decl.body);

  return {
    name,
    type: 'functional',
    filePath,
    line: getLineNumber(decl.span, source),
    props,
    childComponents,
    hooks,
    isExported: false,
    isDefault: false,
  };
}

function detectArrowComponent(
  decl: swc.VariableDeclarator,
  filePath: string,
  source: string
): ComponentInfo | null {
  if (decl.id.type !== 'Identifier') return null;

  const name = decl.id.value;
  if (!isComponentName(name)) return null;

  let init = decl.init;
  if (!init) return null;

  // Unwrap memo, forwardRef, etc.
  init = unwrapHOC(init);

  if (
    init.type !== 'ArrowFunctionExpression' &&
    init.type !== 'FunctionExpression'
  ) {
    return null;
  }

  const func = init as swc.ArrowFunctionExpression | swc.FunctionExpression;

  // Check if returns JSX
  const body = func.body;
  if (!returnsJSX(body)) return null;

  const props = extractPropsFromPatterns(func.params);
  const childComponents = findChildComponents(body);
  const hooks = analyzeHooks(body);

  return {
    name,
    type: 'arrow',
    filePath,
    line: getLineNumber(decl.span, source),
    props,
    childComponents,
    hooks,
    isExported: false,
    isDefault: false,
  };
}

function detectArrowFunctionExpression(
  name: string,
  expr: swc.ArrowFunctionExpression,
  filePath: string,
  source: string
): ComponentInfo | null {
  if (!returnsJSX(expr.body)) return null;

  const props = extractPropsFromPatterns(expr.params);
  const childComponents = findChildComponents(expr.body);
  const hooks = analyzeHooks(expr.body);

  return {
    name,
    type: 'arrow',
    filePath,
    line: getLineNumber(expr.span, source),
    props,
    childComponents,
    hooks,
    isExported: false,
    isDefault: false,
  };
}

function detectClassComponent(
  decl: swc.ClassDeclaration,
  filePath: string,
  source: string
): ComponentInfo | null {
  if (!decl.identifier) return null;

  const name = decl.identifier.value;
  if (!isComponentName(name)) return null;

  // Check if extends React.Component or Component
  const superClass = decl.superClass;
  if (!superClass) return null;

  let isReactComponent = false;
  if (superClass.type === 'Identifier') {
    isReactComponent = ['Component', 'PureComponent'].includes(
      superClass.value
    );
  } else if (superClass.type === 'MemberExpression') {
    if (
      superClass.object.type === 'Identifier' &&
      superClass.object.value === 'React' &&
      superClass.property.type === 'Identifier'
    ) {
      isReactComponent = ['Component', 'PureComponent'].includes(
        superClass.property.value
      );
    }
  }

  if (!isReactComponent) return null;

  // Find render method
  const renderMethod = decl.body.find(
    (member) =>
      member.type === 'ClassMethod' &&
      member.key.type === 'Identifier' &&
      member.key.value === 'render'
  );

  if (!renderMethod) return null;

  const childComponents = findChildComponents(
    (renderMethod as swc.ClassMethod).function.body
  );

  return {
    name,
    type: 'class',
    filePath,
    line: getLineNumber(decl.span, source),
    props: [], // Props are accessed via this.props
    childComponents,
    hooks: [],
    isExported: false,
    isDefault: false,
  };
}

function detectClassExpression(
  expr: swc.ClassExpression,
  filePath: string,
  source: string
): ComponentInfo | null {
  // Check if extends React.Component or Component
  const superClass = expr.superClass;
  if (!superClass) return null;

  let isReactComponent = false;
  if (superClass.type === 'Identifier') {
    isReactComponent = ['Component', 'PureComponent'].includes(superClass.value);
  } else if (superClass.type === 'MemberExpression') {
    if (
      superClass.object.type === 'Identifier' &&
      superClass.object.value === 'React' &&
      superClass.property.type === 'Identifier'
    ) {
      isReactComponent = ['Component', 'PureComponent'].includes(superClass.property.value);
    }
  }

  if (!isReactComponent) return null;

  // Find render method
  const renderMethod = expr.body.find(
    (member) =>
      member.type === 'ClassMethod' &&
      member.key.type === 'Identifier' &&
      member.key.value === 'render'
  );

  if (!renderMethod) return null;

  const childComponents = findChildComponents(
    (renderMethod as swc.ClassMethod).function.body
  );

  return {
    name: expr.identifier?.value || 'default',
    type: 'class',
    filePath,
    line: getLineNumber(expr.span, source),
    props: [],
    childComponents,
    hooks: [],
    isExported: false,
    isDefault: false,
  };
}

function isHookName(name: string): boolean {
  return /^use[A-Z]/.test(name);
}

function detectHookFunction(
  decl: swc.FunctionDeclaration,
  filePath: string,
  source: string
): ComponentInfo | null {
  if (!decl.identifier) return null;

  const name = decl.identifier.value;
  if (!isHookName(name)) return null;

  const hooks = analyzeHooks(decl.body);

  return {
    name,
    type: 'functional',
    filePath,
    line: getLineNumber(decl.span, source),
    props: [],
    childComponents: [],
    hooks,
    isExported: false,
    isDefault: false,
  };
}

function detectHookArrow(
  decl: swc.VariableDeclarator,
  filePath: string,
  source: string
): ComponentInfo | null {
  if (decl.id.type !== 'Identifier') return null;

  const name = decl.id.value;
  if (!isHookName(name)) return null;

  let init = decl.init;
  if (!init) return null;

  if (
    init.type !== 'ArrowFunctionExpression' &&
    init.type !== 'FunctionExpression'
  ) {
    return null;
  }

  const func = init as swc.ArrowFunctionExpression | swc.FunctionExpression;
  const hooks = analyzeHooks(func.body);

  return {
    name,
    type: 'arrow',
    filePath,
    line: getLineNumber(decl.span, source),
    props: [],
    childComponents: [],
    hooks,
    isExported: false,
    isDefault: false,
  };
}

function isComponentName(name: string): boolean {
  // Components start with uppercase
  return /^[A-Z]/.test(name);
}

function returnsJSX(
  body: swc.BlockStatement | swc.Expression | undefined | null
): boolean {
  if (!body) return false;

  let found = false;

  walkNode(body, (node) => {
    if (
      node.type === 'JSXElement' ||
      node.type === 'JSXFragment' ||
      node.type === 'JSXText'
    ) {
      found = true;
    }
  });

  return found;
}

function findChildComponents(
  body: swc.BlockStatement | swc.Expression | undefined | null
): string[] {
  if (!body) return [];

  const children = new Set<string>();

  walkNode(body, (node) => {
    if (node.type === 'JSXElement') {
      const opening = (node as swc.JSXElement).opening;
      if (opening.name.type === 'Identifier') {
        const name = opening.name.value;
        if (isComponentName(name)) {
          children.add(name);
        }
      } else if (opening.name.type === 'JSXMemberExpression') {
        // Handle Component.SubComponent
        const memberExpr = opening.name;
        const parts: string[] = [];
        let current: swc.JSXMemberExpression | swc.Identifier = memberExpr;
        while (current.type === 'JSXMemberExpression') {
          parts.unshift(current.property.value);
          current = current.object;
        }
        if (current.type === 'Identifier') {
          parts.unshift(current.value);
        }
        children.add(parts.join('.'));
      }
    }
  });

  return Array.from(children);
}

function extractPropsFromParams(params: swc.Param[]): PropInfo[] {
  const props: PropInfo[] = [];

  if (params.length === 0) return props;

  const firstParam = params[0].pat;
  return extractPropsFromPattern(firstParam);
}

function extractPropsFromPatterns(params: swc.Pattern[] | swc.Param[]): PropInfo[] {
  const props: PropInfo[] = [];

  if (params.length === 0) return props;

  const firstParam = params[0];
  // Handle both Pattern and Param types
  const pattern = 'pat' in firstParam ? (firstParam as swc.Param).pat : firstParam as swc.Pattern;
  return extractPropsFromPattern(pattern);
}

function extractPropsFromPattern(pattern: swc.Pattern): PropInfo[] {
  const props: PropInfo[] = [];

  if (pattern.type === 'ObjectPattern') {
    for (const prop of pattern.properties) {
      if (prop.type === 'AssignmentPatternProperty') {
        // { name } → no value → required; { name = default } → has value → optional
        const hasDefault = prop.value != null;
        props.push({
          name: prop.key.value,
          isRequired: !hasDefault,
          defaultValue: getExpressionText(prop.value),
        });
      } else if (prop.type === 'KeyValuePatternProperty') {
        if (prop.key.type === 'Identifier') {
          // { key: pattern } — check if pattern has a default (e.g. { key: alias = default })
          const hasDefault = prop.value.type === 'AssignmentPattern';
          props.push({
            name: prop.key.value,
            isRequired: !hasDefault,
          });
        }
      } else if (prop.type === 'RestElement') {
        props.push({
          name: '...rest',
          isRequired: false,
        });
      }
    }
  } else if (pattern.type === 'Identifier') {
    // Props object passed as single param
    props.push({
      name: pattern.value,
      isRequired: true,
    });
  }

  return props;
}

function unwrapHOC(expr: swc.Expression): swc.Expression {
  // Unwrap React.memo, React.forwardRef, memo, forwardRef
  if (expr.type === 'CallExpression') {
    const callee = expr.callee;
    let isHOC = false;

    if (callee.type === 'Identifier') {
      isHOC = ['memo', 'forwardRef', 'observer'].includes(callee.value);
    } else if (
      callee.type === 'MemberExpression' &&
      callee.object.type === 'Identifier' &&
      callee.object.value === 'React' &&
      callee.property.type === 'Identifier'
    ) {
      isHOC = ['memo', 'forwardRef'].includes(callee.property.value);
    }

    if (isHOC && expr.arguments.length > 0) {
      return unwrapHOC(expr.arguments[0].expression);
    }
  }

  return expr;
}

function getDeclarationNames(decl: swc.Declaration): string[] {
  const names: string[] = [];

  if (decl.type === 'FunctionDeclaration' && decl.identifier) {
    names.push(decl.identifier.value);
  } else if (decl.type === 'ClassDeclaration' && decl.identifier) {
    names.push(decl.identifier.value);
  } else if (decl.type === 'VariableDeclaration') {
    for (const d of decl.declarations) {
      if (d.id.type === 'Identifier') {
        names.push(d.id.value);
      }
    }
  }

  return names;
}

function getExpressionText(expr: swc.Expression | undefined): string | undefined {
  if (!expr) return undefined;

  if (expr.type === 'StringLiteral') return `"${expr.value}"`;
  if (expr.type === 'NumericLiteral') return String(expr.value);
  if (expr.type === 'BooleanLiteral') return String(expr.value);
  if (expr.type === 'NullLiteral') return 'null';
  if (expr.type === 'Identifier') return expr.value;

  return undefined;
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
