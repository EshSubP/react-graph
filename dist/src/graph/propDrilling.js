/**
 * Detect prop drilling patterns in the component tree.
 * Prop drilling occurs when a prop is passed through multiple intermediate
 * components without being used.
 */
export function detectPropDrilling(nodes, edges, files) {
    const warnings = [];
    // Build adjacency list for render relationships
    const renderGraph = new Map();
    for (const edge of edges) {
        if (edge.type === 'renders') {
            if (!renderGraph.has(edge.source)) {
                renderGraph.set(edge.source, []);
            }
            renderGraph.get(edge.source).push(edge.target);
        }
    }
    // Build node lookup
    const nodeById = new Map();
    for (const node of nodes) {
        nodeById.set(node.id, node);
    }
    // Track props through the tree
    const propPaths = new Map(); // nodeId -> propName -> path
    // Find root nodes (nodes that are not rendered by anyone)
    const renderedNodes = new Set();
    for (const edge of edges) {
        if (edge.type === 'renders') {
            renderedNodes.add(edge.target);
        }
    }
    const rootNodes = nodes.filter((n) => !renderedNodes.has(n.id));
    // DFS through render tree tracking props
    function tracePropDrilling(nodeId, currentProps, visited) {
        if (visited.has(nodeId))
            return;
        visited.add(nodeId);
        const node = nodeById.get(nodeId);
        if (!node)
            return;
        // Get props this component accepts
        const acceptedProps = new Set(node.props.map((p) => p.name));
        // Check which incoming props are used vs just passed through
        const passedThroughProps = new Map();
        for (const [propName, propInfo] of currentProps) {
            if (!acceptedProps.has(propName)) {
                // This prop is passed through without being declared
                passedThroughProps.set(propName, {
                    origin: propInfo.origin,
                    path: [...propInfo.path, node.name],
                });
            }
        }
        // Get children
        const children = renderGraph.get(nodeId) || [];
        for (const childId of children) {
            const childNode = nodeById.get(childId);
            if (!childNode)
                continue;
            // Find props passed to this child
            const propsToChild = new Map();
            // Add props that the child accepts
            for (const prop of childNode.props) {
                const propName = prop.name;
                // Check if this prop was passed through from parent
                if (passedThroughProps.has(propName)) {
                    const info = passedThroughProps.get(propName);
                    propsToChild.set(propName, info);
                }
                else {
                    // New prop originating from this node
                    propsToChild.set(propName, {
                        origin: node.name,
                        path: [node.name],
                    });
                }
            }
            // Continue tracing
            tracePropDrilling(childId, propsToChild, visited);
        }
        // Report prop drilling warnings for this node
        for (const [propName, propInfo] of passedThroughProps) {
            if (propInfo.path.length >= 2) {
                // Prop passed through 2+ intermediaries
                const existingWarning = warnings.find((w) => w.propName === propName &&
                    w.chain[0] === propInfo.origin);
                if (!existingWarning) {
                    warnings.push({
                        propName,
                        chain: [...propInfo.path],
                        depth: propInfo.path.length,
                    });
                }
            }
        }
    }
    // Start tracing from each root
    for (const root of rootNodes) {
        const initialProps = new Map();
        // Initialize with the root's props
        for (const prop of root.props) {
            initialProps.set(prop.name, {
                origin: root.name,
                path: [root.name],
            });
        }
        tracePropDrilling(root.id, initialProps, new Set());
    }
    // Sort by depth (most severe first)
    warnings.sort((a, b) => b.depth - a.depth);
    return warnings;
}
/**
 * Analyze prop usage patterns to detect potential issues
 */
export function analyzePropsUsage(nodes) {
    const propStats = new Map();
    for (const node of nodes) {
        for (const prop of node.props) {
            const name = prop.name;
            if (!propStats.has(name)) {
                propStats.set(name, { defined: 0, used: 0 });
            }
            propStats.get(name).defined++;
        }
    }
    return propStats;
}
//# sourceMappingURL=propDrilling.js.map