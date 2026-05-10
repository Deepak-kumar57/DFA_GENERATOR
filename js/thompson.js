/**
 * thompson.js - Thompson's Construction Algorithm
 * Converts a regex AST into an NFA.
 * Each NFA fragment has a start state and an accept state.
 */

let stateCounter = 0;

function resetStateCounter() {
  stateCounter = 0;
}

function newState() {
  return stateCounter++;
}

/**
 * NFA representation:
 * {
 *   states: Set of state IDs,
 *   alphabet: Set of input symbols (no ε),
 *   transitions: Map<stateId, Map<symbol, Set<stateId>>>,  (symbol='ε' for epsilon)
 *   startState: stateId,
 *   acceptStates: Set of stateIds
 * }
 */

/**
 * NFA Fragment (used during construction):
 * { start, accept, states, transitions, alphabet }
 */

function createFragment() {
  return {
    states: new Set(),
    transitions: new Map(),
    alphabet: new Set(),
    start: null,
    accept: null,
  };
}

function addTransition(fragment, from, symbol, to) {
  if (!fragment.transitions.has(from)) {
    fragment.transitions.set(from, new Map());
  }
  const fromMap = fragment.transitions.get(from);
  if (!fromMap.has(symbol)) {
    fromMap.set(symbol, new Set());
  }
  fromMap.get(symbol).add(to);
}

function mergeFragments(f1, f2) {
  const merged = createFragment();
  // Merge states
  for (const s of f1.states) merged.states.add(s);
  for (const s of f2.states) merged.states.add(s);
  // Merge transitions
  for (const [from, map] of f1.transitions) {
    for (const [sym, tos] of map) {
      for (const to of tos) {
        addTransition(merged, from, sym, to);
      }
    }
  }
  for (const [from, map] of f2.transitions) {
    for (const [sym, tos] of map) {
      for (const to of tos) {
        addTransition(merged, from, sym, to);
      }
    }
  }
  // Merge alphabets
  for (const a of f1.alphabet) merged.alphabet.add(a);
  for (const a of f2.alphabet) merged.alphabet.add(a);
  return merged;
}

/**
 * Build NFA fragment from AST node (recursive).
 */
function buildNFA(node) {
  switch (node.type) {
    case 'CHAR': {
      const frag = createFragment();
      const s0 = newState();
      const s1 = newState();
      frag.states.add(s0);
      frag.states.add(s1);
      frag.start = s0;
      frag.accept = s1;
      addTransition(frag, s0, node.value, s1);
      frag.alphabet.add(node.value);
      return frag;
    }

    case 'EPSILON': {
      const frag = createFragment();
      const s0 = newState();
      const s1 = newState();
      frag.states.add(s0);
      frag.states.add(s1);
      frag.start = s0;
      frag.accept = s1;
      addTransition(frag, s0, 'ε', s1);
      return frag;
    }

    case 'CONCAT': {
      const left = buildNFA(node.left);
      const right = buildNFA(node.right);
      const merged = mergeFragments(left, right);
      // Connect left.accept -> right.start via ε
      addTransition(merged, left.accept, 'ε', right.start);
      merged.start = left.start;
      merged.accept = right.accept;
      return merged;
    }

    case 'UNION': {
      const left = buildNFA(node.left);
      const right = buildNFA(node.right);
      const merged = mergeFragments(left, right);
      const s0 = newState();
      const s1 = newState();
      merged.states.add(s0);
      merged.states.add(s1);
      // s0 -> left.start, s0 -> right.start
      addTransition(merged, s0, 'ε', left.start);
      addTransition(merged, s0, 'ε', right.start);
      // left.accept -> s1, right.accept -> s1
      addTransition(merged, left.accept, 'ε', s1);
      addTransition(merged, right.accept, 'ε', s1);
      merged.start = s0;
      merged.accept = s1;
      return merged;
    }

    case 'STAR': {
      const inner = buildNFA(node.operand);
      const frag = createFragment();
      // Copy inner
      for (const s of inner.states) frag.states.add(s);
      for (const [from, map] of inner.transitions) {
        for (const [sym, tos] of map) {
          for (const to of tos) addTransition(frag, from, sym, to);
        }
      }
      for (const a of inner.alphabet) frag.alphabet.add(a);

      const s0 = newState();
      const s1 = newState();
      frag.states.add(s0);
      frag.states.add(s1);

      addTransition(frag, s0, 'ε', inner.start);
      addTransition(frag, s0, 'ε', s1);             // skip (zero occurrences)
      addTransition(frag, inner.accept, 'ε', inner.start); // loop
      addTransition(frag, inner.accept, 'ε', s1);    // exit

      frag.start = s0;
      frag.accept = s1;
      return frag;
    }

    case 'PLUS': {
      // a+ = a · a*
      const inner = buildNFA(node.operand);
      const frag = createFragment();
      for (const s of inner.states) frag.states.add(s);
      for (const [from, map] of inner.transitions) {
        for (const [sym, tos] of map) {
          for (const to of tos) addTransition(frag, from, sym, to);
        }
      }
      for (const a of inner.alphabet) frag.alphabet.add(a);

      const s0 = newState();
      const s1 = newState();
      frag.states.add(s0);
      frag.states.add(s1);

      addTransition(frag, s0, 'ε', inner.start);
      addTransition(frag, inner.accept, 'ε', inner.start); // loop
      addTransition(frag, inner.accept, 'ε', s1);          // exit
      // No skip from s0 -> s1 (at least one occurrence)

      frag.start = s0;
      frag.accept = s1;
      return frag;
    }

    case 'QUESTION': {
      // a? = (a | ε)
      const inner = buildNFA(node.operand);
      const frag = createFragment();
      for (const s of inner.states) frag.states.add(s);
      for (const [from, map] of inner.transitions) {
        for (const [sym, tos] of map) {
          for (const to of tos) addTransition(frag, from, sym, to);
        }
      }
      for (const a of inner.alphabet) frag.alphabet.add(a);

      const s0 = newState();
      const s1 = newState();
      frag.states.add(s0);
      frag.states.add(s1);

      addTransition(frag, s0, 'ε', inner.start);
      addTransition(frag, s0, 'ε', s1);             // skip
      addTransition(frag, inner.accept, 'ε', s1);   // exit

      frag.start = s0;
      frag.accept = s1;
      return frag;
    }

    default:
      throw new Error(`Unknown node type: ${node.type}`);
  }
}

/**
 * Convert regex to NFA.
 */
function regexToNFA(regex) {
  resetStateCounter();
  const ast = parseRegex(regex);
  const fragment = buildNFA(ast);
  return {
    states: fragment.states,
    alphabet: fragment.alphabet,
    transitions: fragment.transitions,
    startState: fragment.start,
    acceptStates: new Set([fragment.accept]),
  };
}

// Export
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { regexToNFA, resetStateCounter };
}
