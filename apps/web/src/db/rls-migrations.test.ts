import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const MIGRATIONS_DIR = path.resolve(__dirname, "migrations");

function loadCombinedMigrations(): Array<{ filename: string; sql: string }> {
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  return files.map((filename) => ({
    filename,
    sql: readFileSync(path.join(MIGRATIONS_DIR, filename), "utf8"),
  }));
}

describe("Supabase Postgres RLS & Security Migration Guardrails", () => {
  it("enables RLS on every table created in public schema", () => {
    const migrations = loadCombinedMigrations();
    expect(migrations.length).toBeGreaterThan(0);

    const allSql = migrations.map((m) => m.sql).join("\n");
    const createdTables = new Set<string>();
    const createTableRe =
      /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?public\.([a-zA-Z_][a-zA-Z0-9_]*)/gi;

    for (const match of allSql.matchAll(createTableRe)) {
      createdTables.add(match[1]!.toLowerCase());
    }

    expect(createdTables.size).toBeGreaterThan(0);

    for (const table of createdTables) {
      const enableRlsRe = new RegExp(
        `ALTER\\s+TABLE\\s+public\\.${table}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY`,
        "i",
      );
      expect(
        enableRlsRe.test(allSql),
        `Expected public.${table} to enable ROW LEVEL SECURITY`,
      ).toBe(true);
    }
  });

  it("never uses auth.role() and wraps every policy auth.uid() lookup as (select auth.uid())", () => {
    const migrations = loadCombinedMigrations();

    for (const { filename, sql } of migrations) {
      expect(
        /\bauth\.role\s*\(\s*\)/i.test(sql),
        `${filename} must not call deprecated/unindexed auth.role()`,
      ).toBe(false);

      const stripped = sql.replace(
        /\(\s*select\s+auth\.uid\s*\(\s*\)\s*\)/gi,
        "",
      );
      expect(
        /\bauth\.uid\s*\(\s*\)/i.test(stripped),
        `${filename} contains unwrapped auth.uid() — wrap as (select auth.uid())`,
      ).toBe(false);
    }
  });

  it("isolates SECURITY DEFINER functions inside non-exposed private schema with empty search_path", () => {
    const migrations = loadCombinedMigrations();
    const allSql = migrations.map((m) => m.sql).join("\n");
    const fnBlocks = allSql.match(
      /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+[\s\S]*?\$\$[\s\S]*?\$\$;/gi,
    );

    expect(fnBlocks).not.toBeNull();
    for (const fnSql of fnBlocks ?? []) {
      if (/SECURITY\s+DEFINER/i.test(fnSql)) {
        expect(
          /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+private\./i.test(fnSql),
          "SECURITY DEFINER function must live in `private` schema",
        ).toBe(true);
        expect(
          /SET\s+search_path\s*=\s*''/i.test(fnSql),
          "SECURITY DEFINER function must set search_path = ''",
        ).toBe(true);
      }
    }
  });

  it("enforces strict owner-only policies on 0005 Account Vault tables with zero anon or is_public access", () => {
    const migrations = loadCombinedMigrations();
    const vaultMigration = migrations.find(
      (m) => m.filename === "0005_account_vault_owner_only.sql",
    );
    expect(vaultMigration).toBeDefined();
    const sql = vaultMigration!.sql;

    const requiredVaultTables = [
      "character_inventory_snapshots",
      "character_currencies",
      "character_lockouts",
      "character_account_professions",
      "character_reputations",
    ];

    for (const table of requiredVaultTables) {
      expect(
        new RegExp(`ALTER\\s+TABLE\\s+public\\.${table}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY`, "i").test(
          sql,
        ),
        `Expected public.${table} to enable RLS`,
      ).toBe(true);
    }

    const sqlNoComments = sql.replace(/--[^\n]*/g, "");
    expect(/\bTO\s+anon\b/i.test(sqlNoComments)).toBe(false);
    expect(/\bis_public\b/i.test(sqlNoComments)).toBe(false);
  });

  it("enforces strict owner-only policies on 0007 compare_presets with zero anon or is_public access", () => {
    const migrations = loadCombinedMigrations();
    const migration = migrations.find(
      (m) => m.filename === "0007_progression_benchmarks.sql",
    );
    expect(migration).toBeDefined();
    const sql = migration!.sql;

    expect(
      /ALTER\s+TABLE\s+public\.compare_presets\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY/i.test(sql),
    ).toBe(true);

    const sqlNoComments = sql.replace(/--[^\n]*/g, "");
    const policyStatements =
      sqlNoComments.match(/CREATE\s+POLICY[\s\S]*?;/gi)?.join("\n") ?? "";
    expect(policyStatements.length).toBeGreaterThan(0);
    expect(/\bTO\s+anon\b/i.test(policyStatements)).toBe(false);
    expect(/\bis_public\b/i.test(policyStatements)).toBe(false);
    expect(/\bTO\s+authenticated\b/i.test(policyStatements)).toBe(true);
  });

  it("enforces strict owner-only policies on 0008 leaderboard_reports with zero anon access", () => {
    const migrations = loadCombinedMigrations();
    const migration = migrations.find(
      (m) => m.filename === "0008_guild_and_community_privacy.sql",
    );
    expect(migration).toBeDefined();
    const sql = migration!.sql;

    expect(
      /ALTER\s+TABLE\s+public\.leaderboard_reports\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY/i.test(
        sql,
      ),
    ).toBe(true);

    const sqlNoComments = sql.replace(/--[^\n]*/g, "");
    const policyStatements =
      sqlNoComments.match(/CREATE\s+POLICY[\s\S]*?;/gi)?.join("\n") ?? "";
    expect(policyStatements.length).toBeGreaterThan(0);
    expect(/\bTO\s+anon\b/i.test(policyStatements)).toBe(false);
    expect(/\bTO\s+authenticated\b/i.test(policyStatements)).toBe(true);
  });

  it("enables RLS with wrapped auth.uid() and explicit role targets on 0012 character_breadcrumbs", () => {
    const migrations = loadCombinedMigrations();
    const migration = migrations.find(
      (m) => m.filename === "0012_wave4a_breadcrumbs.sql",
    );
    expect(migration).toBeDefined();
    const sql = migration!.sql;

    expect(
      /ALTER\s+TABLE\s+public\.character_breadcrumbs\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY/i.test(
        sql,
      ),
    ).toBe(true);

    const sqlNoComments = sql.replace(/--[^\n]*/g, "");
    const policyStatements =
      sqlNoComments.match(/CREATE\s+POLICY[\s\S]*?;/gi)?.join("\n") ?? "";
    expect(policyStatements.length).toBeGreaterThan(0);
    expect(/\bTO\s+authenticated\b/i.test(policyStatements)).toBe(true);
    expect(/\bTO\s+anon\b/i.test(policyStatements)).toBe(true);
    expect(/\bauth\.role\s*\(\s*\)/i.test(sqlNoComments)).toBe(false);
  });

  it("enables RLS with explicit role targets on all 4 Wave 4B raid/guild utility tables", () => {
    const migrations = loadCombinedMigrations();
    const migration = migrations.find(
      (m) => m.filename === "0013_wave4b_raid_guild_utility.sql",
    );
    expect(migration).toBeDefined();
    const sql = migration!.sql;

    for (const table of [
      "encounter_attempts",
      "instance_runs",
      "character_recipes",
      "character_attunements",
    ]) {
      expect(
        new RegExp(`ALTER\\s+TABLE\\s+public\\.${table}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY`, "i").test(
          sql,
        ),
        `Expected public.${table} to enable RLS`,
      ).toBe(true);
    }

    const sqlNoComments = sql.replace(/--[^\n]*/g, "");
    const policyStatements =
      sqlNoComments.match(/CREATE\s+POLICY[\s\S]*?;/gi)?.join("\n") ?? "";
    expect(/\bTO\s+authenticated\b/i.test(policyStatements)).toBe(true);
    expect(/\bTO\s+anon\b/i.test(policyStatements)).toBe(true);
  });

  it("enforces strict owner-only policies on 0014 Wave 4C economy tables with zero anon or is_public access", () => {
    const migrations = loadCombinedMigrations();
    const migration = migrations.find(
      (m) => m.filename === "0014_wave4c_economy_ledger.sql",
    );
    expect(migration).toBeDefined();
    const sql = migration!.sql;

    for (const table of ["economy_ledger_entries", "auction_transactions"]) {
      expect(
        new RegExp(`ALTER\\s+TABLE\\s+public\\.${table}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY`, "i").test(
          sql,
        ),
        `Expected public.${table} to enable RLS`,
      ).toBe(true);
    }

    const sqlNoComments = sql.replace(/--[^\n]*/g, "");
    const policyStatements =
      sqlNoComments.match(/CREATE\s+POLICY[\s\S]*?;/gi)?.join("\n") ?? "";
    expect(policyStatements.length).toBeGreaterThan(0);
    expect(/\bTO\s+anon\b/i.test(policyStatements)).toBe(false);
    expect(/\bis_public\b/i.test(policyStatements)).toBe(false);
    expect(/\bTO\s+authenticated\b/i.test(policyStatements)).toBe(true);
  });

  it("enables RLS with explicit role targets on all Wave 4D trophy shelf & duel tables", () => {
    const migrations = loadCombinedMigrations();
    const migration = migrations.find(
      (m) => m.filename === "0015_wave4d_chronicle_trophy_shelf.sql",
    );
    expect(migration).toBeDefined();
    const sql = migration!.sql;

    for (const table of [
      "character_collections",
      "character_duels",
      "collection_rarity_stats",
    ]) {
      expect(
        new RegExp(`ALTER\\s+TABLE\\s+public\\.${table}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY`, "i").test(
          sql,
        ),
        `Expected public.${table} to enable RLS`,
      ).toBe(true);
    }

    const sqlNoComments = sql.replace(/--[^\n]*/g, "");
    const policyStatements =
      sqlNoComments.match(/CREATE\s+POLICY[\s\S]*?;/gi)?.join("\n") ?? "";
    expect(policyStatements.length).toBeGreaterThan(0);
    expect(/\bTO\s+authenticated\b/i.test(policyStatements)).toBe(true);
    expect(/\bTO\s+anon\b/i.test(policyStatements)).toBe(true);
  });
});
