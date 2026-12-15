import type { HearthAndTrailDb } from "../schemas/sync";

export type LuaPrimitive = string | number | boolean | null;

export type LuaValue =
  | LuaPrimitive
  | LuaValue[]
  | { [key: string]: LuaValue };

export class LuaParseError extends Error {
  readonly line: number;
  readonly column: number;
  readonly offset: number;

  constructor(message: string, line: number, column: number, offset: number) {
    super(`${message} (at line ${line}, column ${column})`);
    this.name = "LuaParseError";
    this.line = line;
    this.column = column;
    this.offset = offset;
  }
}

export interface ParseHearthAndTrailResult {
  status: "ok" | "empty_or_cold_start";
  db: HearthAndTrailDb;
  warnings: string[];
  globals: Record<string, LuaValue>;
}
