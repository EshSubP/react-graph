import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import type { Graph } from '../types.js';

export interface HtmlExportOptions {
  outputPath?: string;
}

export function exportToHtml(
  graph: Graph,
  options: HtmlExportOptions = {}
): string {
  const template = getTemplate();
  const graphJson = JSON.stringify(graph);

  // Inject graph data into template
  const html = template.replace(
    '/*__GRAPH_DATA__*/',
    `window.__GRAPH_DATA__ = ${graphJson};`
  );

  if (options.outputPath) {
    fs.writeFileSync(options.outputPath, html, 'utf-8');
  }

  return html;
}

function getTemplate(): string {
  // Try to load from file first
  try {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const templatePath = path.join(__dirname, '..', 'template', 'viewer.html');

    if (fs.existsSync(templatePath)) {
      return fs.readFileSync(templatePath, 'utf-8');
    }
  } catch {
    // Fall through to inline template
  }

  // Inline template as fallback
  return getInlineTemplate();
}

function getInlineTemplate(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>React Codebase Graph</title>
  <script src="https://d3js.org/d3.v7.min.js"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #1a1a2e; color: #eee; overflow: hidden; }

    #app { display: flex; height: 100vh; }

    #sidebar { width: 300px; background: #16213e; padding: 16px; overflow-y: auto; border-right: 1px solid #0f3460; }
    #sidebar h1 { font-size: 18px; margin-bottom: 16px; color: #e94560; }

    .search-box { width: 100%; padding: 8px 12px; border: 1px solid #0f3460; border-radius: 6px; background: #1a1a2e; color: #eee; margin-bottom: 12px; }
    .search-box:focus { outline: none; border-color: #e94560; }

    .filters { margin-bottom: 16px; }
    .filter-btn { padding: 4px 10px; margin: 2px; border: 1px solid #0f3460; border-radius: 4px; background: transparent; color: #eee; cursor: pointer; font-size: 12px; }
    .filter-btn.active { background: #e94560; border-color: #e94560; }
    .filter-btn:hover { border-color: #e94560; }

    .toggle-group { margin-bottom: 16px; }
    .toggle { display: flex; align-items: center; margin: 4px 0; cursor: pointer; font-size: 13px; }
    .toggle input { margin-right: 8px; }

    #stats { font-size: 12px; color: #888; margin-bottom: 16px; }

    #detail-panel { background: #0f3460; border-radius: 8px; padding: 16px; display: none; }
    #detail-panel.visible { display: block; }
    #detail-panel h2 { font-size: 16px; margin-bottom: 8px; color: #e94560; }
    #detail-panel .type-badge { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 11px; margin-bottom: 8px; }
    #detail-panel .info-row { font-size: 12px; margin: 4px 0; color: #aaa; }
    #detail-panel .info-row strong { color: #eee; }
    #detail-panel .prop-list, #detail-panel .hook-list { font-size: 11px; color: #888; margin-top: 4px; }
    #detail-panel .open-btn { margin-top: 12px; padding: 6px 12px; background: #e94560; border: none; border-radius: 4px; color: #fff; cursor: pointer; font-size: 12px; }
    #detail-panel .open-btn:hover { background: #ff6b6b; }

    #graph-container { flex: 1; position: relative; }
    #graph { width: 100%; height: 100%; }

    .node { cursor: pointer; }
    .node text { font-size: 10px; fill: #eee; pointer-events: none; }
    .node.dead { opacity: 0.4; }
    .node.dead path, .node.dead circle, .node.dead rect { stroke-dasharray: 4,2; }

    .link { stroke-opacity: 0.4; fill: none; }
    .link.renders { stroke: #4ecdc4; }
    .link.imports { stroke: #95a5a6; stroke-dasharray: 4,2; }
    .link.uses_hook { stroke: #f39c12; }
    .link.uses_context { stroke: #9b59b6; }

    .link.highlighted { stroke-opacity: 1; stroke-width: 2; }
    .node.highlighted { filter: brightness(1.3); }
    .node.faded { opacity: 0.2; }
    .link.faded { stroke-opacity: 0.1; }

    #warnings { position: absolute; top: 16px; right: 16px; max-width: 300px; }
    .warning { background: #e9456033; border: 1px solid #e94560; border-radius: 6px; padding: 8px 12px; margin-bottom: 8px; font-size: 12px; }
    .warning-title { font-weight: 600; margin-bottom: 4px; }

    #zoom-controls { position: absolute; bottom: 16px; right: 16px; display: flex; flex-direction: column; gap: 4px; }
    #zoom-controls button { width: 32px; height: 32px; border: 1px solid #0f3460; border-radius: 4px; background: #16213e; color: #eee; cursor: pointer; font-size: 16px; }
    #zoom-controls button:hover { background: #0f3460; }

    .legend { position: absolute; bottom: 16px; left: 16px; background: #16213e99; padding: 12px; border-radius: 8px; font-size: 11px; }
    .legend-item { display: flex; align-items: center; margin: 4px 0; }
    .legend-color { width: 16px; height: 16px; margin-right: 8px; border-radius: 2px; }

    /* Cluster backgrounds */
    .cluster-bg { fill: #ffffff08; stroke: #ffffff15; stroke-width: 1; rx: 8; }
    .cluster-label { font-size: 11px; fill: #666; }
  </style>
</head>
<body>
  <div id="app">
    <div id="sidebar">
      <h1>🔍 React Graph</h1>

      <input type="text" class="search-box" placeholder="Search components..." id="search">

      <div class="filters">
        <button class="filter-btn active" data-type="all">All</button>
        <button class="filter-btn" data-type="page">Pages</button>
        <button class="filter-btn" data-type="layout">Layouts</button>
        <button class="filter-btn" data-type="component">Components</button>
        <button class="filter-btn" data-type="hook">Hooks</button>
        <button class="filter-btn" data-type="context">Contexts</button>
        <button class="filter-btn" data-type="util">Utils</button>
      </div>

      <div class="toggle-group">
        <label class="toggle">
          <input type="checkbox" id="show-hooks" checked> Show hooks
        </label>
        <label class="toggle">
          <input type="checkbox" id="show-dead" checked> Show dead code
        </label>
        <label class="toggle">
          <input type="checkbox" id="show-imports" checked> Show imports
        </label>
      </div>

      <div id="stats"></div>

      <div id="detail-panel">
        <h2 id="detail-name"></h2>
        <span class="type-badge" id="detail-type"></span>
        <div class="info-row"><strong>Path:</strong> <span id="detail-path"></span></div>
        <div class="info-row"><strong>Line:</strong> <span id="detail-line"></span></div>
        <div class="info-row"><strong>Props:</strong> <div class="prop-list" id="detail-props"></div></div>
        <div class="info-row"><strong>Hooks:</strong> <div class="hook-list" id="detail-hooks"></div></div>
        <button class="open-btn" id="open-vscode">Open in VS Code</button>
      </div>
    </div>

    <div id="graph-container">
      <svg id="graph"></svg>

      <div id="warnings"></div>

      <div id="zoom-controls">
        <button id="zoom-in">+</button>
        <button id="zoom-out">−</button>
        <button id="zoom-reset">⟲</button>
      </div>

      <div class="legend">
        <div class="legend-item"><div class="legend-color" style="background:#3498db"></div> Page</div>
        <div class="legend-item"><div class="legend-color" style="background:#9b59b6"></div> Layout</div>
        <div class="legend-item"><div class="legend-color" style="background:#2ecc71"></div> Component</div>
        <div class="legend-item"><div class="legend-color" style="background:#f39c12"></div> Hook</div>
        <div class="legend-item"><div class="legend-color" style="background:#f1c40f"></div> Context</div>
        <div class="legend-item"><div class="legend-color" style="background:#95a5a6"></div> Util</div>
      </div>
    </div>
  </div>

  <script>
    /*__GRAPH_DATA__*/

    const graph = window.__GRAPH_DATA__;
    if (!graph) {
      document.body.innerHTML = '<div style="padding:40px;color:#e94560;">No graph data found</div>';
      throw new Error('No graph data');
    }

    // Color scheme
    const colors = {
      page: '#3498db',
      layout: '#9b59b6',
      component: '#2ecc71',
      hook: '#f39c12',
      context: '#f1c40f',
      util: '#95a5a6',
      external: '#7f8c8d'
    };

    // Shape generators
    const shapes = {
      page: d3.symbol().type(d3.symbolCircle).size(400),
      layout: d3.symbol().type(d3.symbolSquare).size(300),
      component: d3.symbol().type(d3.symbolCircle).size(200),
      hook: d3.symbol().type(d3.symbolDiamond).size(200),
      context: d3.symbol().type(d3.symbolStar).size(250),
      util: d3.symbol().type(d3.symbolSquare).size(100),
      external: d3.symbol().type(d3.symbolTriangle).size(100)
    };

    // Setup SVG
    const svg = d3.select('#graph');
    const container = document.getElementById('graph-container');
    const width = container.clientWidth;
    const height = container.clientHeight;

    svg.attr('width', width).attr('height', height);

    const g = svg.append('g');

    // Zoom behavior
    const zoom = d3.zoom()
      .scaleExtent([0.1, 4])
      .on('zoom', (event) => g.attr('transform', event.transform));

    svg.call(zoom);

    // Zoom controls
    document.getElementById('zoom-in').onclick = () => svg.transition().call(zoom.scaleBy, 1.3);
    document.getElementById('zoom-out').onclick = () => svg.transition().call(zoom.scaleBy, 0.7);
    document.getElementById('zoom-reset').onclick = () => svg.transition().call(zoom.transform, d3.zoomIdentity);

    // Process data
    let nodes = graph.nodes.map(n => ({...n}));
    let links = graph.edges.map(e => ({
      source: e.source,
      target: e.target,
      type: e.type,
      label: e.label
    }));

    // Create node lookup
    const nodeById = new Map(nodes.map(n => [n.id, n]));

    // Filter state
    let activeFilter = 'all';
    let showHooks = true;
    let showDead = true;
    let showImports = true;
    let searchTerm = '';

    function getVisibleNodes() {
      return nodes.filter(n => {
        if (!showHooks && n.type === 'hook') return false;
        if (!showDead && n.isDead) return false;
        if (activeFilter !== 'all' && n.type !== activeFilter) return false;
        if (searchTerm && !n.name.toLowerCase().includes(searchTerm.toLowerCase())) return false;
        return true;
      });
    }

    function getVisibleLinks() {
      const visibleIds = new Set(getVisibleNodes().map(n => n.id));
      return links.filter(l => {
        if (!showImports && l.type === 'imports') return false;
        if (!showHooks && l.type === 'uses_hook') return false;
        return visibleIds.has(l.source.id || l.source) && visibleIds.has(l.target.id || l.target);
      });
    }

    // Force simulation
    const simulation = d3.forceSimulation(nodes)
      .force('link', d3.forceLink(links).id(d => d.id).distance(100))
      .force('charge', d3.forceManyBody().strength(-300))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide().radius(30));

    // Draw links
    const linkG = g.append('g').attr('class', 'links');
    let link = linkG.selectAll('path');

    // Draw nodes
    const nodeG = g.append('g').attr('class', 'nodes');
    let node = nodeG.selectAll('g');

    function update() {
      const visibleNodes = getVisibleNodes();
      const visibleLinks = getVisibleLinks();
      const visibleIds = new Set(visibleNodes.map(n => n.id));

      // Update links
      link = linkG.selectAll('path')
        .data(visibleLinks, d => d.source.id + '-' + d.target.id + '-' + d.type);

      link.exit().remove();

      link = link.enter()
        .append('path')
        .attr('class', d => 'link ' + d.type)
        .attr('marker-end', 'url(#arrow)')
        .merge(link);

      // Update nodes
      node = nodeG.selectAll('g')
        .data(visibleNodes, d => d.id);

      node.exit().remove();

      const nodeEnter = node.enter()
        .append('g')
        .attr('class', d => 'node' + (d.isDead ? ' dead' : ''))
        .call(d3.drag()
          .on('start', dragstarted)
          .on('drag', dragged)
          .on('end', dragended))
        .on('click', showDetail)
        .on('dblclick', openInVSCode)
        .on('mouseenter', highlight)
        .on('mouseleave', unhighlight);

      nodeEnter.append('path')
        .attr('d', d => shapes[d.type]())
        .attr('fill', d => colors[d.type]);

      nodeEnter.append('text')
        .attr('dy', 20)
        .attr('text-anchor', 'middle')
        .text(d => d.name.length > 15 ? d.name.slice(0, 12) + '...' : d.name);

      node = nodeEnter.merge(node);

      // Update simulation
      simulation.nodes(visibleNodes);
      simulation.force('link').links(visibleLinks);
      simulation.alpha(0.5).restart();

      // Update stats
      document.getElementById('stats').textContent =
        \`\${visibleNodes.length} components, \${visibleLinks.length} connections\`;
    }

    function ticked() {
      link.attr('d', d => {
        const dx = d.target.x - d.source.x;
        const dy = d.target.y - d.source.y;
        return \`M\${d.source.x},\${d.source.y}L\${d.target.x},\${d.target.y}\`;
      });

      node.attr('transform', d => \`translate(\${d.x},\${d.y})\`);
    }

    simulation.on('tick', ticked);

    // Drag handlers
    function dragstarted(event, d) {
      if (!event.active) simulation.alphaTarget(0.3).restart();
      d.fx = d.x;
      d.fy = d.y;
    }

    function dragged(event, d) {
      d.fx = event.x;
      d.fy = event.y;
    }

    function dragended(event, d) {
      if (!event.active) simulation.alphaTarget(0);
      d.fx = null;
      d.fy = null;
    }

    // Highlight connected nodes
    function highlight(event, d) {
      const connected = new Set([d.id]);
      links.forEach(l => {
        const sourceId = l.source.id || l.source;
        const targetId = l.target.id || l.target;
        if (sourceId === d.id) connected.add(targetId);
        if (targetId === d.id) connected.add(sourceId);
      });

      node.classed('highlighted', n => connected.has(n.id));
      node.classed('faded', n => !connected.has(n.id));
      link.classed('highlighted', l => (l.source.id || l.source) === d.id || (l.target.id || l.target) === d.id);
      link.classed('faded', l => (l.source.id || l.source) !== d.id && (l.target.id || l.target) !== d.id);
    }

    function unhighlight() {
      node.classed('highlighted', false).classed('faded', false);
      link.classed('highlighted', false).classed('faded', false);
    }

    // Detail panel
    function showDetail(event, d) {
      const panel = document.getElementById('detail-panel');
      panel.classList.add('visible');

      document.getElementById('detail-name').textContent = d.name;
      document.getElementById('detail-type').textContent = d.type;
      document.getElementById('detail-type').style.background = colors[d.type];
      document.getElementById('detail-path').textContent = d.relativePath;
      document.getElementById('detail-line').textContent = d.line || 'N/A';
      document.getElementById('detail-props').textContent = d.props.map(p => p.name).join(', ') || 'None';
      document.getElementById('detail-hooks').textContent = d.hooks.map(h => h.hookName).join(', ') || 'None';

      window.__selectedNode = d;
    }

    function openInVSCode(event, d) {
      const node = d || window.__selectedNode;
      if (node) {
        const line = node.line || 1;
        window.open(\`vscode://file\${node.filePath}:\${line}\`, '_blank');
      }
    }

    document.getElementById('open-vscode').onclick = () => openInVSCode();

    // Filter buttons
    document.querySelectorAll('.filter-btn').forEach(btn => {
      btn.onclick = () => {
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        activeFilter = btn.dataset.type;
        update();
      };
    });

    // Toggles
    document.getElementById('show-hooks').onchange = (e) => { showHooks = e.target.checked; update(); };
    document.getElementById('show-dead').onchange = (e) => { showDead = e.target.checked; update(); };
    document.getElementById('show-imports').onchange = (e) => { showImports = e.target.checked; update(); };

    // Search
    document.getElementById('search').oninput = (e) => {
      searchTerm = e.target.value;
      update();
    };

    // Warnings
    function showWarnings() {
      const container = document.getElementById('warnings');
      const warnings = [];

      if (graph.warnings.deadCode.length > 0) {
        warnings.push({
          title: \`⚠️ \${graph.warnings.deadCode.length} Dead Components\`,
          detail: 'Components that are never used'
        });
      }

      if (graph.warnings.propDrilling.length > 0) {
        warnings.push({
          title: \`🔗 \${graph.warnings.propDrilling.length} Prop Drilling\`,
          detail: 'Props passed through multiple components'
        });
      }

      if (graph.warnings.circularImports.length > 0) {
        warnings.push({
          title: \`🔄 \${graph.warnings.circularImports.length} Circular Imports\`,
          detail: 'Circular dependency chains detected'
        });
      }

      container.innerHTML = warnings.map(w => \`
        <div class="warning">
          <div class="warning-title">\${w.title}</div>
          <div>\${w.detail}</div>
        </div>
      \`).join('');
    }

    // Arrow marker
    svg.append('defs').append('marker')
      .attr('id', 'arrow')
      .attr('viewBox', '0 -5 10 10')
      .attr('refX', 20)
      .attr('refY', 0)
      .attr('markerWidth', 6)
      .attr('markerHeight', 6)
      .attr('orient', 'auto')
      .append('path')
      .attr('fill', '#666')
      .attr('d', 'M0,-5L10,0L0,5');

    // Initialize
    update();
    showWarnings();
  </script>
</body>
</html>`;
}
