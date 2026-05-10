/**
 * minimize.js - DFA Minimization
 * Uses Hopcroft's partition refinement algorithm.
 */

function minimizeDFA(dfa) {
  const states = [...dfa.states];
  const alphabet = [...dfa.alphabet];
  const acceptStates = dfa.acceptStates;

  // Initial partition: accept vs non-accept
  const nonAccept = states.filter(s => !acceptStates.has(s));
  const accept = states.filter(s => acceptStates.has(s));
  
  let partitions = [];
  if (nonAccept.length > 0) partitions.push(new Set(nonAccept));
  if (accept.length > 0) partitions.push(new Set(accept));

  let changed = true;
  while (changed) {
    changed = false;
    const newPartitions = [];

    for (const group of partitions) {
      if (group.size <= 1) {
        newPartitions.push(group);
        continue;
      }

      // Try to split this group
      const groupArr = [...group];
      const representative = groupArr[0];
      const same = new Set([representative]);
      const different = new Set();

      for (let i = 1; i < groupArr.length; i++) {
        const state = groupArr[i];
        let equivalent = true;

        for (const sym of alphabet) {
          const repTarget = getTransition(dfa, representative, sym);
          const stateTarget = getTransition(dfa, state, sym);
          const repPartition = findPartition(partitions, repTarget);
          const statePartition = findPartition(partitions, stateTarget);

          if (repPartition !== statePartition) {
            equivalent = false;
            break;
          }
        }

        if (equivalent) same.add(state);
        else different.add(state);
      }

      if (different.size > 0) {
        changed = true;
        newPartitions.push(same);
        // Recursively split 'different' group
        if (different.size > 0) newPartitions.push(different);
      } else {
        newPartitions.push(group);
      }
    }

    partitions = newPartitions;
  }

  // Build minimized DFA
  const minStates = new Set();
  const minTransitions = new Map();
  const minAcceptStates = new Set();
  const partitionNames = new Map(); // state -> partition name
  let minStartState = null;

  // Name each partition
  let pid = 0;
  for (const group of partitions) {
    const name = `q${pid++}`;
    minStates.add(name);
    for (const s of group) partitionNames.set(s, name);
    // Check accept
    for (const s of group) {
      if (acceptStates.has(s)) { minAcceptStates.add(name); break; }
    }
    // Check start
    for (const s of group) {
      if (s === dfa.startState) { minStartState = name; break; }
    }
  }

  // Build transitions
  for (const group of partitions) {
    const representative = [...group][0];
    const fromName = partitionNames.get(representative);
    if (!minTransitions.has(fromName)) minTransitions.set(fromName, new Map());

    for (const sym of alphabet) {
      const target = getTransition(dfa, representative, sym);
      if (target !== null) {
        const toName = partitionNames.get(target);
        minTransitions.get(fromName).set(sym, toName);
      }
    }
  }

  // Build partition mapping for display
  const partitionMapping = new Map();
  for (const group of partitions) {
    const representative = [...group][0];
    const name = partitionNames.get(representative);
    partitionMapping.set(name, new Set(group));
  }

  return {
    states: minStates,
    alphabet: dfa.alphabet,
    transitions: minTransitions,
    startState: minStartState,
    acceptStates: minAcceptStates,
    partitionMapping,
  };
}

function getTransition(dfa, state, symbol) {
  const transMap = dfa.transitions.get(state);
  if (!transMap) return null;
  return transMap.get(symbol) || null;
}

function findPartition(partitions, state) {
  if (state === null) return -1;
  for (let i = 0; i < partitions.length; i++) {
    if (partitions[i].has(state)) return i;
  }
  return -1;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { minimizeDFA };
}
