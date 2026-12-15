import { LuaParseError } from "./types";

export type TokenType =
  | "identifier"
  | "string"
  | "number"
  | "boolean"
  | "nil"
  | "lbrace"
  | "rbrace"
  | "lbracket"
  | "rbracket"
  | "equals"
  | "comma"
  | "semicolon"
  | "minus"
  | "plus"
  | "eof";

export interface Token {
  type: TokenType;
  value: string | number | boolean | null;
  line: number;
  column: number;
  offset: number;
}

const utf8Decoder = new TextDecoder("utf-8", { fatal: false });

function isDigit(ch: string): boolean {
  return ch >= "0" && ch <= "9";
}

function isHexDigit(ch: string): boolean {
  return (
    (ch >= "0" && ch <= "9") ||
    (ch >= "a" && ch <= "f") ||
    (ch >= "A" && ch <= "F")
  );
}

function isIdentifierStart(ch: string): boolean {
  return (
    (ch >= "a" && ch <= "z") ||
    (ch >= "A" && ch <= "Z") ||
    ch === "_"
  );
}

function isIdentifierPart(ch: string): boolean {
  return isIdentifierStart(ch) || isDigit(ch);
}

function isWhitespace(ch: string): boolean {
  return (
    ch === " " ||
    ch === "\t" ||
    ch === "\r" ||
    ch === "\n" ||
    ch === "\v" ||
    ch === "\f"
  );
}

class LexerScanner {
  private readonly input: string;
  private pos = 0;
  private line = 1;
  private column = 1;

  constructor(source: string) {
    // Strip leading UTF-8 BOM if present
    this.input = source.startsWith("\uFEFF") ? source.slice(1) : source;
  }

  private isAtEnd(): boolean {
    return this.pos >= this.input.length;
  }

  private peek(offset = 0): string {
    return this.input[this.pos + offset] ?? "";
  }

  private advance(): string {
    const ch = this.input[this.pos] ?? "";
    this.pos += 1;

    if (ch === "\r") {
      if (this.input[this.pos] === "\n") {
        this.pos += 1;
      }
      this.line += 1;
      this.column = 1;
      return "\n";
    }

    if (ch === "\n") {
      this.line += 1;
      this.column = 1;
      return "\n";
    }

    this.column += 1;
    return ch;
  }

  private checkLongBracketOpener(): number | null {
    if (this.peek(0) !== "[") {
      return null;
    }

    let idx = 1;
    while (this.peek(idx) === "=") {
      idx += 1;
    }

    if (this.peek(idx) === "[") {
      return idx - 1;
    }

    return null;
  }

  private readLongBracketContent(
    eqCount: number,
    startLine: number,
    startColumn: number,
    startOffset: number,
    kindLabel: string,
  ): string {
    // Consume opening `[=*[`
    this.advance();
    for (let i = 0; i < eqCount; i += 1) {
      this.advance();
    }
    this.advance();

    // Per Lua spec, an immediate leading newline after `[=*[` is ignored
    if (this.peek() === "\r" || this.peek() === "\n") {
      this.advance();
    }

    const chunks: string[] = [];
    while (!this.isAtEnd()) {
      if (this.peek(0) === "]") {
        let matched = true;
        for (let i = 1; i <= eqCount; i += 1) {
          if (this.peek(i) !== "=") {
            matched = false;
            break;
          }
        }
        if (matched && this.peek(eqCount + 1) === "]") {
          // Consume closing `]=*]`
          this.advance();
          for (let i = 0; i < eqCount; i += 1) {
            this.advance();
          }
          this.advance();
          return chunks.join("");
        }
      }

      chunks.push(this.advance());
    }

    throw new LuaParseError(
      `Unterminated ${kindLabel}`,
      startLine,
      startColumn,
      startOffset,
    );
  }

  private skipComment(): void {
    const startLine = this.line;
    const startColumn = this.column;
    const startOffset = this.pos;

    // Consume `--`
    this.advance();
    this.advance();

    const eqCount = this.checkLongBracketOpener();
    if (eqCount !== null) {
      this.readLongBracketContent(
        eqCount,
        startLine,
        startColumn,
        startOffset,
        "block comment",
      );
      return;
    }

    while (!this.isAtEnd()) {
      const ch = this.peek();
      if (ch === "\r" || ch === "\n") {
        break;
      }
      this.advance();
    }
  }

  private skipWhitespaceAndComments(): void {
    while (!this.isAtEnd()) {
      const ch = this.peek();
      if (isWhitespace(ch)) {
        this.advance();
        continue;
      }

      if (ch === "-" && this.peek(1) === "-") {
        this.skipComment();
        continue;
      }

      break;
    }
  }

