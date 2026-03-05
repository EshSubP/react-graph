// Scanner types
export interface ImportInfo {
  source: string;
  specifiers: ImportSpecifier[];
  isDefault: boolean;
  isDynamic: boolean;
  resolvedPath?: string;
  isExternal: boolean;
}

export interface ImportSpecifier {
  name: string;
  alias?: string;
  isDefault: boolean;
  isNamespace: boolean;
}

export interface ComponentInfo {
  name: string;
  type: 'functional' | 'class' | 'arrow';
  filePath: string;
  line: number;
  props: PropInfo[];
  childComponents: string[];
  hooks: HookUsage[];
  isExported: boolean;
  isDefault: boolean;
}

export interface PropInfo {
  name: string;
  type?: string;
  isRequired: boolean;
  defaultValue?: string;
}

export interface HookUsage {
  hookName: string;
  isCustom: boolean;
  sourceFile?: string;
  details: HookDetails;
}

export interface HookDetails {
  // useState
  stateName?: string;
  setterName?: string;
  initialValue?: string;
  // useEffect
  dependencies?: string[];
  hasCleanup?: boolean;
  effectCalls?: string[];
  // useContext
  contextName?: string;
  // useMemo/useCallback
  memoizedValue?: string;
  // useRef
  refName?: string;
  refInitialValue?: string;
  // useReducer
  reducerName?: string;
  reducerStateName?: string;
  dispatchName?: string;
  reducerInitialState?: string;
  // useTransition
  isPendingName?: string;
  startTransitionName?: string;
  // useId
  generatedIdName?: string;
  // Custom hooks
  customArgs?: string[];
  returnVariable?: string;
  // Human-readable summary
  description?: string;
}

export interface ScannedFile {
  filePath: string;
  relativePath: string;
  imports: ImportInfo[];
  components: ComponentInfo[];
  exports: ExportInfo[];
  directive?: 'use client' | 'use server';
}

export interface ExportInfo {
  name: string;
  isDefault: boolean;
  isReExport: boolean;
  source?: string;
}

// Graph types
export type NodeType = 'page' | 'layout' | 'component' | 'hook' | 'context' | 'util' | 'external';

export interface GraphNode {
  id: string;
  name: string;
  type: NodeType;
  filePath: string;
  relativePath: string;
  line?: number;
  componentType?: 'functional' | 'class' | 'arrow';
  props: PropInfo[];
  hooks: HookUsage[];
  isDead: boolean;
  directory: string;
  directive?: 'use client' | 'use server';
}

export type EdgeType = 'imports' | 'renders' | 'uses_hook' | 'uses_context' | 'provides_context';

export interface GraphEdge {
  source: string;
  target: string;
  type: EdgeType;
  label?: string;
}

export interface PropDrillingWarning {
  propName: string;
  chain: string[];
  depth: number;
}

export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  warnings: {
    deadCode: string[];
    propDrilling: PropDrillingWarning[];
    circularImports: string[][];
  };
  meta: {
    rootDir: string;
    totalFiles: number;
    totalComponents: number;
    generatedAt: string;
  };
}

// CLI options
export interface CLIOptions {
  export?: 'json' | 'md' | 'html';
  noHooks?: boolean;
  focus?: string;
  output?: string;
  open?: boolean;
}
