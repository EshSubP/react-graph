import * as path from 'path';
import { classifyNode, getDirectory } from './classifier.js';
import { detectDeadCode } from './deadCode.js';
import { detectPropDrilling } from './propDrilling.js';
export function buildGraph(files, options) {
    const { includeHooks = true, rootDir } = options;
    const nodes = [];
    const edges = [];
    // Maps for quick lookups
    const filePathToComponents = new Map();
    const componentNameToNode = new Map();
    const filePathToNode = new Map();
    const nameToNode = new Map(); // unified name lookup (components + file-level nodes)
    // First pass: Create nodes for all components
    for (const file of files) {
        filePathToComponents.set(file.filePath, file.components);
        for (const component of file.components) {
            const nodeId = createNodeId(file.relativePath, component.name);
            const node = {
                id: nodeId,
                name: component.name,
                type: classifyNode(component, file),
                filePath: file.filePath,
                relativePath: file.relativePath,
                line: component.line,
                componentType: component.type,
                props: component.props,
                hooks: includeHooks ? component.hooks : [],
                isDead: false,
                directory: getDirectory(file.relativePath),
                directive: file.directive,
            };
            nodes.push(node);
            componentNameToNode.set(component.name, node);
            nameToNode.set(component.name, node);
            // Also index by file path for default exports
            if (component.isDefault) {
                filePathToNode.set(file.filePath, node);
            }
        }
        // Create a file-level node if no components found but file is imported
        if (file.components.length === 0) {
            const nodeId = createNodeId(file.relativePath, path.basename(file.relativePath, path.extname(file.relativePath)));
            const node = {
                id: nodeId,
                name: path.basename(file.relativePath, path.extname(file.relativePath)),
                type: 'util',
                filePath: file.filePath,
                relativePath: file.relativePath,
                props: [],
                hooks: [],
                isDead: false,
                directory: getDirectory(file.relativePath),
                directive: file.directive,
            };
            nodes.push(node);
            filePathToNode.set(file.filePath, node);
            nameToNode.set(node.name, node);
        }
    }
    // Second pass: Create edges
    for (const file of files) {
        const fileComponents = file.components;
        for (const component of fileComponents) {
            const sourceNode = componentNameToNode.get(component.name);
            if (!sourceNode)
                continue;
            // Create edges for child components (renders)
            for (const childName of component.childComponents) {
                const targetNode = componentNameToNode.get(childName);
                if (targetNode) {
                    edges.push({
                        source: sourceNode.id,
                        target: targetNode.id,
                        type: 'renders',
                    });
                }
            }
            // Create edges for hooks
            if (includeHooks) {
                for (const hook of component.hooks) {
                    if (hook.isCustom) {
                        const hookNode = nameToNode.get(hook.hookName);
                        if (hookNode) {
                            edges.push({
                                source: sourceNode.id,
                                target: hookNode.id,
                                type: 'uses_hook',
                                label: hook.hookName,
                            });
                        }
                    }
                    // Context usage
                    if (hook.details.contextName) {
                        const contextNode = nameToNode.get(hook.details.contextName);
                        if (contextNode) {
                            edges.push({
                                source: sourceNode.id,
                                target: contextNode.id,
                                type: 'uses_context',
                                label: hook.details.contextName,
                            });
                        }
                    }
                }
            }
        }
        // Create edges for imports
        for (const imp of file.imports) {
            if (imp.isExternal)
                continue;
            if (!imp.resolvedPath)
                continue;
            const sourceComponents = fileComponents;
            const targetNode = filePathToNode.get(imp.resolvedPath);
            if (targetNode && sourceComponents.length > 0) {
                // Create import edge from first component in file
                const sourceNode = componentNameToNode.get(sourceComponents[0].name);
                if (sourceNode) {
                    edges.push({
                        source: sourceNode.id,
                        target: targetNode.id,
                        type: 'imports',
                        label: imp.specifiers
                            .map((s) => s.alias || s.name)
                            .join(', '),
                    });
                }
            }
            // Also check for named imports that match component names
            for (const spec of imp.specifiers) {
                const targetByName = componentNameToNode.get(spec.name);
                if (targetByName && sourceComponents.length > 0) {
                    const sourceNode = componentNameToNode.get(sourceComponents[0].name);
                    if (sourceNode &&
                        !edges.some((e) => e.source === sourceNode.id &&
                            e.target === targetByName.id &&
                            e.type === 'imports')) {
                        edges.push({
                            source: sourceNode.id,
                            target: targetByName.id,
                            type: 'imports',
                            label: spec.name,
                        });
                    }
                }
            }
        }
    }
    // Detect dead code
    const deadComponents = detectDeadCode(nodes, edges);
    for (const nodeId of deadComponents) {
        const node = nodes.find((n) => n.id === nodeId);
        if (node) {
            node.isDead = true;
        }
    }
    // Detect prop drilling
    const propDrillingWarnings = detectPropDrilling(nodes, edges, files);
    // Detect circular imports
    const circularImports = detectCircularImports(edges);
    return {
        nodes,
        edges,
        warnings: {
            deadCode: deadComponents,
            propDrilling: propDrillingWarnings,
            circularImports,
        },
        meta: {
            rootDir,
            totalFiles: files.length,
            totalComponents: nodes.length,
            generatedAt: new Date().toISOString(),
        },
    };
}
function createNodeId(relativePath, componentName) {
    // Create a unique ID based on file path and component name
    const pathPart = relativePath
        .replace(/\.[^/.]+$/, '') // Remove extension
        .replace(/[^a-zA-Z0-9]/g, '_'); // Replace special chars
    return `${pathPart}_${componentName}`;
}
function detectCircularImports(edges) {
    const importEdges = edges.filter((e) => e.type === 'imports');
    const graph = new Map();
    for (const edge of importEdges) {
        if (!graph.has(edge.source)) {
            graph.set(edge.source, new Set());
        }
        graph.get(edge.source).add(edge.target);
    }
    const cycles = [];
    const visited = new Set();
    const recursionStack = new Set();
    const path = [];
    function dfs(node) {
        visited.add(node);
        recursionStack.add(node);
        path.push(node);
        const neighbors = graph.get(node) || new Set();
        for (const neighbor of neighbors) {
            if (!visited.has(neighbor)) {
                dfs(neighbor);
            }
            else if (recursionStack.has(neighbor)) {
                // Found a cycle
                const cycleStart = path.indexOf(neighbor);
                if (cycleStart !== -1) {
                    cycles.push([...path.slice(cycleStart), neighbor]);
                }
            }
        }
        path.pop();
        recursionStack.delete(node);
    }
    for (const node of graph.keys()) {
        if (!visited.has(node)) {
            dfs(node);
        }
    }
    return cycles;
}
//# sourceMappingURL=builder.js.map