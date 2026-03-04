import type { Graph } from '../types.js';
export interface JsonExportOptions {
    outputPath?: string;
    pretty?: boolean;
}
export declare function exportToJson(graph: Graph, options?: JsonExportOptions): string;
/**
 * Export a minimal JSON suitable for LLM context
 */
export declare function exportMinimalJson(graph: Graph): string;
//# sourceMappingURL=json.d.ts.map