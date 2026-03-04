import * as swc from '@swc/core';
export interface ParseResult {
    ast: swc.Module;
    filePath: string;
    source: string;
}
export interface ParserOptions {
    syntax?: 'typescript' | 'ecmascript';
    tsx?: boolean;
    jsx?: boolean;
}
export declare function parseFile(filePath: string): Promise<ParseResult>;
export declare function parseSource(source: string, options?: ParserOptions): Promise<swc.Module>;
export declare function getLineNumber(span: swc.Span, source: string): number;
//# sourceMappingURL=parser.d.ts.map