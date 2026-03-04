export function extractImports(ast) {
    const imports = [];
    for (const item of ast.body) {
        if (item.type === 'ImportDeclaration') {
            imports.push(extractImportDeclaration(item));
        }
        else if (item.type === 'ExportNamedDeclaration' && item.source) {
            // Re-export: export { X } from './module'
            imports.push(extractReExport(item));
        }
        else if (item.type === 'ExportAllDeclaration') {
            // Re-export all: export * from './module'
            imports.push({
                source: item.source.value,
                specifiers: [{ name: '*', isDefault: false, isNamespace: true }],
                isDefault: false,
                isDynamic: false,
                isExternal: isExternalImport(item.source.value),
            });
        }
        else if (item.type === 'VariableDeclaration' ||
            item.type === 'ExpressionStatement') {
            // Check for dynamic imports
            const dynamicImports = extractDynamicImports(item);
            imports.push(...dynamicImports);
        }
    }
    return imports;
}
function extractImportDeclaration(decl) {
    const specifiers = [];
    let hasDefault = false;
    for (const spec of decl.specifiers) {
        if (spec.type === 'ImportDefaultSpecifier') {
            specifiers.push({
                name: spec.local.value,
                isDefault: true,
                isNamespace: false,
            });
            hasDefault = true;
        }
        else if (spec.type === 'ImportNamespaceSpecifier') {
            specifiers.push({
                name: spec.local.value,
                isDefault: false,
                isNamespace: true,
            });
        }
        else if (spec.type === 'ImportSpecifier') {
            const imported = spec.imported;
            const importedName = imported
                ? imported.type === 'Identifier'
                    ? imported.value
                    : imported.value
                : spec.local.value;
            specifiers.push({
                name: importedName,
                alias: importedName !== spec.local.value ? spec.local.value : undefined,
                isDefault: false,
                isNamespace: false,
            });
        }
    }
    return {
        source: decl.source.value,
        specifiers,
        isDefault: hasDefault,
        isDynamic: false,
        isExternal: isExternalImport(decl.source.value),
    };
}
function extractReExport(decl) {
    const specifiers = [];
    let hasDefault = false;
    for (const spec of decl.specifiers) {
        if (spec.type === 'ExportSpecifier') {
            const orig = spec.orig;
            const origName = orig.type === 'Identifier' ? orig.value : orig.value;
            const exported = spec.exported;
            const exportedName = exported
                ? exported.type === 'Identifier'
                    ? exported.value
                    : exported.value
                : origName;
            if (origName === 'default') {
                hasDefault = true;
            }
            specifiers.push({
                name: origName,
                alias: origName !== exportedName ? exportedName : undefined,
                isDefault: origName === 'default',
                isNamespace: false,
            });
        }
        else if (spec.type === 'ExportNamespaceSpecifier') {
            specifiers.push({
                name: '*',
                alias: spec.name.value,
                isDefault: false,
                isNamespace: true,
            });
        }
    }
    return {
        source: decl.source.value,
        specifiers,
        isDefault: hasDefault,
        isDynamic: false,
        isExternal: isExternalImport(decl.source.value),
    };
}
function extractDynamicImports(node) {
    const imports = [];
    // Walk the AST to find dynamic imports
    walkNode(node, (n) => {
        if (n.type === 'CallExpression') {
            const call = n;
            if (call.callee.type === 'Import' && call.arguments.length > 0) {
                const arg = call.arguments[0];
                if (arg.expression.type === 'StringLiteral') {
                    imports.push({
                        source: arg.expression.value,
                        specifiers: [],
                        isDefault: false,
                        isDynamic: true,
                        isExternal: isExternalImport(arg.expression.value),
                    });
                }
            }
            // React.lazy(() => import('./Component'))
            if (call.callee.type === 'MemberExpression' &&
                call.callee.object.type === 'Identifier' &&
                call.callee.object.value === 'React' &&
                call.callee.property.type === 'Identifier' &&
                call.callee.property.value === 'lazy') {
                // Find nested import call
                walkNode(call, (inner) => {
                    if (inner.type === 'CallExpression') {
                        const innerCall = inner;
                        if (innerCall.callee.type === 'Import' &&
                            innerCall.arguments.length > 0) {
                            const innerArg = innerCall.arguments[0];
                            if (innerArg.expression.type === 'StringLiteral') {
                                imports.push({
                                    source: innerArg.expression.value,
                                    specifiers: [],
                                    isDefault: true,
                                    isDynamic: true,
                                    isExternal: isExternalImport(innerArg.expression.value),
                                });
                            }
                        }
                    }
                });
            }
        }
    });
    return imports;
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
export function isExternalImport(source) {
    // External if doesn't start with . or /
    return !source.startsWith('.') && !source.startsWith('/');
}
//# sourceMappingURL=importExtractor.js.map