import { glob } from 'glob';
import * as fs from 'fs';
import * as path from 'path';
const DEFAULT_EXTENSIONS = ['.jsx', '.tsx', '.js', '.ts'];
const DEFAULT_IGNORE = [
    '**/node_modules/**',
    '**/dist/**',
    '**/build/**',
    '**/.next/**',
    '**/coverage/**',
    '**/__tests__/**',
    '**/*.test.*',
    '**/*.spec.*',
    '**/*.d.ts',
];
export async function walkFiles(rootDir, options = {}) {
    const { extensions = DEFAULT_EXTENSIONS, ignore = DEFAULT_IGNORE, respectGitignore = true, } = options;
    const absoluteRoot = path.resolve(rootDir);
    if (!fs.existsSync(absoluteRoot)) {
        throw new Error(`Directory not found: ${absoluteRoot}`);
    }
    const stats = fs.statSync(absoluteRoot);
    if (!stats.isDirectory()) {
        throw new Error(`Not a directory: ${absoluteRoot}`);
    }
    // Build glob pattern for extensions
    const extPattern = extensions.length === 1
        ? `**/*${extensions[0]}`
        : `**/*{${extensions.join(',')}}`;
    // Add gitignore patterns if applicable
    let ignorePatterns = [...ignore];
    if (respectGitignore) {
        const gitignorePatterns = parseGitignore(absoluteRoot);
        ignorePatterns = [...ignorePatterns, ...gitignorePatterns];
    }
    const files = await glob(extPattern, {
        cwd: absoluteRoot,
        absolute: true,
        ignore: ignorePatterns,
        nodir: true,
    });
    // Filter out non-React files (files that are clearly not React components)
    return files.filter((file) => {
        const basename = path.basename(file);
        // Skip config files
        if (basename.match(/^(jest|babel|webpack|vite|eslint|prettier)/i)) {
            return false;
        }
        // Skip setup files
        if (basename.match(/^(setupTests|setup)\./i)) {
            return false;
        }
        return true;
    });
}
function parseGitignore(rootDir) {
    const gitignorePath = path.join(rootDir, '.gitignore');
    if (!fs.existsSync(gitignorePath)) {
        return [];
    }
    try {
        const content = fs.readFileSync(gitignorePath, 'utf-8');
        return content
            .split('\n')
            .map((line) => line.trim())
            .filter((line) => line && !line.startsWith('#'))
            .map((pattern) => {
            // Convert gitignore patterns to glob patterns
            if (pattern.startsWith('/')) {
                // Anchored to root
                return pattern.slice(1);
            }
            if (!pattern.startsWith('**/')) {
                // Match anywhere in tree
                return `**/${pattern}`;
            }
            return pattern;
        });
    }
    catch {
        return [];
    }
}
export function getRelativePath(filePath, rootDir) {
    return path.relative(rootDir, filePath);
}
export function getDirectory(filePath, rootDir) {
    const relative = getRelativePath(filePath, rootDir);
    return path.dirname(relative);
}
//# sourceMappingURL=fileWalker.js.map