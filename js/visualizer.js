/**
 * visualizer.js - Graph Visualization using vis.js Network
 * Renders NFA, DFA, and minimized DFA as interactive directed graphs.
 * Styled to match classic textbook automata diagrams with:
 *   - Double-circle accept states (custom canvas drawing)
 *   - Static layout (no auto-zoom)
 *   - Manual zoom buttons
 */

const VisColors = {
  default: { bg: '#ffffff', border: '#333333', font: '#222222' },
  start: { bg: '#ffffff', border: '#333333', font: '#222222' },
  accept: { bg: '#ffffff', border: '#333333', font: '#222222' },
  startAccept: { bg: '#ffffff', border: '#333333', font: '#222222' },
  edge: '#444444',
  edgeLabel: '#222222',
  edgeHighlight: '#6366f1',
};

function getNodeColor(state, startState, acceptStates) {
  const isStart = state === startState;
  const isAccept = acceptStates.has(state);
  if (isStart && isAccept) return VisColors.startAccept;
  if (isStart) return VisColors.start;
  if (isAccept) return VisColors.accept;
  return VisColors.default;
}

function sid(state) {
  return String(state);
}

/**
 * Custom drawing function for double-circle accept states.
 * vis.js ctxRenderer lets us draw nodes manually on the canvas.
 */
