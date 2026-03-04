import type * as swc from '@swc/core';
import type { HookUsage } from '../types.js';
export declare function analyzeHooks(body: swc.BlockStatement | swc.Expression | undefined | null): HookUsage[];
export declare function extractStateVariables(ast: swc.Module): Map<string, string>;
//# sourceMappingURL=hookAnalyzer.d.ts.map