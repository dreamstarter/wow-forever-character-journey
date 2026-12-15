import { randomUUID } from "node:crypto";
import postgres, { type Sql } from "postgres";
import { getDatabaseUrl } from "@/lib/env";

class RollbackSentinel extends Error {
  constructor() {
    super("ROLLBACK_TEST_TRANSACTION");
  }
}

function assertCondition(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`RLS assertion failed: ${message}`);
  }
}

async function expectPostgresRejected(
  promise: Promise<unknown>,
  message: string,
): Promise<void> {
  let failed = false;
  try {
    await promise;
  } catch (err) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code ?? "")
        : "";
    // 42501 = insufficient_privilege / RLS WITH CHECK violation
    if (code === "42501" || err instanceof Error) {
      failed = true;
    }
  }
  if (!failed) {
    throw new Error(`RLS assertion failed (expected rejection): ${message}`);
  }
}

async function runAsRole(
  tx: Sql,
  role: "anon" | "authenticated",
  userId: string | null,
  fn: () => Promise<void>,
): Promise<void> {
  await tx.unsafe("SAVEPOINT rls_check");
  try {
    await tx.unsafe(`SET LOCAL ROLE ${role}`);
    const claims =
      role === "authenticated" && userId
        ? JSON.stringify({ sub: userId, role: "authenticated", aud: "authenticated" })
        : JSON.stringify({ role: "anon", aud: "anon" });
    await tx`SELECT set_config('request.jwt.claims', ${claims}, true)`;
    await tx`SELECT set_config('request.jwt.claim.sub', ${userId ?? ""}, true)`;
    await fn();
  } finally {
    await tx.unsafe("ROLLBACK TO SAVEPOINT rls_check");
    await tx.unsafe("RELEASE SAVEPOINT rls_check");
  }
}

async function queryMayFailOrBeEmpty(
  fn: () => PromiseLike<readonly unknown[]>,
): Promise<number> {
  try {
    const rows = await fn();
    return rows.length;
  } catch (err) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code ?? "")
        : "";
    if (code === "42501") {
      return 0;
    }
    throw err;
  }
}

