import * as fs from 'fs';
import type { Graph } from '../types.js';

export interface JsonExportOptions {
  outputPath?: string;
  pretty?: boolean;
}

export function exportToJson(
  graph: Graph,
  options: JsonExportOptions = {}
): string {
  const { pretty = true } = options;

  const output = JSON.stringify(
    graph,
    null,
    pretty ? 2 : undefined
  );

  if (options.outputPath) {
    fs.writeFileSync(options.outputPath, output, 'utf-8');
  }

  return output;
}

/**
 * Export a minimal JSON suitable for LLM context
 */
export function exportMinimalJson(graph: Graph): string {
  const minimal = {
    components: graph.nodes.map((node) => ({
      name: node.name,
      type: node.type,
      path: node.relativePath,
      props: node.props.map((p) => p.name),
      hooks: node.hooks.map((h) => ({
        name: h.hookName,
        isCustom: h.isCustom,
        description: h.details?.description,
        ...(h.details?.dependencies ? { deps: h.details.dependencies } : {}),
      })),
      isDead: node.isDead,
      directive: node.directive,
    })),
    relationships: graph.edges.map((edge) => ({
      from: edge.source.split('_').pop(),
      to: edge.target.split('_').pop(),
      type: edge.type,
    })),
    warnings: {
      deadCode: graph.warnings.deadCode.length,
      propDrilling: graph.warnings.propDrilling.length,
      circularImports: graph.warnings.circularImports.length,
    },
    meta: graph.meta,
  };

  return JSON.stringify(minimal, null, 2);
}
