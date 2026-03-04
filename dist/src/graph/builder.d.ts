import type { ScannedFile, Graph } from '../types.js';
export interface BuilderOptions {
    includeHooks?: boolean;
    includeExternalImports?: boolean;
    rootDir: string;
}
export declare function buildGraph(files: ScannedFile[], options: BuilderOptions): Graph;
//# sourceMappingURL=builder.d.ts.map