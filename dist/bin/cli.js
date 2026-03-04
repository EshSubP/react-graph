#!/usr/bin/env node
import { Command } from 'commander';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import open from 'open';
import { walkFiles, getRelativePath } from '../src/scanner/fileWalker.js';
import { parseFile } from '../src/scanner/parser.js';
import { extractImports } from '../src/scanner/importExtractor.js';
import { detectComponents } from '../src/scanner/componentDetector.js';
import { analyzeHooks } from '../src/scanner/hookAnalyzer.js';
import { ImportResolver } from '../src/scanner/resolver.js';
import { buildGraph } from '../src/graph/builder.js';
import { exportToJson } from '../src/export/json.js';
import { exportToMarkdown } from '../src/export/markdown.js';
import { exportToHtml } from '../src/export/html.js';
const program = new Command();
program
    .name('react-graph')
    .description('Generate interactive dependency graphs for React codebases')
    .version('1.0.0')
    .argument('<directory>', 'Root directory of the React codebase to analyze')
    .option('-e, --export <format>', 'Export format: json, md, html (default: opens browser)', 'browser')
    .option('-o, --output <path>', 'Output file path (for export modes)')
    .option('--no-hooks', 'Exclude hook nodes from the graph')
    .option('--focus <component>', 'Focus on a specific component and its connections')
    .option('--no-open', 'Do not automatically open the browser')
    .option('-v, --verbose', 'Show verbose output')
    .action(async (directory, options) => {
    try {
        await run(directory, options);
    }
    catch (error) {
        console.error('Error:', error instanceof Error ? error.message : error);
        process.exit(1);
    }
});
program.parse();
async function run(directory, options) {
    const rootDir = path.resolve(directory);
    if (!fs.existsSync(rootDir)) {
        throw new Error(`Directory not found: ${rootDir}`);
    }
    const log = options.verbose ? console.log : () => { };
    console.log(`\n🔍 Analyzing React codebase: ${rootDir}\n`);
    // Step 1: Find all React files
    log('📁 Scanning for React files...');
    const files = await walkFiles(rootDir);
    console.log(`   Found ${files.length} files`);
    if (files.length === 0) {
        console.log('\n⚠️  No React files found in the specified directory.');
        console.log('   Make sure the directory contains .js, .jsx, .ts, or .tsx files.\n');
        return;
    }
    // Step 2: Parse files and extract information
    log('🔬 Parsing files...');
    const resolver = new ImportResolver({ rootDir });
    const scannedFiles = [];
    let totalComponents = 0;
    let parseErrors = 0;
    for (const filePath of files) {
        try {
            const { ast, source } = await parseFile(filePath);
            // Extract imports
            let imports = extractImports(ast);
            imports = resolver.resolveImports(imports, filePath);
            // Detect components
            const { components, exports } = detectComponents(ast, filePath, source);
            // Analyze hooks at file level and assign to components
            const fileHooks = analyzeHooks(ast.body);
            for (const component of components) {
                component.hooks = fileHooks;
            }
            totalComponents += components.length;
            scannedFiles.push({
                filePath,
                relativePath: getRelativePath(filePath, rootDir),
                imports,
                components,
                exports,
            });
            log(`   ✓ ${getRelativePath(filePath, rootDir)} (${components.length} components)`);
        }
        catch (error) {
            parseErrors++;
            log(`   ✗ ${getRelativePath(filePath, rootDir)}: ${error instanceof Error ? error.message : error}`);
        }
    }
    console.log(`   Parsed ${scannedFiles.length} files, found ${totalComponents} components`);
    if (parseErrors > 0) {
        console.log(`   ⚠️  ${parseErrors} files had parse errors`);
    }
    // Step 3: Build the graph
    log('\n🔗 Building dependency graph...');
    const graph = buildGraph(scannedFiles, {
        includeHooks: options.hooks,
        rootDir,
    });
    console.log(`   ${graph.nodes.length} nodes, ${graph.edges.length} edges`);
    // Show warnings summary
    if (graph.warnings.deadCode.length > 0) {
        console.log(`   ⚠️  ${graph.warnings.deadCode.length} potentially dead components`);
    }
    if (graph.warnings.propDrilling.length > 0) {
        console.log(`   ⚠️  ${graph.warnings.propDrilling.length} prop drilling issues`);
    }
    if (graph.warnings.circularImports.length > 0) {
        console.log(`   ⚠️  ${graph.warnings.circularImports.length} circular import chains`);
    }
    // Step 4: Filter for focus mode
    if (options.focus) {
        log(`\n🎯 Focusing on: ${options.focus}`);
        filterGraphForFocus(graph, options.focus);
        console.log(`   Filtered to ${graph.nodes.length} nodes, ${graph.edges.length} edges`);
    }
    // Step 5: Export
    console.log('');
    const exportFormat = options.export.toLowerCase();
    if (exportFormat === 'json') {
        const outputPath = options.output || 'react-graph.json';
        exportToJson(graph, { outputPath });
        console.log(`✅ Exported to ${outputPath}`);
    }
    else if (exportFormat === 'md' || exportFormat === 'markdown') {
        const outputPath = options.output || 'react-graph.md';
        exportToMarkdown(graph, { outputPath });
        console.log(`✅ Exported to ${outputPath}`);
    }
    else if (exportFormat === 'html') {
        const outputPath = options.output || 'react-graph.html';
        exportToHtml(graph, { outputPath });
        console.log(`✅ Exported to ${outputPath}`);
        if (options.open) {
            await open(outputPath);
            console.log('   Opened in browser');
        }
    }
    else {
        // Default: create temp HTML and open in browser
        const tempDir = os.tmpdir();
        const tempFile = path.join(tempDir, `react-graph-${Date.now()}.html`);
        exportToHtml(graph, { outputPath: tempFile });
        console.log(`✅ Graph generated successfully!`);
        if (options.open) {
            console.log('   Opening in browser...\n');
            await open(tempFile);
        }
        else {
            console.log(`   HTML file: ${tempFile}\n`);
        }
    }
}
function filterGraphForFocus(graph, focusName) {
    // Find the focus node
    const focusNode = graph.nodes.find(n => n.name.toLowerCase() === focusName.toLowerCase());
    if (!focusNode) {
        console.log(`   ⚠️  Component "${focusName}" not found, showing full graph`);
        return;
    }
    // Find all connected nodes (2 levels deep)
    const connectedIds = new Set([focusNode.id]);
    // First level
    for (const edge of graph.edges) {
        if (edge.source === focusNode.id) {
            connectedIds.add(edge.target);
        }
        if (edge.target === focusNode.id) {
            connectedIds.add(edge.source);
        }
    }
    // Second level
    const firstLevel = new Set(connectedIds);
    for (const edge of graph.edges) {
        if (firstLevel.has(edge.source)) {
            connectedIds.add(edge.target);
        }
        if (firstLevel.has(edge.target)) {
            connectedIds.add(edge.source);
        }
    }
    // Filter nodes and edges
    graph.nodes = graph.nodes.filter(n => connectedIds.has(n.id));
    graph.edges = graph.edges.filter(e => connectedIds.has(e.source) && connectedIds.has(e.target));
}
//# sourceMappingURL=cli.js.map