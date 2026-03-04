import type { GraphNode, GraphEdge } from '../types.js';
/**
 * Detect dead code (orphan nodes) in the graph.
 * A component is considered dead if:
 * 1. It's exported from its file
 * 2. But never imported/rendered by any other component
 * 3. And it's not likely an entry point (page, layout, App)
 */
export declare function detectDeadCode(nodes: GraphNode[], edges: GraphEdge[]): string[];
/**
 * Get dead code summary grouped by directory
 */
export declare function getDeadCodeSummary(nodes: GraphNode[], deadNodeIds: string[]): Map<string, GraphNode[]>;
//# sourceMappingURL=deadCode.d.ts.map