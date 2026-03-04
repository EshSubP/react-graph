import type { ImportInfo } from '../types.js';
export interface ResolverOptions {
    rootDir: string;
    aliases?: Record<string, string>;
    extensions?: string[];
}
export declare class ImportResolver {
    private rootDir;
    private aliases;
    private extensions;
    constructor(options: ResolverOptions);
    private loadTsConfigAliases;
    resolve(importSource: string, fromFile: string): string | null;
    private resolveFile;
    private isExternal;
    resolveImports(imports: ImportInfo[], fromFile: string): ImportInfo[];
}
export declare function createResolver(rootDir: string): ImportResolver;
//# sourceMappingURL=resolver.d.ts.map