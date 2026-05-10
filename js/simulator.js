/**
 * simulator.js - String Simulator
 * Tests strings against a DFA to determine acceptance/rejection.
 * Provides step-by-step trace for visualization.
 */

function simulateString(dfa, inputString) {
  const trace = [];
  let currentState = dfa.startState;
  
  trace.push({
    step: 0,
    state: currentState,
    remainingInput: inputString,
    symbol: null,
    action: 'start',
  });

  for (let i = 0; i < inputString.length; i++) {
    const symbol = inputString[i];
    
    if (!dfa.alphabet.has(symbol)) {
      trace.push({
        step: i + 1,
        state: currentState,
        remainingInput: inputString.substring(i),
        symbol,
        action: 'invalid_symbol',
      });
      return { accepted: false, trace, reason: `Invalid symbol '${symbol}' not in alphabet` };
    }

    const transMap = dfa.transitions.get(currentState);
    if (!transMap || !transMap.has(symbol)) {
      trace.push({
        step: i + 1,
        state: currentState,
        remainingInput: inputString.substring(i),
        symbol,
        action: 'dead',
      });
      return { accepted: false, trace, reason: `No transition from state ${currentState} on '${symbol}'` };
    }

    const nextState = transMap.get(symbol);
    trace.push({
      step: i + 1,
      state: nextState,
      remainingInput: inputString.substring(i + 1),
      symbol,
      action: 'transition',
      from: currentState,
      to: nextState,
    });
    currentState = nextState;
  }

  const accepted = dfa.acceptStates.has(currentState);
  trace.push({
    step: inputString.length + 1,
    state: currentState,
    remainingInput: '',
    symbol: null,
    action: accepted ? 'accepted' : 'rejected',
  });

  return { accepted, trace };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { simulateString };
}
