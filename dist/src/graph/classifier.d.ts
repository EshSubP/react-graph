import type { NodeType, ComponentInfo, ScannedFile } from '../types.js';
export interface ClassificationRules {
    pagePatterns: RegExp[];
    layoutPatterns: RegExp[];
    hookPatterns: RegExp[];
    contextPatterns: RegExp[];
    utilPatterns: RegExp[];
}
export declare function classifyNode(component: ComponentInfo, file: ScannedFile, rules?: ClassificationRules): NodeType;
export declare function getDirectory(filePath: string): string;
export declare function classifyByContent(file: ScannedFile): {
    hasContext: boolean;
    hasHooks: boolean;
};
//# sourceMappingURL=classifier.d.ts.map