  private readQuotedString(quote: string): Token {
    const startLine = this.line;
    const startColumn = this.column;
    const startOffset = this.pos;

    // Consume opening quote
    this.advance();

    const parts: string[] = [];
    const pendingBytes: number[] = [];

    const flushPendingBytes = (): void => {
      if (pendingBytes.length > 0) {
        parts.push(utf8Decoder.decode(new Uint8Array(pendingBytes)));
        pendingBytes.length = 0;
      }
    };

    while (!this.isAtEnd()) {
      const ch = this.peek();

      if (ch === quote) {
        this.advance();
        flushPendingBytes();
        return {
          type: "string",
          value: parts.join(""),
          line: startLine,
          column: startColumn,
          offset: startOffset,
        };
      }

      if (ch === "\r" || ch === "\n") {
        throw new LuaParseError(
          "Unterminated string literal",
          startLine,
          startColumn,
          startOffset,
        );
      }

      if (ch !== "\\") {
        flushPendingBytes();
        parts.push(this.advance());
        continue;
      }

      const escLine = this.line;
      const escColumn = this.column;
      const escOffset = this.pos;

      // Consume `\`
      this.advance();
      if (this.isAtEnd()) {
        throw new LuaParseError(
          "Unterminated escape sequence in string literal",
          escLine,
          escColumn,
          escOffset,
        );
      }

      const esc = this.peek();

      if (esc === "\r" || esc === "\n") {
        flushPendingBytes();
        parts.push(this.advance());
        continue;
      }

      if (isDigit(esc)) {
        let digits = "";
        for (let i = 0; i < 3 && isDigit(this.peek()); i += 1) {
          digits += this.advance();
        }
        const byteVal = Number.parseInt(digits, 10);
        if (byteVal > 255) {
          throw new LuaParseError(
            `Decimal escape sequence \\${digits} out of byte range (0-255)`,
            escLine,
            escColumn,
            escOffset,
          );
        }
        pendingBytes.push(byteVal);
        continue;
      }

      this.advance();

      switch (esc) {
        case "a":
          flushPendingBytes();
          parts.push("\x07");
          break;
        case "b":
          flushPendingBytes();
          parts.push("\b");
          break;
        case "f":
          flushPendingBytes();
          parts.push("\f");
          break;
        case "n":
          flushPendingBytes();
          parts.push("\n");
          break;
        case "r":
          flushPendingBytes();
          parts.push("\r");
          break;
        case "t":
          flushPendingBytes();
          parts.push("\t");
          break;
        case "v":
          flushPendingBytes();
          parts.push("\v");
          break;
        case "\\":
          flushPendingBytes();
          parts.push("\\");
          break;
        case '"':
          flushPendingBytes();
          parts.push('"');
          break;
        case "'":
          flushPendingBytes();
          parts.push("'");
          break;
        case "z":
          flushPendingBytes();
          while (!this.isAtEnd() && isWhitespace(this.peek())) {
            this.advance();
          }
          break;
        case "x": {
          const h1 = this.peek();
          const h2 = this.peek(1);
          if (!isHexDigit(h1) || !isHexDigit(h2)) {
            throw new LuaParseError(
              "Invalid hexadecimal escape sequence; expected two hex digits after \\x",
              escLine,
              escColumn,
              escOffset,
            );
          }
          this.advance();
          this.advance();
          pendingBytes.push(Number.parseInt(h1 + h2, 16));
          break;
        }
        case "u": {
          flushPendingBytes();
          if (this.peek() !== "{") {
            throw new LuaParseError(
              "Invalid unicode escape sequence; expected '{' after \\u",
              escLine,
              escColumn,
              escOffset,
            );
          }
          this.advance();
          let hex = "";
          while (!this.isAtEnd() && isHexDigit(this.peek())) {
            hex += this.advance();
          }
          if (hex.length === 0 || this.peek() !== "}") {
            throw new LuaParseError(
              "Invalid unicode escape sequence; expected hex digits enclosed in {}",
              escLine,
              escColumn,
              escOffset,
            );
          }
          this.advance();
          const codePoint = Number.parseInt(hex, 16);
          if (codePoint > 0x10ffff) {
            throw new LuaParseError(
              `Unicode code point 0x${hex} exceeds maximum 0x10FFFF`,
              escLine,
              escColumn,
              escOffset,
            );
          }
          parts.push(String.fromCodePoint(codePoint));
          break;
        }
        default:
          throw new LuaParseError(
            `Invalid escape sequence \\${esc}`,
            escLine,
            escColumn,
            escOffset,
          );
      }
    }

    throw new LuaParseError(
      "Unterminated string literal",
      startLine,
      startColumn,
      startOffset,
    );
  }

