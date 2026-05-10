/**
 * parser.js - Regular Expression Parser
 * Tokenizes and builds an AST from a regex string.
 * Supports: concatenation (implicit), union (|), Kleene star (*), plus (+), optional (?), parentheses
 * Adds explicit concatenation operators for Thompson's construction.
 */

// Token types
const TokenType = {
  CHAR: 'CHAR',
  STAR: 'STAR',
  PLUS: 'PLUS',
  QUESTION: 'QUESTION',
  UNION: 'UNION',
  LPAREN: 'LPAREN',
  RPAREN: 'RPAREN',
  CONCAT: 'CONCAT',
  EPSILON: 'EPSILON',
};

// AST Node types
const NodeType = {
  CHAR: 'CHAR',
  CONCAT: 'CONCAT',
  UNION: 'UNION',
  STAR: 'STAR',
  PLUS: 'PLUS',
  QUESTION: 'QUESTION',
  EPSILON: 'EPSILON',
};

/**
 * Tokenize the regex string.
 */
function tokenize(regex) {
  const tokens = [];
  let i = 0;
  while (i < regex.length) {
    const c = regex[i];
    switch (c) {
      case '(':
        tokens.push({ type: TokenType.LPAREN, value: '(' });
        break;
      case ')':
        tokens.push({ type: TokenType.RPAREN, value: ')' });
        break;
      case '*':
        tokens.push({ type: TokenType.STAR, value: '*' });
        break;
      case '+':
        tokens.push({ type: TokenType.PLUS, value: '+' });
        break;
      case '?':
        tokens.push({ type: TokenType.QUESTION, value: '?' });
        break;
      case '|':
        tokens.push({ type: TokenType.UNION, value: '|' });
        break;
      case 'ε':
      case 'ϵ':
        tokens.push({ type: TokenType.EPSILON, value: 'ε' });
        break;
      case '\\':
        // Escape next character
        i++;
        if (i < regex.length) {
          tokens.push({ type: TokenType.CHAR, value: regex[i] });
        }
        break;
      default:
        if (/\s/.test(c)) {
          // skip whitespace
        } else {
          tokens.push({ type: TokenType.CHAR, value: c });
        }
        break;
    }
    i++;
  }
  return tokens;
}

/**
 * Insert explicit concatenation operators between tokens.
 */
function insertConcatOperators(tokens) {
  const result = [];
  for (let i = 0; i < tokens.length; i++) {
    result.push(tokens[i]);
    if (i + 1 < tokens.length) {
      const curr = tokens[i];
      const next = tokens[i + 1];

      // Insert concat if:
      // current is CHAR/STAR/PLUS/QUESTION/RPAREN/EPSILON
      // AND next is CHAR/LPAREN/EPSILON
      const currCanConcat = [
        TokenType.CHAR, TokenType.STAR, TokenType.PLUS,
        TokenType.QUESTION, TokenType.RPAREN, TokenType.EPSILON
      ].includes(curr.type);

      const nextCanConcat = [
        TokenType.CHAR, TokenType.LPAREN, TokenType.EPSILON
      ].includes(next.type);

      if (currCanConcat && nextCanConcat) {
        result.push({ type: TokenType.CONCAT, value: '·' });
      }
    }
  }
  return result;
}

/**
 * Convert infix tokens to postfix (Shunting Yard algorithm).
 */
function toPostfix(tokens) {
  const output = [];
  const stack = [];

  const precedence = {
    [TokenType.STAR]: 3,
    [TokenType.PLUS]: 3,
    [TokenType.QUESTION]: 3,
    [TokenType.CONCAT]: 2,
    [TokenType.UNION]: 1,
  };

  for (const token of tokens) {
    switch (token.type) {
      case TokenType.CHAR:
      case TokenType.EPSILON:
        output.push(token);
        break;
      case TokenType.LPAREN:
        stack.push(token);
        break;
      case TokenType.RPAREN:
        while (stack.length > 0 && stack[stack.length - 1].type !== TokenType.LPAREN) {
          output.push(stack.pop());
        }
        stack.pop(); // remove LPAREN
        break;
      default:
        // Operator
        while (
          stack.length > 0 &&
          stack[stack.length - 1].type !== TokenType.LPAREN &&
          (precedence[stack[stack.length - 1].type] || 0) >= (precedence[token.type] || 0)
        ) {
          output.push(stack.pop());
        }
        stack.push(token);
        break;
    }
  }

  while (stack.length > 0) {
    output.push(stack.pop());
  }

  return output;
}

/**
 * Build AST from postfix tokens.
 */
function buildAST(postfix) {
  const stack = [];

  for (const token of postfix) {
    switch (token.type) {
      case TokenType.CHAR:
        stack.push({ type: NodeType.CHAR, value: token.value });
        break;
      case TokenType.EPSILON:
        stack.push({ type: NodeType.EPSILON, value: 'ε' });
        break;
      case TokenType.STAR: {
        const operand = stack.pop();
        stack.push({ type: NodeType.STAR, operand });
        break;
      }
      case TokenType.PLUS: {
        const operand = stack.pop();
        stack.push({ type: NodeType.PLUS, operand });
        break;
      }
      case TokenType.QUESTION: {
        const operand = stack.pop();
        stack.push({ type: NodeType.QUESTION, operand });
        break;
      }
      case TokenType.CONCAT: {
        const right = stack.pop();
        const left = stack.pop();
        stack.push({ type: NodeType.CONCAT, left, right });
        break;
      }
      case TokenType.UNION: {
        const right = stack.pop();
        const left = stack.pop();
        stack.push({ type: NodeType.UNION, left, right });
        break;
      }
    }
  }

  return stack[0];
}

/**
 * Parse a regex string into an AST.
 */
function parseRegex(regex) {
  if (!regex || regex.trim() === '') {
    throw new Error('Empty regular expression');
  }
  const tokens = tokenize(regex);
  const withConcat = insertConcatOperators(tokens);
  const postfix = toPostfix(withConcat);
  const ast = buildAST(postfix);
  if (!ast) {
    throw new Error('Invalid regular expression');
  }
  return ast;
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { parseRegex, NodeType, TokenType };
}
