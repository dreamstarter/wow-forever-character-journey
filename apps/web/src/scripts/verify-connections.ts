import postgres from "postgres";
import { createBattleNetClient } from "@/lib/battlenet/client";
import { decryptSecret, encryptSecret } from "@/lib/crypto/token-cipher";
import {
  getBattleNetEnv,
  getDatabaseUrl,
  getEnvReadinessReport,
  getSupabaseAdminEnv,
  getSupabasePublicEnv,
  getTokenEncryptionKey,
  isConfiguredValue,
} from "@/lib/env";

type CheckStatus = "PASS" | "SKIPPED" | "FAIL";

interface CheckResult {
  name: string;
  status: CheckStatus;
  detail: string;
}

async function main() {
  const checkOnly = process.argv.includes("--check-only");
  const readiness = getEnvReadinessReport();

  console.log("=== Hearth and Trail — Environment & Connection Verification ===");
  for (const item of readiness) {
    const label = item.configured ? "SET" : "PLACEHOLDER/MISSING";
    console.log(`  ${item.key.padEnd(36)} ${label}`);
  }
  console.log("");

  if (checkOnly) {
    process.exit(0);
  }

  const results: CheckResult[] = [];

  // 1. TOKEN_ENCRYPTION_KEY roundtrip
  if (isConfiguredValue(process.env.TOKEN_ENCRYPTION_KEY)) {
    try {
      const key = getTokenEncryptionKey();
      const sample = "hat_verify_roundtrip";
      const cipher = encryptSecret(sample, key);
      const plain = decryptSecret(cipher, key);
      if (plain !== sample) {
        throw new Error("Decrypted plaintext mismatch");
      }
      results.push({ name: "Token Cipher (AES-256-GCM)", status: "PASS", detail: "32-byte key verified" });
    } catch (err) {
      results.push({
        name: "Token Cipher (AES-256-GCM)",
        status: "FAIL",
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  } else {
    results.push({
      name: "Token Cipher (AES-256-GCM)",
      status: "SKIPPED",
      detail: "TOKEN_ENCRYPTION_KEY is still a placeholder",
    });
  }

  // 2a. Supabase Public REST & Auth check (NEXT_PUBLIC_SUPABASE_URL + publishable/anon key)
  const hasSupabaseUrl = isConfiguredValue(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const hasPubKey = isConfiguredValue(
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  const hasSecKey = isConfiguredValue(
    process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY,
  );

  if (hasSupabaseUrl && hasPubKey) {
    try {
      const pub = getSupabasePublicEnv();
      const res = await fetch(`${pub.url.replace(/\/$/, "")}/auth/v1/settings`, {
        headers: { apikey: pub.publishableKey },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} from Supabase Auth settings endpoint`);
      }
      results.push({ name: "Supabase Public REST & Auth API", status: "PASS", detail: `HTTP ${res.status}` });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      results.push({
        name: "Supabase Public REST & Auth API",
        status: "FAIL",
        detail: message.includes("Invalid url")
          ? "Invalid NEXT_PUBLIC_SUPABASE_URL — expected https://<project-ref>.supabase.co"
          : message,
      });
    }
  } else {
    results.push({
      name: "Supabase Public REST & Auth API",
      status: "SKIPPED",
      detail: "Supabase URL or publishable/anon key is still a placeholder",
    });
  }

  // 2b. Supabase Admin Secret / Service Role check
  if (hasSupabaseUrl && hasSecKey) {
    try {
      const admin = getSupabaseAdminEnv();
      const headers: Record<string, string> = { apikey: admin.secretKey };
      // Legacy service_role JWTs also accept Authorization: Bearer, while sb_secret_* keys must use apikey only.
      if (admin.secretKey.startsWith("eyJ")) {
        headers.Authorization = `Bearer ${admin.secretKey}`;
      }
      const res = await fetch(`${admin.url.replace(/\/$/, "")}/rest/v1/`, { headers });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} from Supabase Admin REST API (verify key belongs to this project)`);
      }
      results.push({ name: "Supabase Admin API (Secret/Service Role)", status: "PASS", detail: `HTTP ${res.status}` });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      results.push({
        name: "Supabase Admin API (Secret/Service Role)",
        status: "FAIL",
        detail: message,
      });
    }
  } else {
    results.push({
      name: "Supabase Admin API (Secret/Service Role)",
      status: "SKIPPED",
      detail: "SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY is still a placeholder",
    });
  }

  // 3. PostgreSQL direct query via postgres.js (Drizzle driver)
  if (isConfiguredValue(process.env.DATABASE_URL)) {
    let sql: ReturnType<typeof postgres> | null = null;
    try {
      sql = postgres(getDatabaseUrl(), { prepare: false, connect_timeout: 8 });
      const rows = await sql`SELECT 1 AS ok, current_database() AS db`;
      const dbName = rows[0]?.db ?? "unknown";
      results.push({
        name: "PostgreSQL (DATABASE_URL)",
        status: "PASS",
        detail: `Connected to "${String(dbName)}"`,
      });
    } catch (err) {
      results.push({
        name: "PostgreSQL (DATABASE_URL)",
        status: "FAIL",
        detail: err instanceof Error ? err.message : String(err),
      });
    } finally {
      await sql?.end({ timeout: 2 }).catch(() => undefined);
    }
  } else {
    results.push({
      name: "PostgreSQL (DATABASE_URL)",
      status: "SKIPPED",
      detail: "DATABASE_URL is still a placeholder",
    });
  }

  // 4. Blizzard Battle.net Forever API
  const hasBnet =
    isConfiguredValue(process.env.BNET_CLIENT_ID) &&
    isConfiguredValue(process.env.BNET_CLIENT_SECRET) &&
    isConfiguredValue(process.env.BNET_REDIRECT_URI);

  if (hasBnet) {
    try {
      const cfg = getBattleNetEnv();
      const client = createBattleNetClient({
        clientId: cfg.clientId,
        clientSecret: cfg.clientSecret,
        staticNamespaces: cfg.staticNamespaces,
      });
      const rulesets = await client.getRulesetIndex("us");
      const count = rulesets.rulesets?.length ?? 0;
      await client.getStaticItem("us", 6948); // Hearthstone item check on static-*-forever-us
      results.push({
        name: "Blizzard Battle.net Forever API",
        status: "PASS",
        detail: `OAuth OK; ${count} US rulesets & Hearthstone static item resolved`,
      });
    } catch (err) {
      results.push({
        name: "Blizzard Battle.net Forever API",
        status: "FAIL",
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  } else {
    results.push({
      name: "Blizzard Battle.net Forever API",
      status: "SKIPPED",
      detail: "BNET_CLIENT_ID / BNET_CLIENT_SECRET are still placeholders",
    });
  }

  console.log("=== Verification Results ===");
  let hasFailure = false;
  let hasSkipped = false;
  for (const r of results) {
    if (r.status === "FAIL") hasFailure = true;
    if (r.status === "SKIPPED") hasSkipped = true;
    console.log(`  [${r.status.padEnd(7)}] ${r.name}: ${r.detail}`);
  }

  if (hasFailure) {
    process.exit(1);
  }
  if (hasSkipped) {
    console.log("\nSome services were skipped because .env.local still has placeholders.");
  }
}

void main();
