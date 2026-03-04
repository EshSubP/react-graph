import * as swc from '@swc/core';
import * as fs from 'fs';
import * as path from 'path';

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

function getParserOptions(filePath: string): swc.ParserConfig {
  const ext = path.extname(filePath).toLowerCase();

  if (ext === '.tsx') {
    return {
      syntax: 'typescript',
      tsx: true,
    };
  } else if (ext === '.ts') {
    return {
      syntax: 'typescript',
      tsx: false,
    };
  } else if (ext === '.jsx') {
    return {
      syntax: 'ecmascript',
      jsx: true,
    };
  } else {
    // .js - assume it might have JSX
    return {
      syntax: 'ecmascript',
      jsx: true,
    };
  }
}

export async function parseFile(filePath: string): Promise<ParseResult> {
  const source = fs.readFileSync(filePath, 'utf-8');
  const parserConfig = getParserOptions(filePath);

  try {
    const ast = await swc.parse(source, {
      ...parserConfig,
      comments: false,
      target: 'es2022',
    });

    return {
      ast,
      filePath,
      source,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to parse ${filePath}: ${message}`);
  }
}

export async function parseSource(
  source: string,
  options: ParserOptions = {}
): Promise<swc.Module> {
  const { syntax = 'typescript', tsx = true, jsx = true } = options;

  const parserConfig: swc.ParserConfig =
    syntax === 'typescript'
      ? { syntax: 'typescript', tsx }
      : { syntax: 'ecmascript', jsx };

  return swc.parse(source, {
    ...parserConfig,
    comments: false,
    target: 'es2022',
  });
}

// Helper to get line number from span
export function getLineNumber(span: swc.Span, source: string): number {
  const textBefore = source.slice(0, span.start);
  return textBefore.split('\n').length;
}