  private readNumber(): Token {
    const startLine = this.line;
    const startColumn = this.column;
    const startOffset = this.pos;

    if (
      this.peek(0) === "0" &&
      (this.peek(1) === "x" || this.peek(1) === "X")
    ) {
      this.advance();
      this.advance();
      let hex = "";
      while (!this.isAtEnd() && isHexDigit(this.peek())) {
        hex += this.advance();
      }
      if (hex.length === 0) {
        throw new LuaParseError(
          "Malformed hexadecimal number literal",
          startLine,
          startColumn,
          startOffset,
        );
      }
      return {
        type: "number",
        value: Number.parseInt(hex, 16),
        line: startLine,
        column: startColumn,
        offset: startOffset,
      };
    }

    let lexeme = "";
    while (!this.isAtEnd() && isDigit(this.peek())) {
      lexeme += this.advance();
    }

    if (this.peek() === ".") {
      lexeme += this.advance();
      while (!this.isAtEnd() && isDigit(this.peek())) {
        lexeme += this.advance();
      }
    }

    if (this.peek() === "e" || this.peek() === "E") {
      lexeme += this.advance();
      if (this.peek() === "+" || this.peek() === "-") {
        lexeme += this.advance();
      }
      let expDigits = "";
      while (!this.isAtEnd() && isDigit(this.peek())) {
        expDigits += this.advance();
      }
      if (expDigits.length === 0) {
        throw new LuaParseError(
          `Malformed exponent in number literal "${lexeme}"`,
          startLine,
          startColumn,
          startOffset,
        );
      }
      lexeme += expDigits;
    }

    const parsed = Number(lexeme);
    if (!Number.isFinite(parsed)) {
      throw new LuaParseError(
        `Invalid number literal "${lexeme}"`,
        startLine,
        startColumn,
        startOffset,
      );
    }

    return {
      type: "number",
      value: parsed,
      line: startLine,
      column: startColumn,
      offset: startOffset,
    };
  }

  private readIdentifierOrKeyword(): Token {
    const startLine = this.line;
    const startColumn = this.column;
    const startOffset = this.pos;

    let ident = "";
    while (!this.isAtEnd() && isIdentifierPart(this.peek())) {
      ident += this.advance();
    }

    if (ident === "true") {
      return {
        type: "boolean",
        value: true,
        line: startLine,
        column: startColumn,
        offset: startOffset,
      };
    }

    if (ident === "false") {
      return {
        type: "boolean",
        value: false,
        line: startLine,
        column: startColumn,
        offset: startOffset,
      };
    }

    if (ident === "nil") {
      return {
        type: "nil",
        value: null,
        line: startLine,
        column: startColumn,
        offset: startOffset,
      };
    }

    return {
      type: "identifier",
      value: ident,
      line: startLine,
      column: startColumn,
      offset: startOffset,
    };
  }

  tokenize(): Token[] {
    const tokens: Token[] = [];

    while (true) {
      this.skipWhitespaceAndComments();

      if (this.isAtEnd()) {
        tokens.push({
          type: "eof",
          value: null,
          line: this.line,
          column: this.column,
          offset: this.pos,
        });
        return tokens;
      }

      const startLine = this.line;
      const startColumn = this.column;
      const startOffset = this.pos;
      const ch = this.peek();

      if (ch === '"' || ch === "'") {
        tokens.push(this.readQuotedString(ch));
        continue;
      }

      if (ch === "[") {
        const eqCount = this.checkLongBracketOpener();
        if (eqCount !== null) {
          const text = this.readLongBracketContent(
            eqCount,
            startLine,
            startColumn,
            startOffset,
            "long string literal",
          );
          tokens.push({
            type: "string",
            value: text,
            line: startLine,
            column: startColumn,
            offset: startOffset,
          });
          continue;
        }
        this.advance();
        tokens.push({
          type: "lbracket",
          value: "[",
          line: startLine,
          column: startColumn,
          offset: startOffset,
        });
        continue;
      }

      if (isDigit(ch) || (ch === "." && isDigit(this.peek(1)))) {
        tokens.push(this.readNumber());
        continue;
      }

      if (isIdentifierStart(ch)) {
        tokens.push(this.readIdentifierOrKeyword());
        continue;
      }

      this.advance();
      switch (ch) {
        case "{":
          tokens.push({
            type: "lbrace",
            value: "{",
            line: startLine,
            column: startColumn,
            offset: startOffset,
          });
          break;
        case "}":
          tokens.push({
            type: "rbrace",
            value: "}",
            line: startLine,
            column: startColumn,
            offset: startOffset,
          });
          break;
        case "]":
          tokens.push({
            type: "rbracket",
            value: "]",
            line: startLine,
            column: startColumn,
            offset: startOffset,
          });
          break;
        case "=":
          tokens.push({
            type: "equals",
            value: "=",
            line: startLine,
            column: startColumn,
            offset: startOffset,
          });
          break;
        case ",":
          tokens.push({
            type: "comma",
            value: ",",
            line: startLine,
            column: startColumn,
            offset: startOffset,
          });
          break;
        case ";":
          tokens.push({
            type: "semicolon",
            value: ";",
            line: startLine,
            column: startColumn,
            offset: startOffset,
          });
          break;
        case "-":
          tokens.push({
            type: "minus",
            value: "-",
            line: startLine,
            column: startColumn,
            offset: startOffset,
          });
          break;
        case "+":
          tokens.push({
            type: "plus",
            value: "+",
            line: startLine,
            column: startColumn,
            offset: startOffset,
          });
          break;
        default:
          throw new LuaParseError(
            `Unexpected character "${ch}"`,
            startLine,
            startColumn,
            startOffset,
          );
      }
    }
  }
}

export function tokenizeLua(source: string): Token[] {
  return new LexerScanner(source).tokenize();
}
