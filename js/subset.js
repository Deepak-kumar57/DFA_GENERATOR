/**
 * subset.js - Subset Construction Algorithm
 * Converts NFA to DFA using the subset (powerset) construction.
 * Ensures totality: every DFA state has a transition for every symbol
 * (missing transitions go to a dead/trap state).
 */

function epsilonClosure(nfa, states) {
  const closure = new Set(states);
  const stack = [...states];
  while (stack.length > 0) {
    const state = stack.pop();
    const transMap = nfa.transitions.get(state);
    if (transMap && transMap.has('ε')) {
      for (const next of transMap.get('ε')) {
        if (!closure.has(next)) {
          closure.add(next);
          stack.push(next);
        }
      }
    }
  }
  return closure;
}

function move(nfa, states, symbol) {
  const result = new Set();
  for (const state of states) {
    const transMap = nfa.transitions.get(state);
    if (transMap && transMap.has(symbol)) {
      for (const next of transMap.get(symbol)) result.add(next);
    }
  }
  return result;
}

function stateSetKey(stateSet) {
  return [...stateSet].sort((a, b) => a - b).join(',');
}

function nfaToDFA(nfa) {
  const alphabet = nfa.alphabet;
  const startClosure = epsilonClosure(nfa, new Set([nfa.startState]));
  const dfaStates = new Map();
  const dfaTransitions = new Map();
  const dfaAcceptStates = new Set();
  const startKey = stateSetKey(startClosure);
  let stateId = 0;
  const startName = `q${stateId++}`;
  dfaStates.set(startKey, { name: startName, nfaStates: startClosure });
  const worklist = [startKey];
  const steps = [];

  for (const s of startClosure) {
    if (nfa.acceptStates.has(s)) { dfaAcceptStates.add(startName); break; }
  }

  /* Track whether we need a dead state (for missing transitions) */
  let needsDeadState = false;
  const DEAD_STATE = '__dead__';

  while (worklist.length > 0) {
    const currentKey = worklist.shift();
    const currentDFA = dfaStates.get(currentKey);
    if (!dfaTransitions.has(currentDFA.name)) dfaTransitions.set(currentDFA.name, new Map());

    for (const symbol of alphabet) {
      const moveSet = move(nfa, currentDFA.nfaStates, symbol);

      if (moveSet.size === 0) {
        /* No reachable states → transition goes to dead/trap state */
        needsDeadState = true;
        dfaTransitions.get(currentDFA.name).set(symbol, DEAD_STATE);
        continue;
      }

      const closure = epsilonClosure(nfa, moveSet);
      const key = stateSetKey(closure);
      let targetName;
      if (dfaStates.has(key)) {
        targetName = dfaStates.get(key).name;
      } else {
        targetName = `q${stateId++}`;
        dfaStates.set(key, { name: targetName, nfaStates: closure });
        worklist.push(key);
        for (const s of closure) {
          if (nfa.acceptStates.has(s)) { dfaAcceptStates.add(targetName); break; }
        }
      }
      dfaTransitions.get(currentDFA.name).set(symbol, targetName);
      steps.push({
        from: currentDFA.name,
        fromNFA: [...currentDFA.nfaStates].sort((a, b) => a - b),
        symbol, to: targetName,
      });
    }
  }

  /* If any transition pointed to the dead state, add it properly */
  if (needsDeadState) {
    const deadName = `q${stateId++}`;

    /* Replace all __dead__ references with the real dead state name */
    for (const [, transMap] of dfaTransitions) {
      for (const [sym, target] of transMap) {
        if (target === DEAD_STATE) {
          transMap.set(sym, deadName);
        }
      }
    }

    /* Dead state transitions: every symbol loops back to itself */
    const deadTransMap = new Map();
    for (const symbol of alphabet) {
      deadTransMap.set(symbol, deadName);
    }
    dfaTransitions.set(deadName, deadTransMap);

    /* Add dead state to the state set */
    dfaStates.set('__dead_key__', { name: deadName, nfaStates: new Set() });
  }

  const stateMapping = new Map();
  const allStates = new Set();
  for (const [, { name, nfaStates }] of dfaStates) {
    stateMapping.set(name, nfaStates);
    allStates.add(name);
  }

  return { states: allStates, alphabet, transitions: dfaTransitions, startState: startName, acceptStates: dfaAcceptStates, stateMapping, steps };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { nfaToDFA, epsilonClosure, move };
}
