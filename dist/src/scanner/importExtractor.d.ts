import type * as swc from '@swc/core';
import type { ImportInfo } from '../types.js';
export declare function extractImports(ast: swc.Module): ImportInfo[];
export declare function isExternalImport(source: string): boolean;
//# sourceMappingURL=importExtractor.d.ts.map