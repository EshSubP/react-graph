# react-graph

A CLI tool that parses React codebases and outputs an interactive D3.js dependency graph.

## Installation

```bash
npm install
npm run build
```

## Usage

```bash
# Opens interactive graph in browser
npx react-graph ./src

# Export to JSON
npx react-graph ./src --export json

# Export to Markdown
npx react-graph ./src --export md

# Export to HTML file
npx react-graph ./src --export html --output graph.html

# Focus on a specific component (shows 2 levels of connections)
npx react-graph ./src --focus Dashboard

# Disable hook analysis
npx react-graph ./src --no-hooks

# Verbose output
npx react-graph ./src -v
```

## Features

- **Component Detection**: Identifies functional components, arrow functions, and class components
- **Import Analysis**: Resolves relative imports, index files, and tsconfig path aliases
- **Hook Tracking**: Detects useState, useEffect, useMemo, useCallback, useContext usage
- **Dead Code Detection**: Finds components that are exported but never imported
- **Prop Drilling Detection**: Identifies props passed through multiple intermediaries
- **Interactive Graph**: D3.js force-directed visualization with:
  - Filter by component type (Page, Layout, Component, Hook, Context, Util)
  - Search components
  - Click to view details
  - Double-click to open in VS Code
  - Zoom and pan
  - Highlight connected nodes on hover

## Node Types

| Type | Color | Detection Pattern |
|------|-------|-------------------|
| Page | Blue | Files in `pages/`, `app/`, `routes/` |
| Layout | Purple | Files in `layouts/` or names ending in `Layout` |
| Component | Green | Default React components |
| Hook | Orange | Functions starting with `use` |
| Context | Yellow | Files with `createContext` or in `contexts/` |
| Util | Gray | Files in `utils/`, `helpers/`, `lib/` |

## Export Formats

### JSON
Full graph data with nodes, edges, and warnings.

### Markdown
Human-readable summary grouped by type with dependency tree.

### HTML
Self-contained interactive visualization (D3.js loaded from CDN).

## Development

```bash
# Watch mode
npm run dev

# Test on sample app
npm start test/fixtures/sample-app/src
```