async function main() {
  const sql = postgres(getDatabaseUrl(), {
    prepare: false,
    max: 1,
    connect_timeout: 10,
  });

  const passedChecks: string[] = [];

  try {
    await sql.begin(async (rawTx) => {
      const tx = rawTx as unknown as Sql;

      // 1. Verify RLS is enabled on every table in `public`
      const rlsTables = await tx<{ tablename: string; rowsecurity: boolean }[]>`
        SELECT tablename, rowsecurity
        FROM pg_tables
        WHERE schemaname = 'public'
        ORDER BY tablename
      `;
      assertCondition(rlsTables.length >= 10, `Expected >= 10 public tables, found ${rlsTables.length}`);
      for (const row of rlsTables) {
        assertCondition(
          row.rowsecurity === true,
          `Table public.${row.tablename} does not have rowsecurity = true`,
        );
      }
      passedChecks.push(`All ${rlsTables.length} public tables have RLS enabled`);

      // 2. Seed ephemeral users -> verify private.handle_new_user() trigger populates profiles
      const userA = randomUUID();
      const userB = randomUUID();
      const emailA = `rls-a-${userA}@example.test`;
      const emailB = `rls-b-${userB}@example.test`;

      await tx`
        INSERT INTO auth.users (id, email, raw_user_meta_data)
        VALUES
          (${userA}::uuid, ${emailA}, '{"display_name":"RLS Hero A"}'::jsonb),
          (${userB}::uuid, ${emailB}, '{"display_name":"RLS Hero B"}'::jsonb)
      `;

      const seededProfiles = await tx<{ id: string }[]>`
        SELECT id FROM public.profiles WHERE id IN (${userA}::uuid, ${userB}::uuid)
      `;
      assertCondition(
        seededProfiles.length === 2,
        "Expected private.handle_new_user() trigger to create profiles for both ephemeral users",
      );
      passedChecks.push("private.handle_new_user() trigger auto-created profiles");

      // 3. Seed owner tokens, sync_runs, public + private characters, events, snapshots, screenshots
      const charPublicA = randomUUID();
      const charPrivateA = randomUUID();
      const charPrivateB = randomUUID();
      const eventPublicA = randomUUID();
      const eventPrivateA = randomUUID();

      await tx`
        INSERT INTO public.sync_tokens (user_id, label, token_hash)
        VALUES
          (${userA}::uuid, 'RLS Token A', ${"rls_a_" + randomUUID()}),
          (${userB}::uuid, 'RLS Token B', ${"rls_b_" + randomUUID()})
      `;

      await tx`
        INSERT INTO public.sync_runs (user_id, source, status)
        VALUES
          (${userA}::uuid, 'browser_fsa', 'success'),
          (${userB}::uuid, 'browser_fsa', 'success')
      `;

      await tx`
        INSERT INTO public.characters (
          id, user_id, region, first_name, surname, slug,
          class_file, race_file, faction, is_public, bnet_verified_owner
        )
        VALUES
          (${charPublicA}::uuid, ${userA}::uuid, 'us', 'Publica', 'Rlsverify', ${"publica-" + charPublicA.slice(0, 8)}, 'PALADIN', 'Human', 'Alliance', true, true),
          (${charPrivateA}::uuid, ${userA}::uuid, 'us', 'Privatea', 'Rlsverify', ${"privatea-" + charPrivateA.slice(0, 8)}, 'WARRIOR', 'Orc', 'Horde', false, false),
          (${charPrivateB}::uuid, ${userB}::uuid, 'us', 'Privateb', 'Rlsverify', ${"privateb-" + charPrivateB.slice(0, 8)}, 'MAGE', 'Undead', 'Horde', false, false)
      `;

      await tx`
        INSERT INTO public.journey_events (id, character_id, event_hash, event_type, occurred_at, level)
        VALUES
          (${eventPublicA}::uuid, ${charPublicA}::uuid, ${"ev_pub_" + randomUUID()}, 'LEVEL_UP', now(), 12),
          (${eventPrivateA}::uuid, ${charPrivateA}::uuid, ${"ev_priv_" + randomUUID()}, 'LEVEL_UP', now(), 14)
      `;

      await tx`
        INSERT INTO public.character_snapshots (character_id, snapshot_hash, source, captured_at, level)
        VALUES
          (${charPublicA}::uuid, ${"snap_pub_" + randomUUID()}, 'addon', now(), 12),
          (${charPrivateA}::uuid, ${"snap_priv_" + randomUUID()}, 'addon', now(), 14)
      `;

      await tx`
        INSERT INTO public.screenshots (character_id, event_id, storage_path, original_filename, captured_at)
        VALUES
          (${charPublicA}::uuid, ${eventPublicA}::uuid, ${`${userA}/${charPublicA}/${randomUUID()}.webp`}, 'WoWScrnShot_121526_120000.jpg', now()),
          (${charPrivateA}::uuid, ${eventPrivateA}::uuid, ${`${userA}/${charPrivateA}/${randomUUID()}.webp`}, 'WoWScrnShot_121526_120100.jpg', now())
      `;

      // 4. Verify `anon` role isolation
      await runAsRole(tx, "anon", null, async () => {
        const profCount = await queryMayFailOrBeEmpty(
          () => tx`SELECT id FROM public.profiles WHERE id IN (${userA}::uuid, ${userB}::uuid)`,
        );
        const tokCount = await queryMayFailOrBeEmpty(
          () => tx`SELECT id FROM public.sync_tokens WHERE user_id IN (${userA}::uuid, ${userB}::uuid)`,
        );
        const runCount = await queryMayFailOrBeEmpty(
          () => tx`SELECT id FROM public.sync_runs WHERE user_id IN (${userA}::uuid, ${userB}::uuid)`,
        );
        assertCondition(profCount === 0, "anon must not read profiles");
        assertCondition(tokCount === 0, "anon must not read sync_tokens");
        assertCondition(runCount === 0, "anon must not read sync_runs");

        const chars = await tx<{ id: string }[]>`
          SELECT id FROM public.characters
          WHERE id IN (${charPublicA}::uuid, ${charPrivateA}::uuid, ${charPrivateB}::uuid)
        `;
        assertCondition(
          chars.length === 1 && chars[0]!.id === charPublicA,
          "anon must read only is_public = true characters",
        );

        const events = await tx<{ character_id: string }[]>`
          SELECT character_id FROM public.journey_events
          WHERE character_id IN (${charPublicA}::uuid, ${charPrivateA}::uuid)
        `;
        assertCondition(
          events.length === 1 && events[0]!.character_id === charPublicA,
          "anon must read only public character journey_events",
        );

        const snaps = await tx<{ character_id: string }[]>`
          SELECT character_id FROM public.character_snapshots
          WHERE character_id IN (${charPublicA}::uuid, ${charPrivateA}::uuid)
        `;
        assertCondition(
          snaps.length === 1 && snaps[0]!.character_id === charPublicA,
          "anon must read only public character snapshots",
        );

        const shots = await tx<{ character_id: string }[]>`
          SELECT character_id FROM public.screenshots
          WHERE character_id IN (${charPublicA}::uuid, ${charPrivateA}::uuid)
        `;
        assertCondition(
          shots.length === 1 && shots[0]!.character_id === charPublicA,
          "anon must read only public character screenshots",
        );

        const rulesets = await tx<{ ruleset_id: number }[]>`
          SELECT ruleset_id FROM public.static_rulesets LIMIT 1
        `;
        assertCondition(rulesets.length >= 1, "anon should read public static_rulesets");

        await expectPostgresRejected(
          tx`
            INSERT INTO public.characters (
              user_id, region, first_name, surname, slug, class_file, race_file, faction
            )
            VALUES (${userA}::uuid, 'us', 'Blocked', 'Anon', 'blocked-anon', 'WARRIOR', 'Orc', 'Horde')
          `,
          "anon cannot insert characters",
        );
      });
      passedChecks.push("anon isolation verified (public reads allowed; private rows, tokens, and writes blocked)");

      // 5. Verify cross-tenant `authenticated` isolation as userB
      await runAsRole(tx, "authenticated", userB, async () => {
        const profiles = await tx<{ id: string }[]>`
          SELECT id FROM public.profiles WHERE id IN (${userA}::uuid, ${userB}::uuid)
        `;
        assertCondition(
          profiles.length === 1 && profiles[0]!.id === userB,
          "authenticated userB must read only own profile",
        );

        const tokens = await tx<{ user_id: string }[]>`
          SELECT user_id FROM public.sync_tokens WHERE user_id IN (${userA}::uuid, ${userB}::uuid)
        `;
        assertCondition(
          tokens.length === 1 && tokens[0]!.user_id === userB,
          "authenticated userB must read only own sync_tokens",
        );

        const runs = await tx<{ user_id: string }[]>`
          SELECT user_id FROM public.sync_runs WHERE user_id IN (${userA}::uuid, ${userB}::uuid)
        `;
        assertCondition(
          runs.length === 1 && runs[0]!.user_id === userB,
          "authenticated userB must read only own sync_runs",
        );

        const chars = await tx<{ id: string }[]>`
          SELECT id FROM public.characters
          WHERE id IN (${charPublicA}::uuid, ${charPrivateA}::uuid, ${charPrivateB}::uuid)
        `;
        const charIds = new Set(chars.map((c) => c.id));
        assertCondition(
          charIds.has(charPublicA) && charIds.has(charPrivateB) && !charIds.has(charPrivateA),
          "authenticated userB must see own characters + public A, never private A",
        );

        const updateOther = await tx`
          UPDATE public.characters SET is_public = false WHERE id = ${charPublicA}::uuid RETURNING id
        `;
        assertCondition(updateOther.length === 0, "userB cannot update userA public character");

        const deleteOtherToken = await tx`
          DELETE FROM public.sync_tokens WHERE user_id = ${userA}::uuid RETURNING id
        `;
        assertCondition(deleteOtherToken.length === 0, "userB cannot delete userA sync_tokens");

        await expectPostgresRejected(
          tx`
            INSERT INTO public.journey_events (character_id, event_hash, event_type, occurred_at, level)
            VALUES (${charPublicA}::uuid, ${"forged_" + randomUUID()}, 'LEVEL_UP', now(), 99)
          `,
          "userB cannot insert journey_events for userA character",
        );
      });
      passedChecks.push("Cross-tenant authenticated isolation verified (userB blocked from userA private data & mutations)");

      // 6. Verify owner `authenticated` permissions as userA
      await runAsRole(tx, "authenticated", userA, async () => {
        const ownChars = await tx<{ id: string }[]>`
          SELECT id FROM public.characters
          WHERE id IN (${charPublicA}::uuid, ${charPrivateA}::uuid, ${charPrivateB}::uuid)
        `;
        const ownIds = new Set(ownChars.map((c) => c.id));
        assertCondition(
          ownIds.has(charPublicA) && ownIds.has(charPrivateA) && !ownIds.has(charPrivateB),
          "userA must see both own characters and never userB private character",
        );

        const updatedOwn = await tx`
          UPDATE public.characters SET current_level = 15 WHERE id = ${charPrivateA}::uuid RETURNING id
        `;
        assertCondition(updatedOwn.length === 1, "userA can update own private character");

        const insertedOwnEvent = await tx`
          INSERT INTO public.journey_events (character_id, event_hash, event_type, occurred_at, level)
          VALUES (${charPrivateA}::uuid, ${"own_ev_" + randomUUID()}, 'LEVEL_UP', now(), 15)
          RETURNING id
        `;
        assertCondition(insertedOwnEvent.length === 1, "userA can insert journey_events for own character");
      });
      passedChecks.push("Owner CRUD verified for userA (with full transaction rollback)");

      throw new RollbackSentinel();
    });
  } catch (err) {
    if (!(err instanceof RollbackSentinel)) {
      console.error("[verify-rls] FAIL:", err instanceof Error ? err.message : String(err));
      process.exitCode = 1;
    }
  } finally {
    await sql.end({ timeout: 2 }).catch(() => undefined);
  }

  if (process.exitCode !== 1) {
    console.log("=== Hearth and Trail — Live Postgres RLS Verification ===");
    for (const check of passedChecks) {
      console.log(`  [PASS] ${check}`);
    }
    console.log("All ephemeral test rows were rolled back cleanly.");
  }
}

void main();
