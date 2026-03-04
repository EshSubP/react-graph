import type * as swc from '@swc/core';
import type { ComponentInfo, ExportInfo } from '../types.js';
export interface DetectedComponents {
    components: ComponentInfo[];
    exports: ExportInfo[];
}
export declare function detectComponents(ast: swc.Module, filePath: string, source: string): DetectedComponents;
//# sourceMappingURL=componentDetector.d.ts.map