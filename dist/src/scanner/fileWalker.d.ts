export interface FileWalkerOptions {
    extensions?: string[];
    ignore?: string[];
    respectGitignore?: boolean;
}
export declare function walkFiles(rootDir: string, options?: FileWalkerOptions): Promise<string[]>;
export declare function getRelativePath(filePath: string, rootDir: string): string;
export declare function getDirectory(filePath: string, rootDir: string): string;
//# sourceMappingURL=fileWalker.d.ts.map