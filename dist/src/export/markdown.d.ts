import type { Graph } from '../types.js';
export interface MarkdownExportOptions {
    outputPath?: string;
    includeWarnings?: boolean;
}
export declare function exportToMarkdown(graph: Graph, options?: MarkdownExportOptions): string;
//# sourceMappingURL=markdown.d.ts.map