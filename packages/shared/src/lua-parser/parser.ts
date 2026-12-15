import { tokenizeLua, type Token, type TokenType } from "./lexer";
import { LuaParseError, type LuaValue } from "./types";

export interface ParseLuaOptions {
  maxDepth?: number;
}

class LuaSavedVariablesParser {
  private readonly tokens: Token[];
  private readonly maxDepth: number;
  private cursor = 0;

  constructor(tokens: Token[], maxDepth: number) {
    this.tokens = tokens;
    this.maxDepth = maxDepth;
  }

  private peek(offset = 0): Token {
    return (
      this.tokens[this.cursor + offset] ??
      this.tokens[this.tokens.length - 1]!
    );
  }

  private advance(): Token {
    const token = this.peek();
    if (token.type !== "eof") {
      this.cursor += 1;
    }
    return token;
  }

  private expect(type: TokenType, message: string): Token {
    const token = this.peek();
    if (token.type !== type) {
      throw new LuaParseError(message, token.line, token.column, token.offset);
    }
    return this.advance();
  }

  parseGlobals(): Record<string, LuaValue> {
    const globals: Record<string, LuaValue> = {};

    while (this.peek().type !== "eof") {
      const ident = this.expect(
        "identifier",
        `Expected top-level global identifier, got ${this.peek().type}`,
      );
      this.expect("equals", `Expected '=' after global "${String(ident.value)}"`);
      const value = this.parseValue(0);
      globals[String(ident.value)] = value;

      if (this.peek().type === "semicolon") {
        this.advance();
      }
    }

    return globals;
  }

  private parseValue(depth: number): LuaValue {
    const token = this.peek();

    switch (token.type) {
      case "string":
        this.advance();
        return token.value as string;
      case "number":
        this.advance();
        return token.value as number;
      case "boolean":
        this.advance();
        return token.value as boolean;
      case "nil":
        this.advance();
        return null;
      case "minus":
      case "plus": {
        const sign = token.type === "minus" ? -1 : 1;
        this.advance();
        const numToken = this.expect(
          "number",
          `Expected number after unary '${token.value}'`,
        );
        return sign * (numToken.value as number);
      }
      case "lbrace":
        return this.parseTable(depth + 1);
      default:
        throw new LuaParseError(
          `Unexpected token "${token.type}" while parsing Lua value`,
          token.line,
          token.column,
          token.offset,
        );
    }
  }

  private parseBracketKey(): string | number {
    const token = this.peek();

    switch (token.type) {
      case "string":
        this.advance();
        return token.value as string;
      case "number":
        this.advance();
        return token.value as number;
      case "boolean":
        this.advance();
        return String(token.value);
      case "minus":
      case "plus": {
        const sign = token.type === "minus" ? -1 : 1;
        this.advance();
        const numToken = this.expect(
          "number",
          `Expected number after unary '${token.value}' in table key`,
        );
        return sign * (numToken.value as number);
      }
      default:
        throw new LuaParseError(
          `Unsupported table key token "${token.type}"`,
          token.line,
          token.column,
          token.offset,
        );
    }
  }

  private parseTable(depth: number): LuaValue {
    const openBrace = this.expect("lbrace", "Expected '{' to start table");
    if (depth > this.maxDepth) {
      throw new LuaParseError(
        `Maximum table nesting depth (${this.maxDepth}) exceeded`,
        openBrace.line,
        openBrace.column,
        openBrace.offset,
      );
    }

    const entries = new Map<
      string,
      { rawKey: string | number; value: LuaValue }
    >();
    let implicitIndex = 1;

    while (this.peek().type !== "rbrace") {
      if (this.peek().type === "eof") {
        throw new LuaParseError(
          "Unterminated table constructor; expected '}'",
          openBrace.line,
          openBrace.column,
          openBrace.offset,
        );
      }

      let rawKey: string | number;
      let val: LuaValue;

      if (this.peek().type === "lbracket") {
        this.advance();
        rawKey = this.parseBracketKey();
        this.expect("rbracket", "Expected ']' after table key");
        this.expect("equals", "Expected '=' after table key");
        val = this.parseValue(depth);
      } else if (
        this.peek().type === "identifier" &&
        this.peek(1).type === "equals"
      ) {
        const identToken = this.advance();
        this.advance();
        rawKey = String(identToken.value);
        val = this.parseValue(depth);
      } else {
        rawKey = implicitIndex;
        implicitIndex += 1;
        val = this.parseValue(depth);
      }

      const mapKey =
        typeof rawKey === "number" ? `n:${rawKey}` : `s:${rawKey}`;
      if (val === null) {
        entries.delete(mapKey);
      } else {
        entries.set(mapKey, { rawKey, value: val });
      }

      const sep = this.peek().type;
      if (sep === "comma" || sep === "semicolon") {
        this.advance();
      } else if (this.peek().type !== "rbrace") {
        const unexpected = this.peek();
        throw new LuaParseError(
          `Expected ',', ';', or '}' after table entry, got ${unexpected.type}`,
          unexpected.line,
          unexpected.column,
          unexpected.offset,
        );
      }
    }

    this.advance();
    return convertTableEntries(entries);
  }
}

function convertTableEntries(
  entries: Map<string, { rawKey: string | number; value: LuaValue }>,
): LuaValue {
  if (entries.size === 0) {
    return {};
  }

  let allPositiveConsecutiveInts = true;
  let maxIndex = 0;

  for (const { rawKey } of entries.values()) {
    if (
      typeof rawKey !== "number" ||
      !Number.isInteger(rawKey) ||
      rawKey < 1
    ) {
      allPositiveConsecutiveInts = false;
      break;
    }
    if (rawKey > maxIndex) {
      maxIndex = rawKey;
    }
  }

  if (allPositiveConsecutiveInts && maxIndex === entries.size) {
    const arr: LuaValue[] = new Array<LuaValue>(maxIndex);
    for (const { rawKey, value } of entries.values()) {
      arr[(rawKey as number) - 1] = value;
    }
    return arr;
  }

  const obj: { [key: string]: LuaValue } = {};
  for (const { rawKey, value } of entries.values()) {
    obj[String(rawKey)] = value;
  }
  return obj;
}

/**
 * Deterministically parses a WoW SavedVariables Lua file into global JS values
 * without evaluating code.
 */
export function parseLuaSavedVariables(
  source: string,
  options: ParseLuaOptions = {},
): Record<string, LuaValue> {
  const maxDepth = options.maxDepth ?? 64;
  const tokens = tokenizeLua(source);
  const parser = new LuaSavedVariablesParser(tokens, maxDepth);
  return parser.parseGlobals();
}
