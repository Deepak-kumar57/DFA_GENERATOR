/**
 * app.js - Main Application Controller
 * Orchestrates the regex → NFA → DFA → minimized DFA pipeline.
 */

// Global state
let currentNFA = null;
let currentDFA = null;
let currentMinDFA = null;
let networks = {};
let renderedTabs = {};   // track which tabs have been rendered already

document.addEventListener('DOMContentLoaded', () => {
  const regexInput = document.getElementById('regex-input');
  const convertBtn = document.getElementById('convert-btn');
  const clearBtn = document.getElementById('clear-btn');
  const testInput = document.getElementById('test-input');
  const testBtn = document.getElementById('test-btn');
  const testResult = document.getElementById('test-result');
  const errorDisplay = document.getElementById('error-display');
  const resultsSection = document.getElementById('results-section');
  const testSection = document.getElementById('test-section');
  const tabBtns = document.querySelectorAll('.tab-btn');
  const exampleBtns = document.querySelectorAll('.example-btn');

  /* ── Tab switching ─────────────────────────────────────────────── */
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.dataset.tab;
      tabBtns.forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${targetTab}`).classList.add('active');

      // Always re-render the graph when switching tabs so it sizes correctly
      // vis.js has issues fitting to containers that were previously hidden
      if (currentNFA) {
        renderTabGraph(targetTab);
        renderedTabs[targetTab] = true;
      }
    });
  });

  /* ── Example buttons ───────────────────────────────────────────── */
  exampleBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      regexInput.value = btn.dataset.regex;
      regexInput.focus();
      regexInput.classList.add('pulse');
      setTimeout(() => regexInput.classList.remove('pulse'), 600);
    });
  });

  /* ── Convert button ────────────────────────────────────────────── */
  convertBtn.addEventListener('click', () => convert());
  regexInput.addEventListener('keydown', e => { if (e.key === 'Enter') convert(); });

  /* ── Clear button ──────────────────────────────────────────────── */
  clearBtn.addEventListener('click', () => {
    regexInput.value = '';
    hideError();
    resultsSection.classList.add('hidden');
    testSection.classList.add('hidden');
    currentNFA = currentDFA = currentMinDFA = null;
    networks = {};
    renderedTabs = {};
    testResult.innerHTML = '';
  });

  /* ── Test string ───────────────────────────────────────────────── */
  testBtn.addEventListener('click', () => testString());
  testInput.addEventListener('keydown', e => { if (e.key === 'Enter') testString(); });

  /* ═══════════════════════════════════════════════════════════════ */

  function showError(msg) {
    errorDisplay.textContent = msg;
    errorDisplay.classList.remove('hidden');
    errorDisplay.classList.add('shake');
    setTimeout(() => errorDisplay.classList.remove('shake'), 500);
  }

  function hideError() {
    errorDisplay.classList.add('hidden');
  }

  /* ── Main conversion pipeline ──────────────────────────────────── */
  function convert() {
    const regex = regexInput.value.trim();
    if (!regex) { showError('Please enter a regular expression.'); return; }

    hideError();

    try {
      currentNFA = regexToNFA(regex);
      currentDFA = nfaToDFA(currentNFA);
      currentMinDFA = minimizeDFA(currentDFA);

      // Populate tables & stats for all three tabs (safe – no DOM rendering needed)
      document.getElementById('nfa-table').innerHTML = buildTransitionTable(currentNFA, true);
      document.getElementById('nfa-stats').innerHTML = buildStats(currentNFA);
      document.getElementById('dfa-table').innerHTML = buildTransitionTable(currentDFA, false);
      document.getElementById('dfa-stats').innerHTML = buildStats(currentDFA);
      document.getElementById('dfa-mapping').innerHTML = buildStateMapping(currentDFA.stateMapping);
      document.getElementById('min-dfa-table').innerHTML = buildTransitionTable(currentMinDFA, false);
      document.getElementById('min-dfa-stats').innerHTML = buildStats(currentMinDFA);
      document.getElementById('min-dfa-mapping').innerHTML = buildPartitionMapping(currentMinDFA.partitionMapping);

      // Show sections
      resultsSection.classList.remove('hidden');
      testSection.classList.remove('hidden');

      // Reset rendered tracking
      networks = {};
      renderedTabs = {};

      // Activate NFA tab first (it's visible so graph can render properly)
      tabBtns.forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      tabBtns[0].classList.add('active');
      document.getElementById('tab-nfa').classList.add('active');

      // Render NFA graph now (container is visible)
      networks['nfa'] = renderAutomaton('nfa-graph', currentNFA);
      renderedTabs['nfa'] = true;

      resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

    } catch (e) {
      showError(`Error: ${e.message}`);
      console.error(e);
    }
  }

  /* Render the graph for a given tab key on demand */
  function renderTabGraph(tab) {
    if (tab === 'nfa' && currentNFA) {
      networks['nfa'] = renderAutomaton('nfa-graph', currentNFA);
    } else if (tab === 'dfa' && currentDFA) {
      networks['dfa'] = renderAutomaton('dfa-graph', currentDFA);
    } else if (tab === 'min-dfa' && currentMinDFA) {
      networks['min-dfa'] = renderAutomaton('min-dfa-graph', currentMinDFA);
    }
  }

  /* ── String test ───────────────────────────────────────────────── */
  function testString() {
    if (!currentMinDFA && !currentDFA) {
      showError('Please convert a regex first.');
      return;
    }
    const input = testInput.value;
    const dfa = currentMinDFA || currentDFA;
    const result = simulateString(dfa, input);

    let html = '<div class="trace-container">';
    html += `<div class="trace-result ${result.accepted ? 'accepted' : 'rejected'}">`;
    html += `<span class="result-icon">${result.accepted ? '✓' : '✗'}</span>`;
    html += `<span class="result-text">String "<strong>${input || 'ε'}</strong>" is <strong>${result.accepted ? 'ACCEPTED' : 'REJECTED'}</strong></span>`;
    html += '</div>';

    if (result.reason) html += `<div class="trace-reason">${result.reason}</div>`;

    html += '<div class="trace-steps"><h4>Execution Trace</h4>';
    for (const step of result.trace) {
      if (step.action === 'start') {
        html += `<div class="trace-step start"><span class="step-num">→</span> Start at state <span class="state-badge">${step.state}</span></div>`;
      } else if (step.action === 'transition') {
        html += `<div class="trace-step"><span class="step-num">${step.step}</span> Read '<span class="symbol">${step.symbol}</span>': <span class="state-badge">${step.from}</span> → <span class="state-badge">${step.to}</span></div>`;
      } else if (step.action === 'accepted') {
        html += `<div class="trace-step accepted"><span class="step-num">✓</span> Halt at accept state <span class="state-badge accept">${step.state}</span></div>`;
      } else if (step.action === 'rejected') {
        html += `<div class="trace-step rejected"><span class="step-num">✗</span> Halt at non-accept state <span class="state-badge reject">${step.state}</span></div>`;
      } else if (step.action === 'dead' || step.action === 'invalid_symbol') {
        html += `<div class="trace-step rejected"><span class="step-num">✗</span> Dead end at <span class="state-badge reject">${step.state}</span></div>`;
      }
    }
    html += '</div></div>';
    testResult.innerHTML = html;
  }

  /* ── Helpers ───────────────────────────────────────────────────── */
  function buildStats(automaton) {
    return `<div class="stats-grid">
      <div class="stat"><span class="stat-label">States</span><span class="stat-value">${automaton.states.size}</span></div>
      <div class="stat"><span class="stat-label">Alphabet</span><span class="stat-value">{${[...automaton.alphabet].sort().join(', ')}}</span></div>
      <div class="stat"><span class="stat-label">Start</span><span class="stat-value">${automaton.startState}</span></div>
      <div class="stat"><span class="stat-label">Accept</span><span class="stat-value">{${[...automaton.acceptStates].sort().join(', ')}}</span></div>
    </div>`;
  }

  function buildStateMapping(stateMapping) {
    if (!stateMapping || stateMapping.size === 0) return '';
    let html = '<div class="state-mapping"><h4>DFA State ↔ NFA States</h4><div class="mapping-grid">';
    for (const [dfaState, nfaStates] of stateMapping) {
      const nfaStr = [...nfaStates].sort((a, b) => a - b).join(', ');
      html += `<div class="mapping-item"><span class="mapping-dfa">${dfaState}</span> = {${nfaStr}}</div>`;
    }
    html += '</div></div>';
    return html;
  }

  function buildPartitionMapping(partitionMapping) {
    if (!partitionMapping || partitionMapping.size === 0) return '';
    let html = '<div class="state-mapping"><h4>Minimized State ↔ Original DFA States</h4><div class="mapping-grid">';
    for (const [minState, origStates] of partitionMapping) {
      const origStr = [...origStates].sort().join(', ');
      html += `<div class="mapping-item"><span class="mapping-dfa">${minState}</span> = {${origStr}}</div>`;
    }
    html += '</div></div>';
    return html;
  }
});
