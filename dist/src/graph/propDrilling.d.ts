import type { GraphNode, GraphEdge, ScannedFile, PropDrillingWarning } from '../types.js';
/**
 * Detect prop drilling patterns in the component tree.
 * Prop drilling occurs when a prop is passed through multiple intermediate
 * components without being used.
 */
export declare function detectPropDrilling(nodes: GraphNode[], edges: GraphEdge[], files: ScannedFile[]): PropDrillingWarning[];
/**
 * Analyze prop usage patterns to detect potential issues
 */
export declare function analyzePropsUsage(nodes: GraphNode[]): Map<string, {
    defined: number;
    used: number;
}>;
//# sourceMappingURL=propDrilling.d.ts.map