function makeCtxRenderer(isAccept, label, color) {
  return function ({ ctx, id, x, y, state: { selected, hover }, style }) {
    const r = style.size || 30;
    const innerR = r - 5;

    /* Outer circle */
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fillStyle = selected ? '#e8e8ff' : (hover ? '#f5f5f5' : color.bg);
    ctx.fill();
    ctx.strokeStyle = selected ? '#6366f1' : color.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    /* Inner circle for accept states */
    if (isAccept) {
      ctx.beginPath();
      ctx.arc(x, y, innerR, 0, 2 * Math.PI);
      ctx.strokeStyle = selected ? '#6366f1' : color.border;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    /* Label text */
    ctx.fillStyle = color.font;
    ctx.font = '14px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y);

    return { drawExternalLabel: false };
  };
}

function buildVisNodes(automaton) {
  const nodes = [];
  for (const state of automaton.states) {
    const color = getNodeColor(state, automaton.startState, automaton.acceptStates);
    const isAccept = automaton.acceptStates.has(state);
    const label = sid(state);

    nodes.push({
      id: sid(state),
      /* We set label for internal vis.js edge routing, but hide it (custom draw handles text) */
      label: '',
      color: {
        background: color.bg,
        border: color.border,
        highlight: { background: '#e8e8ff', border: '#6366f1' },
        hover: { background: '#f5f5f5', border: '#555555' },
      },
      font: { color: 'transparent', size: 1 },
      borderWidth: 2,
      shape: 'custom',
      ctxRenderer: makeCtxRenderer(isAccept, label, color),
      size: 30,
      shadow: false,
    });
  }
  return nodes;
}

function buildVisEdges(automaton) {
  const edges = [];
  const edgeMap = new Map();

  for (const [from, transMap] of automaton.transitions) {
    for (const [symbol, targets] of transMap) {
      const targetList = targets instanceof Set ? [...targets] : [targets];
      for (const to of targetList) {
        const key = `${sid(from)}|||${sid(to)}`;
        if (!edgeMap.has(key)) edgeMap.set(key, []);
        edgeMap.get(key).push(symbol);
      }
    }
  }

  /* Check for bidirectional edges to adjust curvature */
  const pairSet = new Set();
  for (const key of edgeMap.keys()) {
    const sepIdx = key.indexOf('|||');
    const fromId = key.substring(0, sepIdx);
    const toId = key.substring(sepIdx + 3);
    if (fromId !== toId) pairSet.add(`${fromId}|||${toId}`);
  }

  for (const [key, labels] of edgeMap) {
    const sepIdx = key.indexOf('|||');
    const fromId = key.substring(0, sepIdx);
    const toId = key.substring(sepIdx + 3);
    const isSelf = fromId === toId;
    const hasBidirectional = !isSelf && pairSet.has(`${toId}|||${fromId}`);

    edges.push({
      from: fromId,
      to: toId,
      label: labels.join(', '),
      arrows: { to: { enabled: true, scaleFactor: 0.7, type: 'arrow' } },
      color: { color: VisColors.edge, highlight: VisColors.edgeHighlight, hover: '#666666' },
      font: {
        color: VisColors.edgeLabel,
        size: 14,
        face: 'JetBrains Mono, Consolas, monospace',
        strokeWidth: 4,
        strokeColor: '#ffffff',
        background: '#ffffff',
        align: 'top',
      },
      smooth: isSelf
        ? { type: 'curvedCW', roundness: 0.5 }
        : hasBidirectional
          ? { type: 'curvedCW', roundness: 0.2 }
          : { type: 'curvedCW', roundness: 0.1 },
      width: 1.5,
      selfReferenceSize: isSelf ? 22 : undefined,
      hoverWidth: 0.5,
    });
  }

  /* Invisible start-arrow source node */
  const startId = `__start__${sid(automaton.startState)}`;
  edges.push({
    from: startId,
    to: sid(automaton.startState),
    arrows: { to: { enabled: true, scaleFactor: 0.7, type: 'arrow' } },
    color: { color: '#333333' },
    width: 1.5,
    smooth: false,
  });

  return { edges, startNodeId: startId };
}

/**
 * Render the automaton graph into the given container.
 * Returns { network, containerId } for zoom control.
 */
function renderAutomaton(containerId, automaton) {
  const container = document.getElementById(containerId);
  if (!container) return null;
  container.innerHTML = '';

  /* Create a wrapper so we can position zoom buttons */
  const graphWrapper = document.createElement('div');
  graphWrapper.className = 'graph-wrapper';
  graphWrapper.style.cssText = 'width:100%; height:100%; position:relative;';

  /* Canvas target */
  const canvasDiv = document.createElement('div');
  canvasDiv.style.cssText = 'width:100%; height:100%;';
  graphWrapper.appendChild(canvasDiv);

  /* Zoom controls */
  const zoomControls = document.createElement('div');
  zoomControls.className = 'zoom-controls';
  zoomControls.innerHTML = `
    <button class="zoom-btn zoom-in" title="Zoom In">+</button>
    <button class="zoom-btn zoom-out" title="Zoom Out">−</button>
    <button class="zoom-btn zoom-fit" title="Fit to View">⊡</button>
  `;
  graphWrapper.appendChild(zoomControls);

  container.appendChild(graphWrapper);

  /* Build vis data */
  const visNodes = buildVisNodes(automaton);
  const { edges: visEdges, startNodeId } = buildVisEdges(automaton);

  /* Start-arrow invisible node */
  visNodes.push({
    id: startNodeId,
    label: '',
    shape: 'dot',
    size: 0,
    color: { background: 'transparent', border: 'transparent' },
    font: { color: 'transparent', size: 0 },
    fixed: false,
  });

  const data = {
    nodes: new vis.DataSet(visNodes),
    edges: new vis.DataSet(visEdges),
  };

  const options = {
    layout: {
      improvedLayout: true,
      hierarchical: false,
    },
    physics: {
      enabled: true,
      solver: 'forceAtlas2Based',
      forceAtlas2Based: {
        gravitationalConstant: -120,
        centralGravity: 0.01,
        springLength: 150,
        springConstant: 0.06,
        damping: 0.5,
      },
      stabilization: {
        enabled: true,
        iterations: 500,
        updateInterval: 25,
        fit: true,
      },
      maxVelocity: 25,
      minVelocity: 0.75,
    },
    interaction: {
      dragNodes: true,
      dragView: true,
      /* DISABLE scroll zoom completely — user uses buttons instead */
      zoomView: false,
      hover: true,
      tooltipDelay: 200,
    },
    edges: {
      smooth: { type: 'curvedCW', roundness: 0.1 },
    },
  };

  const network = new vis.Network(canvasDiv, data, options);

  /* After stabilization: position start node, fit, then FREEZE physics */
  network.once('stabilizationIterationsDone', () => {
    const startStateId = sid(automaton.startState);
    const positions = network.getPositions([startStateId]);
    if (positions[startStateId]) {
      network.moveNode(
        startNodeId,
        positions[startStateId].x - 70,
        positions[startStateId].y
      );
    }

    /* Fit view without animation */
    network.fit({ animation: false });

    /* FREEZE: disable physics to stop all movement */
    network.setOptions({ physics: { enabled: false } });
  });

  /* Fallback freeze */
  network.once('stabilized', () => {
    network.setOptions({ physics: { enabled: false } });
  });

  /* Wire up zoom buttons */
  const zoomInBtn = zoomControls.querySelector('.zoom-in');
  const zoomOutBtn = zoomControls.querySelector('.zoom-out');
  const zoomFitBtn = zoomControls.querySelector('.zoom-fit');

  zoomInBtn.addEventListener('click', () => {
    const scale = network.getScale();
    network.moveTo({ scale: scale * 1.3, animation: { duration: 200, easingFunction: 'easeInOutQuad' } });
  });

  zoomOutBtn.addEventListener('click', () => {
    const scale = network.getScale();
    network.moveTo({ scale: scale / 1.3, animation: { duration: 200, easingFunction: 'easeInOutQuad' } });
  });

  zoomFitBtn.addEventListener('click', () => {
    network.fit({ animation: { duration: 300, easingFunction: 'easeInOutQuad' } });
  });

  return network;
}

/**
 * Build a transition table HTML string.
 */
function buildTransitionTable(automaton, isNFA) {
  const alphabet = [...automaton.alphabet].sort();
  if (isNFA) alphabet.unshift('ε');

  let html = '<table class="transition-table"><thead><tr>';
  html += '<th>State</th>';
  for (const sym of alphabet) {
    html += `<th>${sym}</th>`;
  }
  html += '</tr></thead><tbody>';

  const sortedStates = [...automaton.states].sort((a, b) => {
    const na = parseFloat(a);
    const nb = parseFloat(b);
    if (!isNaN(na) && !isNaN(nb)) return na - nb;
    return String(a).localeCompare(String(b));
  });

  for (const state of sortedStates) {
    const isStart = state === automaton.startState;
    const isAccept = automaton.acceptStates.has(state);
    let prefix = '';
    if (isStart && isAccept) prefix = '→* ';
    else if (isStart) prefix = '→ ';
    else if (isAccept) prefix = '* ';

    const rowClass = isAccept ? 'accept-row' : (isStart ? 'start-row' : '');
    html += `<tr class="${rowClass}"><td>${prefix}${state}</td>`;

    for (const sym of alphabet) {
      const transMap = automaton.transitions.get(state);
      if (!transMap || !transMap.has(sym)) {
        html += '<td class="empty">∅</td>';
      } else {
        const targets = transMap.get(sym);
        const targetStr = targets instanceof Set
          ? `{${[...targets].sort((a, b) => {
            const na = parseFloat(a), nb = parseFloat(b);
            return (!isNaN(na) && !isNaN(nb)) ? na - nb : String(a).localeCompare(String(b));
          }).join(', ')}}`
          : targets;
        html += `<td>${targetStr}</td>`;
      }
    }
    html += '</tr>';
  }

  html += '</tbody></table>';
  return html;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { renderAutomaton, buildTransitionTable };
}
