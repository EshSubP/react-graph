import * as fs from 'fs';
export function exportToMarkdown(graph, options = {}) {
    const { includeWarnings = true } = options;
    const lines = [];
    // Header
    lines.push('# React Codebase Graph');
    lines.push('');
    lines.push(`Generated: ${graph.meta.generatedAt}`);
    lines.push(`Root: \`${graph.meta.rootDir}\``);
    lines.push('');
    // Summary
    lines.push('## Summary');
    lines.push('');
    lines.push(`- **Total Files**: ${graph.meta.totalFiles}`);
    lines.push(`- **Total Components**: ${graph.meta.totalComponents}`);
    lines.push(`- **Dead Components**: ${graph.warnings.deadCode.length}`);
    lines.push(`- **Prop Drilling Warnings**: ${graph.warnings.propDrilling.length}`);
    lines.push(`- **Circular Imports**: ${graph.warnings.circularImports.length}`);
    lines.push('');
    // Group nodes by type
    const nodesByType = groupByType(graph.nodes);
    // Components by type
    for (const [type, nodes] of nodesByType) {
        lines.push(`## ${formatTypeName(type)} (${nodes.length})`);
        lines.push('');
        for (const node of nodes) {
            const deadBadge = node.isDead ? ' ⚠️ *Dead*' : '';
            lines.push(`### ${node.name}${deadBadge}`);
            lines.push('');
            lines.push(`- **Path**: \`${node.relativePath}\``);
            if (node.line) {
                lines.push(`- **Line**: ${node.line}`);
            }
            lines.push(`- **Type**: ${node.componentType || 'N/A'}`);
            if (node.directive) {
                lines.push(`- **Directive**: \`${node.directive}\``);
            }
            if (node.props.length > 0) {
                lines.push(`- **Props**: ${node.props.map((p) => p.name).join(', ')}`);
            }
            if (node.hooks.length > 0) {
                lines.push('- **Hooks**:');
                for (const h of node.hooks) {
                    const desc = h.details?.description;
                    lines.push(`  - \`${h.hookName}\`${desc ? ` — ${desc}` : ''}`);
                }
            }
            // Find relationships
            const renderedBy = graph.edges
                .filter((e) => e.target === node.id && e.type === 'renders')
                .map((e) => getNodeName(graph.nodes, e.source));
            const renders = graph.edges
                .filter((e) => e.source === node.id && e.type === 'renders')
                .map((e) => getNodeName(graph.nodes, e.target));
            if (renderedBy.length > 0) {
                lines.push(`- **Rendered By**: ${renderedBy.join(', ')}`);
            }
            if (renders.length > 0) {
                lines.push(`- **Renders**: ${renders.join(', ')}`);
            }
            lines.push('');
        }
    }
    // Warnings section
    if (includeWarnings) {
        lines.push('## Warnings');
        lines.push('');
        // Dead code
        if (graph.warnings.deadCode.length > 0) {
            lines.push('### Dead Components');
            lines.push('');
            lines.push('These components are exported but never imported or rendered:');
            lines.push('');
            for (const nodeId of graph.warnings.deadCode) {
                const node = graph.nodes.find((n) => n.id === nodeId);
                if (node) {
                    lines.push(`- \`${node.name}\` in \`${node.relativePath}\``);
                }
            }
            lines.push('');
        }
        // Prop drilling
        if (graph.warnings.propDrilling.length > 0) {
            lines.push('### Prop Drilling');
            lines.push('');
            lines.push('Props being passed through multiple components without being used:');
            lines.push('');
            for (const warning of graph.warnings.propDrilling) {
                lines.push(`- **\`${warning.propName}\`**: ${warning.chain.join(' → ')} (depth: ${warning.depth})`);
            }
            lines.push('');
        }
        // Circular imports
        if (graph.warnings.circularImports.length > 0) {
            lines.push('### Circular Imports');
            lines.push('');
            for (const cycle of graph.warnings.circularImports) {
                lines.push(`- ${cycle.join(' → ')}`);
            }
            lines.push('');
        }
    }
    // Dependency tree
    lines.push('## Dependency Tree');
    lines.push('');
    lines.push('```');
    lines.push(generateDependencyTree(graph));
    lines.push('```');
    const output = lines.join('\n');
    if (options.outputPath) {
        fs.writeFileSync(options.outputPath, output, 'utf-8');
    }
    return output;
}
function groupByType(nodes) {
    const groups = new Map();
    for (const node of nodes) {
        if (!groups.has(node.type)) {
            groups.set(node.type, []);
        }
        groups.get(node.type).push(node);
    }
    // Sort nodes within each group
    for (const [, nodeList] of groups) {
        nodeList.sort((a, b) => a.name.localeCompare(b.name));
    }
    return groups;
}
function formatTypeName(type) {
    const names = {
        page: 'Pages',
        layout: 'Layouts',
        component: 'Components',
        hook: 'Hooks',
        context: 'Contexts',
        util: 'Utilities',
        external: 'External',
    };
    return names[type] || type;
}
function getNodeName(nodes, nodeId) {
    const node = nodes.find((n) => n.id === nodeId);
    return node ? node.name : nodeId;
}
function generateDependencyTree(graph) {
    const lines = [];
    // Find root nodes (not rendered by anyone)
    const renderedNodes = new Set(graph.edges.filter((e) => e.type === 'renders').map((e) => e.target));
    const roots = graph.nodes.filter((n) => !renderedNodes.has(n.id) && n.type !== 'hook' && n.type !== 'util');
    const renderGraph = new Map();
    for (const edge of graph.edges) {
        if (edge.type === 'renders') {
            if (!renderGraph.has(edge.source)) {
                renderGraph.set(edge.source, []);
            }
            renderGraph.get(edge.source).push(edge.target);
        }
    }
    function printTree(nodeId, prefix, isLast, visited) {
        const node = graph.nodes.find((n) => n.id === nodeId);
        if (!node)
            return;
        const connector = isLast ? '└── ' : '├── ';
        const deadMark = node.isDead ? ' (dead)' : '';
        lines.push(`${prefix}${connector}${node.name}${deadMark}`);
        if (visited.has(nodeId)) {
            lines.push(`${prefix}${isLast ? '    ' : '│   '}└── (circular)`);
            return;
        }
        visited.add(nodeId);
        const children = renderGraph.get(nodeId) || [];
        for (let i = 0; i < children.length; i++) {
            const childPrefix = prefix + (isLast ? '    ' : '│   ');
            printTree(children[i], childPrefix, i === children.length - 1, visited);
        }
    }
    for (let i = 0; i < roots.length; i++) {
        printTree(roots[i].id, '', i === roots.length - 1, new Set());
    }
    return lines.join('\n');
}
//# sourceMappingURL=markdown.js.map