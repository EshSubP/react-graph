import * as fs from 'fs';
import * as path from 'path';
import type { ImportInfo } from '../types.js';

export interface ResolverOptions {
  rootDir: string;
  aliases?: Record<string, string>;
  extensions?: string[];
}

const DEFAULT_EXTENSIONS = ['.tsx', '.ts', '.jsx', '.js'];

export class ImportResolver {
  private rootDir: string;
  private aliases: Record<string, string>;
  private extensions: string[];

  constructor(options: ResolverOptions) {
    this.rootDir = path.resolve(options.rootDir);
    this.aliases = options.aliases || {};
    this.extensions = options.extensions || DEFAULT_EXTENSIONS;

    // Try to load tsconfig.json aliases
    this.loadTsConfigAliases();
  }

  private loadTsConfigAliases(): void {
    const tsconfigPath = path.join(this.rootDir, 'tsconfig.json');

    if (!fs.existsSync(tsconfigPath)) return;

    try {
      const content = fs.readFileSync(tsconfigPath, 'utf-8');
      // Remove comments for JSON parsing
      const jsonContent = content.replace(
        /\/\*[\s\S]*?\*\/|\/\/.*/g,
        ''
      );
      const tsconfig = JSON.parse(jsonContent);

      const paths = tsconfig.compilerOptions?.paths;
      const baseUrl = tsconfig.compilerOptions?.baseUrl || '.';

      if (paths) {
        for (const [alias, targets] of Object.entries(paths)) {
          if (Array.isArray(targets) && targets.length > 0) {
            // Convert "@/*" -> "@/" and "src/*" -> "src/"
            const aliasKey = alias.replace(/\*$/, '');
            const targetPath = (targets[0] as string).replace(/\*$/, '');
            this.aliases[aliasKey] = path.join(this.rootDir, baseUrl, targetPath);
          }
        }
      }
    } catch {
      // Ignore parsing errors
    }
  }

  resolve(importSource: string, fromFile: string): string | null {
    // Skip external imports
    if (this.isExternal(importSource)) {
      return null;
    }

    const fromDir = path.dirname(fromFile);

    // Handle aliases
    let resolvedSource = importSource;
    for (const [alias, target] of Object.entries(this.aliases)) {
      if (importSource.startsWith(alias)) {
        resolvedSource = importSource.replace(alias, target + '/');
        break;
      }
    }

    // Handle relative paths
    let targetPath: string;
    if (resolvedSource.startsWith('.')) {
      targetPath = path.resolve(fromDir, resolvedSource);
    } else if (resolvedSource.startsWith('/')) {
      targetPath = resolvedSource;
    } else {
      // Absolute import without alias - try from root
      targetPath = path.resolve(this.rootDir, resolvedSource);
    }

    // Try to resolve the file
    return this.resolveFile(targetPath);
  }

  private resolveFile(targetPath: string): string | null {
    // Direct file match
    if (fs.existsSync(targetPath) && fs.statSync(targetPath).isFile()) {
      return targetPath;
    }

    // Try with extensions
    for (const ext of this.extensions) {
      const withExt = targetPath + ext;
      if (fs.existsSync(withExt) && fs.statSync(withExt).isFile()) {
        return withExt;
      }
    }

    // Try index files
    if (fs.existsSync(targetPath) && fs.statSync(targetPath).isDirectory()) {
      for (const ext of this.extensions) {
        const indexFile = path.join(targetPath, `index${ext}`);
        if (fs.existsSync(indexFile) && fs.statSync(indexFile).isFile()) {
          return indexFile;
        }
      }
    }

    // Try as directory with index
    for (const ext of this.extensions) {
      const indexFile = path.join(targetPath, `index${ext}`);
      if (fs.existsSync(indexFile) && fs.statSync(indexFile).isFile()) {
        return indexFile;
      }
    }

    return null;
  }

  private isExternal(source: string): boolean {
    // External if doesn't start with . / or an alias
    if (source.startsWith('.') || source.startsWith('/')) {
      return false;
    }

    // Check if it starts with an alias
    for (const alias of Object.keys(this.aliases)) {
      if (source.startsWith(alias)) {
        return false;
      }
    }

    return true;
  }

  resolveImports(imports: ImportInfo[], fromFile: string): ImportInfo[] {
    return imports.map((imp) => {
      if (imp.isExternal) {
        return imp;
      }

      const resolved = this.resolve(imp.source, fromFile);
      return {
        ...imp,
        resolvedPath: resolved || undefined,
      };
    });
  }
}

export function createResolver(rootDir: string): ImportResolver {
  return new ImportResolver({ rootDir });
}
