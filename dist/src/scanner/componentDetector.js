import { getLineNumber } from './parser.js';
import { analyzeHooks } from './hookAnalyzer.js';
// Type guard helpers
function isIdentifier(node) {
    return !!node && typeof node === 'object' && node.type === 'Identifier';
}
function isFunctionDeclaration(node) {
    return !!node && typeof node === 'object' && node.type === 'FunctionDeclaration';
}
function isClassDeclaration(node) {
    return !!node && typeof node === 'object' && node.type === 'ClassDeclaration';
}
function isArrowFunctionExpression(node) {
    return !!node && typeof node === 'object' && node.type === 'ArrowFunctionExpression';
}
function isVariableDeclaration(node) {
    return !!node && typeof node === 'object' && node.type === 'VariableDeclaration';
}
export function extractDirective(ast) {
    for (const item of ast.body) {
        if (item.type === 'ExpressionStatement' &&
            item.expression.type === 'StringLiteral') {
            const value = item.expression.value;
            if (value === 'use client' || value === 'use server') {
                return value;
            }
        }
        else {
            // Stop at the first non-directive statement
            break;
        }
    }
    return undefined;
}
export function detectComponents(ast, filePath, source) {
    const components = [];
    const exports = [];
    const exportedNames = new Set();
    let defaultExportName = null;
    // First pass: collect exports
    for (const item of ast.body) {
        if (item.type === 'ExportDefaultDeclaration') {
            const decl = item.decl;
            const declType = decl?.type;
            if (declType === 'Identifier') {
                const name = decl.value;
                exportedNames.add(name);
                defaultExportName = name;
                exports.push({ name, isDefault: true, isReExport: false });
            }
            else if (declType === 'FunctionDeclaration') {
                const funcDecl = decl;
                if (funcDecl.identifier) {
                    exportedNames.add(funcDecl.identifier.value);
                    defaultExportName = funcDecl.identifier.value;
                    exports.push({
                        name: funcDecl.identifier.value,
                        isDefault: true,
                        isReExport: false,
                    });
                }
            }
            else if (declType === 'ClassDeclaration') {
                const classDecl = decl;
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
        }
        else if (item.type === 'ExportDeclaration') {
            // export function X() or export const X = (SWC uses ExportDeclaration for inline exports)
            const decl = item.declaration;
            const names = getDeclarationNames(decl);
            for (const name of names) {
                exportedNames.add(name);
                exports.push({ name, isDefault: false, isReExport: false });
            }
        }
        else if (item.type === 'ExportNamedDeclaration') {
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
            }
            else if ('declaration' in item && item.declaration) {
                // export function X() or export const X =
                const decl = item.declaration;
                const names = getDeclarationNames(decl);
                for (const name of names) {
                    exportedNames.add(name);
                    exports.push({ name, isDefault: false, isReExport: false });
                }
            }
            else {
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
        const detected = detectComponentInStatement(item, filePath, source, exportedNames, defaultExportName);
        components.push(...detected);
    }
    return { components, exports };
}
function detectComponentInStatement(item, filePath, source, exportedNames, defaultExportName) {
    const components = [];
    const itemType = item.type;
    if (itemType === 'FunctionDeclaration') {
        const comp = detectFunctionComponent(item, filePath, source);
        if (comp) {
            comp.isExported = exportedNames.has(comp.name);
            comp.isDefault = comp.name === defaultExportName;
            components.push(comp);
        }
    }
    else if (itemType === 'VariableDeclaration') {
        const varDecl = item;
        for (const decl of varDecl.declarations) {
            const comp = detectArrowComponent(decl, filePath, source);
            if (comp) {
                comp.isExported = exportedNames.has(comp.name);
                comp.isDefault = comp.name === defaultExportName;
                components.push(comp);
            }
        }
    }
    else if (itemType === 'ClassDeclaration') {
        const comp = detectClassComponent(item, filePath, source);
        if (comp) {
            comp.isExported = exportedNames.has(comp.name);
            comp.isDefault = comp.name === defaultExportName;
            components.push(comp);
        }
    }
    else if (itemType === 'ExportDefaultDeclaration') {
        const exportDefault = item;
        const decl = exportDefault.decl;
        const declType = decl?.type;
        if (declType === 'FunctionDeclaration') {
            const comp = detectFunctionComponent(decl, filePath, source);
            if (comp) {
                comp.isExported = true;
                comp.isDefault = true;
                components.push(comp);
            }
        }
        else if (declType === 'ClassDeclaration') {
            const comp = detectClassComponent(decl, filePath, source);
            if (comp) {
                comp.isExported = true;
                comp.isDefault = true;
                components.push(comp);
            }
        }
        else if (declType === 'ArrowFunctionExpression') {
            const comp = detectArrowFunctionExpression('default', decl, filePath, source);
            if (comp) {
                comp.isExported = true;
                comp.isDefault = true;
                components.push(comp);
            }
        }
        else if (declType === 'FunctionExpression') {
            const func = decl;
            const funcName = func.identifier?.value || 'default';
            if (isComponentName(funcName) && returnsJSX(func.body)) {
                const comp = {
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
        }
        else if (declType === 'ClassExpression') {
            const classExpr = decl;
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
    }
    else if (itemType === 'ExportDeclaration') {
        // SWC uses ExportDeclaration for: export function X(), export const X =, export class X
        const exportDecl = item;
        const decl = exportDecl.declaration;
        const declType = decl?.type;
        if (declType === 'FunctionDeclaration') {
            const comp = detectFunctionComponent(decl, filePath, source)
                || detectHookFunction(decl, filePath, source);
            if (comp) {
                comp.isExported = true;
                components.push(comp);
            }
        }
        else if (declType === 'VariableDeclaration') {
            const varDecl = decl;
            for (const d of varDecl.declarations) {
                const comp = detectArrowComponent(d, filePath, source)
                    || detectHookArrow(d, filePath, source);
                if (comp) {
                    comp.isExported = true;
                    components.push(comp);
                }
            }
        }
        else if (declType === 'ClassDeclaration') {
            const comp = detectClassComponent(decl, filePath, source);
            if (comp) {
                comp.isExported = true;
                components.push(comp);
            }
        }
    }
    else if (itemType === 'ExportNamedDeclaration') {
        const exportNamed = item;
        if ('declaration' in exportNamed && exportNamed.declaration) {
            const decl = exportNamed.declaration;
            const declType = decl?.type;
            if (declType === 'FunctionDeclaration') {
                const comp = detectFunctionComponent(decl, filePath, source)
                    || detectHookFunction(decl, filePath, source);
                if (comp) {
                    comp.isExported = true;
                    components.push(comp);
                }
            }
            else if (declType === 'VariableDeclaration') {
                const varDecl = decl;
                for (const d of varDecl.declarations) {
                    const comp = detectArrowComponent(d, filePath, source)
                        || detectHookArrow(d, filePath, source);
                    if (comp) {
                        comp.isExported = true;
                        components.push(comp);
                    }
                }
            }
            else if (declType === 'ClassDeclaration') {
                const comp = detectClassComponent(decl, filePath, source);
                if (comp) {
                    comp.isExported = true;
                    components.push(comp);
                }
            }
        }
    }
    return components;
}
function detectFunctionComponent(decl, filePath, source) {
    if (!decl.identifier)
        return null;
    const name = decl.identifier.value;
    if (!isComponentName(name))
        return null;
    // Check if returns JSX
    if (!returnsJSX(decl.body))
        return null;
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
function detectArrowComponent(decl, filePath, source) {
    if (decl.id.type !== 'Identifier')
        return null;
    const name = decl.id.value;
    if (!isComponentName(name))
        return null;
    let init = decl.init;
    if (!init)
        return null;
    // Unwrap memo, forwardRef, etc.
    init = unwrapHOC(init);
    if (init.type !== 'ArrowFunctionExpression' &&
        init.type !== 'FunctionExpression') {
        return null;
    }
    const func = init;
    // Check if returns JSX
    const body = func.body;
    if (!returnsJSX(body))
        return null;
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
function detectArrowFunctionExpression(name, expr, filePath, source) {
    if (!returnsJSX(expr.body))
        return null;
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
function detectClassComponent(decl, filePath, source) {
    if (!decl.identifier)
        return null;
    const name = decl.identifier.value;
    if (!isComponentName(name))
        return null;
    // Check if extends React.Component or Component
    const superClass = decl.superClass;
    if (!superClass)
        return null;
    let isReactComponent = false;
    if (superClass.type === 'Identifier') {
        isReactComponent = ['Component', 'PureComponent'].includes(superClass.value);
    }
    else if (superClass.type === 'MemberExpression') {
        if (superClass.object.type === 'Identifier' &&
            superClass.object.value === 'React' &&
            superClass.property.type === 'Identifier') {
            isReactComponent = ['Component', 'PureComponent'].includes(superClass.property.value);
        }
    }
    if (!isReactComponent)
        return null;
    // Find render method
    const renderMethod = decl.body.find((member) => member.type === 'ClassMethod' &&
        member.key.type === 'Identifier' &&
        member.key.value === 'render');
    if (!renderMethod)
        return null;
    const childComponents = findChildComponents(renderMethod.function.body);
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
function detectClassExpression(expr, filePath, source) {
    // Check if extends React.Component or Component
    const superClass = expr.superClass;
    if (!superClass)
        return null;
    let isReactComponent = false;
    if (superClass.type === 'Identifier') {
        isReactComponent = ['Component', 'PureComponent'].includes(superClass.value);
    }
    else if (superClass.type === 'MemberExpression') {
        if (superClass.object.type === 'Identifier' &&
            superClass.object.value === 'React' &&
            superClass.property.type === 'Identifier') {
            isReactComponent = ['Component', 'PureComponent'].includes(superClass.property.value);
        }
    }
    if (!isReactComponent)
        return null;
    // Find render method
    const renderMethod = expr.body.find((member) => member.type === 'ClassMethod' &&
        member.key.type === 'Identifier' &&
        member.key.value === 'render');
    if (!renderMethod)
        return null;
    const childComponents = findChildComponents(renderMethod.function.body);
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
function isHookName(name) {
    return /^use[A-Z]/.test(name);
}
function detectHookFunction(decl, filePath, source) {
    if (!decl.identifier)
        return null;
    const name = decl.identifier.value;
    if (!isHookName(name))
        return null;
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
function detectHookArrow(decl, filePath, source) {
    if (decl.id.type !== 'Identifier')
        return null;
    const name = decl.id.value;
    if (!isHookName(name))
        return null;
    let init = decl.init;
    if (!init)
        return null;
    if (init.type !== 'ArrowFunctionExpression' &&
        init.type !== 'FunctionExpression') {
        return null;
    }
    const func = init;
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
function isComponentName(name) {
    // Components start with uppercase
    return /^[A-Z]/.test(name);
}
function returnsJSX(body) {
    if (!body)
        return false;
    let found = false;
    walkNode(body, (node) => {
        if (node.type === 'JSXElement' ||
            node.type === 'JSXFragment' ||
            node.type === 'JSXText') {
            found = true;
        }
    });
    return found;
}
function findChildComponents(body) {
    if (!body)
        return [];
    const children = new Set();
    walkNode(body, (node) => {
        if (node.type === 'JSXElement') {
            const opening = node.opening;
            if (opening.name.type === 'Identifier') {
                const name = opening.name.value;
                if (isComponentName(name)) {
                    children.add(name);
                }
            }
            else if (opening.name.type === 'JSXMemberExpression') {
                // Handle Component.SubComponent
                const memberExpr = opening.name;
                const parts = [];
                let current = memberExpr;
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
function extractPropsFromParams(params) {
    const props = [];
    if (params.length === 0)
        return props;
    const firstParam = params[0].pat;
    return extractPropsFromPattern(firstParam);
}
function extractPropsFromPatterns(params) {
    const props = [];
    if (params.length === 0)
        return props;
    const firstParam = params[0];
    // Handle both Pattern and Param types
    const pattern = 'pat' in firstParam ? firstParam.pat : firstParam;
    return extractPropsFromPattern(pattern);
}
function extractPropsFromPattern(pattern) {
    const props = [];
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
            }
            else if (prop.type === 'KeyValuePatternProperty') {
                if (prop.key.type === 'Identifier') {
                    // { key: pattern } — check if pattern has a default (e.g. { key: alias = default })
                    const hasDefault = prop.value.type === 'AssignmentPattern';
                    props.push({
                        name: prop.key.value,
                        isRequired: !hasDefault,
                    });
                }
            }
            else if (prop.type === 'RestElement') {
                props.push({
                    name: '...rest',
                    isRequired: false,
                });
            }
        }
    }
    else if (pattern.type === 'Identifier') {
        // Props object passed as single param
        props.push({
            name: pattern.value,
            isRequired: true,
        });
    }
    return props;
}
function unwrapHOC(expr) {
    // Unwrap React.memo, React.forwardRef, memo, forwardRef
    if (expr.type === 'CallExpression') {
        const callee = expr.callee;
        let isHOC = false;
        if (callee.type === 'Identifier') {
            isHOC = ['memo', 'forwardRef', 'observer'].includes(callee.value);
        }
        else if (callee.type === 'MemberExpression' &&
            callee.object.type === 'Identifier' &&
            callee.object.value === 'React' &&
            callee.property.type === 'Identifier') {
            isHOC = ['memo', 'forwardRef'].includes(callee.property.value);
        }
        if (isHOC && expr.arguments.length > 0) {
            return unwrapHOC(expr.arguments[0].expression);
        }
    }
    return expr;
}
function getDeclarationNames(decl) {
    const names = [];
    if (decl.type === 'FunctionDeclaration' && decl.identifier) {
        names.push(decl.identifier.value);
    }
    else if (decl.type === 'ClassDeclaration' && decl.identifier) {
        names.push(decl.identifier.value);
    }
    else if (decl.type === 'VariableDeclaration') {
        for (const d of decl.declarations) {
            if (d.id.type === 'Identifier') {
                names.push(d.id.value);
            }
        }
    }
    return names;
}
function getExpressionText(expr) {
    if (!expr)
        return undefined;
    if (expr.type === 'StringLiteral')
        return `"${expr.value}"`;
    if (expr.type === 'NumericLiteral')
        return String(expr.value);
    if (expr.type === 'BooleanLiteral')
        return String(expr.value);
    if (expr.type === 'NullLiteral')
        return 'null';
    if (expr.type === 'Identifier')
        return expr.value;
    return undefined;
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
//# sourceMappingURL=componentDetector.js.map