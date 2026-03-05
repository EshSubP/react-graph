/**
 * Detect dead code (orphan nodes) in the graph.
 * A component is considered dead if:
 * 1. It's exported from its file
 * 2. But never imported/rendered by any other component
 * 3. And it's not likely an entry point (page, layout, App)
 */
export function detectDeadCode(nodes, edges) {
    const deadNodes = [];
    // Build a set of nodes that are targets of any edge
    const referencedNodes = new Set();
    for (const edge of edges) {
        referencedNodes.add(edge.target);
    }
    // Entry point patterns - these are typically not imported but still used
    const entryPointPatterns = [
        /App$/i,
        /^Index$/i,
        /^Main$/i,
        /^Root$/i,
        /Page$/i,
        /Layout$/i,
        /^_app$/i,
        /^_document$/i,
        /^_error$/i,
    ];
    for (const node of nodes) {
        // Skip if this node is referenced by others
        if (referencedNodes.has(node.id)) {
            continue;
        }
        // Skip entry points
        const isEntryPoint = entryPointPatterns.some((pattern) => pattern.test(node.name));
        if (isEntryPoint) {
            continue;
        }
        // Skip pages (typically entry points for routes)
        if (node.type === 'page' || node.type === 'layout') {
            continue;
        }
        // Skip hooks - they might be exported for external use
        if (node.type === 'hook') {
            continue;
        }
        // Skip context providers - they're typically root-level wrappers
        if (node.type === 'context') {
            continue;
        }
        // Skip if it has no outgoing edges (leaf utility)
        const hasOutgoingEdges = edges.some((e) => e.source === node.id);
        if (!hasOutgoingEdges && node.type === 'util') {
            continue;
        }
        // This node is potentially dead
        deadNodes.push(node.id);
    }
    return deadNodes;
}
/**
 * Get dead code summary grouped by directory
 */
export function getDeadCodeSummary(nodes, deadNodeIds) {
    const summary = new Map();
    const deadSet = new Set(deadNodeIds);
    for (const node of nodes) {
        if (deadSet.has(node.id)) {
            const dir = node.directory;
            if (!summary.has(dir)) {
                summary.set(dir, []);
            }
            summary.get(dir).push(node);
        }
    }
    return summary;
}
//# sourceMappingURL=deadCode.js.map