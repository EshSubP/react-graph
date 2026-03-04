import * as path from 'path';
import type { NodeType, ComponentInfo, ScannedFile } from '../types.js';

export interface ClassificationRules {
  pagePatterns: RegExp[];
  layoutPatterns: RegExp[];
  hookPatterns: RegExp[];
  contextPatterns: RegExp[];
  utilPatterns: RegExp[];
}

const DEFAULT_RULES: ClassificationRules = {
  pagePatterns: [
    /\/pages?\//i,
    /\/app\//i,
    /\/routes?\//i,
    /\/views?\//i,
    /Page\.(tsx?|jsx?)$/,
    /\.page\.(tsx?|jsx?)$/,
  ],
  layoutPatterns: [
    /\/layouts?\//i,
    /Layout\.(tsx?|jsx?)$/,
    /\.layout\.(tsx?|jsx?)$/,
    /Layout$/,
  ],
  hookPatterns: [
    /\/hooks?\//i,
    /^use[A-Z]/,
    /\.hook\.(tsx?|jsx?)$/,
  ],
  contextPatterns: [
    /\/contexts?\//i,
    /\/providers?\//i,
    /Context\.(tsx?|jsx?)$/,
    /Provider\.(tsx?|jsx?)$/,
    /Context$/,
    /Provider$/,
  ],
  utilPatterns: [
    /\/utils?\//i,
    /\/helpers?\//i,
    /\/lib\//i,
    /\/services?\//i,
    /\/api\//i,
  ],
};

export function classifyNode(
  component: ComponentInfo,
  file: ScannedFile,
  rules: ClassificationRules = DEFAULT_RULES
): NodeType {
  const filePath = file.relativePath;
  const componentName = component.name;

  // Check hook patterns first (by naming convention)
  if (componentName.match(/^use[A-Z]/)) {
    return 'hook';
  }

  // Check file path patterns
  for (const pattern of rules.hookPatterns) {
    if (filePath.match(pattern) || componentName.match(pattern)) {
      return 'hook';
    }
  }

  // Check context patterns
  for (const pattern of rules.contextPatterns) {
    if (filePath.match(pattern) || componentName.match(pattern)) {
      return 'context';
    }
  }

  // Check layout patterns
  for (const pattern of rules.layoutPatterns) {
    if (filePath.match(pattern) || componentName.match(pattern)) {
      return 'layout';
    }
  }

  // Check page patterns
  for (const pattern of rules.pagePatterns) {
    if (filePath.match(pattern) || componentName.match(pattern)) {
      return 'page';
    }
  }

  // Check util patterns
  for (const pattern of rules.utilPatterns) {
    if (filePath.match(pattern)) {
      return 'util';
    }
  }

  // Default to component
  return 'component';
}

export function getDirectory(filePath: string): string {
  const dir = path.dirname(filePath);
  // Get the first meaningful directory segment
  const parts = dir.split(path.sep).filter((p) => p && p !== '.');
  return parts[0] || 'root';
}

export function classifyByContent(
  file: ScannedFile
): { hasContext: boolean; hasHooks: boolean } {
  let hasContext = false;
  let hasHooks = false;

  for (const imp of file.imports) {
    if (
      imp.specifiers.some(
        (s) =>
          s.name === 'createContext' ||
          s.name === 'useContext' ||
          s.name.endsWith('Context')
      )
    ) {
      hasContext = true;
    }

    if (imp.specifiers.some((s) => s.name.match(/^use[A-Z]/))) {
      hasHooks = true;
    }
  }

  for (const comp of file.components) {
    if (comp.hooks.length > 0) {
      hasHooks = true;
    }
  }

  return { hasContext, hasHooks };
}
