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
  tx: Sql,
  fn: () => PromiseLike<unknown>,
  message: string,
): Promise<void> {
  let failed = false;
  await tx.unsafe("SAVEPOINT rls_expected_fail");
  try {
    await fn();
  } catch (err) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code ?? "")
        : "";
    // 42501 = insufficient_privilege / RLS WITH CHECK violation
    if (code === "42501" || err instanceof Error) {
      failed = true;
    }
  } finally {
    await tx.unsafe("ROLLBACK TO SAVEPOINT rls_expected_fail");
    await tx.unsafe("RELEASE SAVEPOINT rls_expected_fail");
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
      assertCondition(rlsTables.length >= 15, `Expected >= 15 public tables, found ${rlsTables.length}`);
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

      // Seed strictly owner-only v0.7.0 Account Vault tables for BOTH charPublicA (is_public=true) and charPrivateA
      await tx`
        INSERT INTO public.character_inventory_snapshots (
          user_id, character_id, snapshot_hash, captured_at,
          bags_total_slots, bags_used_slots, bank_total_slots, bank_used_slots
        )
        VALUES
          (${userA}::uuid, ${charPublicA}::uuid, ${"vault_pub_" + randomUUID()}, now(), 64, 18, 84, 30),
          (${userA}::uuid, ${charPrivateA}::uuid, ${"vault_priv_" + randomUUID()}, now(), 48, 12, 0, 0)
      `;

      await tx`
        INSERT INTO public.character_currencies (
          user_id, character_id, currency_id, name, quantity, captured_at
        )
        VALUES
          (${userA}::uuid, ${charPublicA}::uuid, 1901, 'Honor Points', 2400, now()),
          (${userA}::uuid, ${charPrivateA}::uuid, 1901, 'Honor Points', 800, now())
      `;

      await tx`
        INSERT INTO public.character_lockouts (
          user_id, character_id, instance_name, difficulty_name, reset_at, locked, captured_at
        )
        VALUES
          (${userA}::uuid, ${charPublicA}::uuid, 'Molten Core', '40 Player', now() + interval '2 days', true, now()),
          (${userA}::uuid, ${charPrivateA}::uuid, 'Zul''Gurub', '20 Player', now() + interval '1 day', true, now())
      `;

      await tx`
        INSERT INTO public.character_account_professions (
          user_id, character_id, profession_name, category, skill_points, max_skill_points, source, captured_at
        )
        VALUES
          (${userA}::uuid, ${charPublicA}::uuid, 'Blacksmithing', 'primary', 285, 300, 'addon', now()),
          (${userA}::uuid, ${charPrivateA}::uuid, 'Alchemy', 'primary', 210, 225, 'addon', now())
      `;

      await tx`
        INSERT INTO public.character_reputations (
          user_id, character_id, faction_key, faction_name, standing_id, standing_name, current_value, max_value, captured_at
        )
        VALUES
          (${userA}::uuid, ${charPublicA}::uuid, 'argent-dawn', 'Argent Dawn', 6, 'Honored', 4200, 12000, now()),
          (${userA}::uuid, ${charPrivateA}::uuid, 'thorium-brotherhood', 'Thorium Brotherhood', 5, 'Friendly', 1500, 6000, now())
      `;

      await tx`
        INSERT INTO public.compare_presets (
          user_id, name, character_ids, normalize_mode, show_cohort_median
        )
        VALUES (
          ${userA}::uuid,
          'RLS Preset A',
          ARRAY[${charPublicA}::uuid, ${charPrivateA}::uuid],
          'ruleset',
          true
        )
      `;

      await tx`
        INSERT INTO public.leaderboard_reports (
          character_id, reporter_user_id, reason, details
        )
        VALUES (
          ${charPublicA}::uuid,
          ${userB}::uuid,
          'other',
          'RLS verification report'
        )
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

        const anonInvCount = await queryMayFailOrBeEmpty(
          () => tx`SELECT id FROM public.character_inventory_snapshots WHERE user_id = ${userA}::uuid`,
        );
        const anonCurrCount = await queryMayFailOrBeEmpty(
          () => tx`SELECT id FROM public.character_currencies WHERE user_id = ${userA}::uuid`,
        );
        const anonLockCount = await queryMayFailOrBeEmpty(
          () => tx`SELECT id FROM public.character_lockouts WHERE user_id = ${userA}::uuid`,
        );
        const anonProfCount = await queryMayFailOrBeEmpty(
          () => tx`SELECT id FROM public.character_account_professions WHERE user_id = ${userA}::uuid`,
        );
        const anonRepCount = await queryMayFailOrBeEmpty(
          () => tx`SELECT id FROM public.character_reputations WHERE user_id = ${userA}::uuid`,
        );
        const anonPresetCount = await queryMayFailOrBeEmpty(
          () => tx`SELECT id FROM public.compare_presets WHERE user_id = ${userA}::uuid`,
        );
        const anonReportCount = await queryMayFailOrBeEmpty(
          () => tx`SELECT id FROM public.leaderboard_reports WHERE character_id = ${charPublicA}::uuid`,
        );
        assertCondition(
          anonInvCount === 0 &&
            anonCurrCount === 0 &&
            anonLockCount === 0 &&
            anonProfCount === 0 &&
            anonRepCount === 0 &&
            anonPresetCount === 0 &&
            anonReportCount === 0,
          "anon must read 0 rows from all Account Vault, compare_presets, & leaderboard_reports tables",
        );

        await expectPostgresRejected(
          tx,
          () => tx`
            INSERT INTO public.leaderboard_reports (character_id, reporter_user_id, reason)
            VALUES (${charPublicA}::uuid, ${userB}::uuid, 'other')
          `,
          "anon cannot insert leaderboard_reports",
        );

        await expectPostgresRejected(
          tx,
          () => tx`
            INSERT INTO public.compare_presets (user_id, name, character_ids)
            VALUES (${userA}::uuid, 'Anon Forged', ARRAY[${charPublicA}::uuid])
          `,
          "anon cannot insert compare_presets",
        );

        await expectPostgresRejected(
          tx,
          () => tx`
            INSERT INTO public.character_inventory_snapshots (
              user_id, character_id, snapshot_hash, captured_at
            )
            VALUES (${userA}::uuid, ${charPublicA}::uuid, ${"anon_forged_" + randomUUID()}, now())
          `,
          "anon cannot insert character_inventory_snapshots",
        );

        await expectPostgresRejected(
          tx,
          () => tx`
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
          tx,
          () => tx`
            INSERT INTO public.journey_events (character_id, event_hash, event_type, occurred_at, level)
            VALUES (${charPublicA}::uuid, ${"forged_" + randomUUID()}, 'LEVEL_UP', now(), 99)
          `,
          "userB cannot insert journey_events for userA character",
        );

        // userB must read 0 rows from userA's Account Vault tables even when charPublicA has is_public=true
        const otherInv = await tx`SELECT id FROM public.character_inventory_snapshots WHERE user_id = ${userA}::uuid`;
        const otherCurr = await tx`SELECT id FROM public.character_currencies WHERE user_id = ${userA}::uuid`;
        const otherLock = await tx`SELECT id FROM public.character_lockouts WHERE user_id = ${userA}::uuid`;
        const otherProf = await tx`SELECT id FROM public.character_account_professions WHERE user_id = ${userA}::uuid`;
        const otherRep = await tx`SELECT id FROM public.character_reputations WHERE user_id = ${userA}::uuid`;
        const otherPreset = await tx`SELECT id FROM public.compare_presets WHERE user_id = ${userA}::uuid`;
        assertCondition(
          otherInv.length === 0 &&
            otherCurr.length === 0 &&
            otherLock.length === 0 &&
            otherProf.length === 0 &&
            otherRep.length === 0 &&
            otherPreset.length === 0,
          "userB must never read userA Account Vault or compare_presets tables even for is_public=true characters",
        );

        await expectPostgresRejected(
          tx,
          () => tx`
            INSERT INTO public.compare_presets (user_id, name, character_ids)
            VALUES (${userA}::uuid, 'Cross-tenant Preset', ARRAY[${charPublicA}::uuid])
          `,
          "userB cannot insert compare_presets for userA",
        );

        const ownReportCountByB = await tx`SELECT id FROM public.leaderboard_reports WHERE reporter_user_id = ${userB}::uuid`;
        assertCondition(ownReportCountByB.length === 1, "userB must see own seeded leaderboard_report");

        const updateOtherVault = await tx`
          UPDATE public.character_currencies SET quantity = 999999 WHERE user_id = ${userA}::uuid RETURNING id
        `;
        const deleteOtherVault = await tx`
          DELETE FROM public.character_lockouts WHERE user_id = ${userA}::uuid RETURNING id
        `;
        assertCondition(
          updateOtherVault.length === 0 && deleteOtherVault.length === 0,
          "userB cannot update or delete userA Account Vault rows",
        );

        await expectPostgresRejected(
          tx,
          () => tx`
            INSERT INTO public.character_inventory_snapshots (
              user_id, character_id, snapshot_hash, captured_at
            )
            VALUES (${userB}::uuid, ${charPublicA}::uuid, ${"cross_tenant_" + randomUUID()}, now())
          `,
          "userB cannot insert vault snapshot referencing userA character",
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

        const ownInv = await tx`SELECT id FROM public.character_inventory_snapshots WHERE user_id = ${userA}::uuid`;
        const ownCurr = await tx`SELECT id FROM public.character_currencies WHERE user_id = ${userA}::uuid`;
        const ownLock = await tx`SELECT id FROM public.character_lockouts WHERE user_id = ${userA}::uuid`;
        const ownProf = await tx`SELECT id FROM public.character_account_professions WHERE user_id = ${userA}::uuid`;
        const ownRep = await tx`SELECT id FROM public.character_reputations WHERE user_id = ${userA}::uuid`;
        assertCondition(
          ownInv.length === 2 &&
            ownCurr.length === 2 &&
            ownLock.length === 2 &&
            ownProf.length === 2 &&
            ownRep.length === 2,
          "userA must see all own seeded Account Vault rows",
        );

        const insertedOwnVault = await tx`
          INSERT INTO public.character_inventory_snapshots (
            user_id, character_id, snapshot_hash, captured_at, bags_total_slots, bags_used_slots
          )
          VALUES (${userA}::uuid, ${charPrivateA}::uuid, ${"own_vault_" + randomUUID()}, now(), 56, 20)
          RETURNING id
        `;
        assertCondition(insertedOwnVault.length === 1, "userA can insert own vault snapshot");

        const deletedOwnVault = await tx`
          DELETE FROM public.character_inventory_snapshots WHERE id = ${insertedOwnVault[0]!.id}::uuid RETURNING id
        `;
        assertCondition(deletedOwnVault.length === 1, "userA can delete own vault snapshot");

        const ownPresets = await tx`SELECT id FROM public.compare_presets WHERE user_id = ${userA}::uuid`;
        assertCondition(ownPresets.length === 1, "userA must see own seeded compare_preset");

        const userBReportsVisibleToA = await tx`SELECT id FROM public.leaderboard_reports WHERE reporter_user_id = ${userB}::uuid`;
        assertCondition(userBReportsVisibleToA.length === 0, "userA must not read userB leaderboard_reports");

        // Verify imported_chronicles allows SELECT to authenticated but rejects INSERT/UPDATE/DELETE
        const readableImports = await tx`SELECT id FROM public.imported_chronicles LIMIT 1`;
        assertCondition(Array.isArray(readableImports), "authenticated can SELECT imported_chronicles");
        await expectPostgresRejected(
          tx,
          () => tx`
            INSERT INTO public.imported_chronicles (
              short_id, realm_slug, character_slug, character_name, class_file, race_file, faction, payload, payload_hash
            ) VALUES (
              ${"rls_" + randomUUID().slice(0, 8)}, 'us', 'test-hero', 'Test-Hero', 'WARRIOR', 'Human', 'Alliance', '{}'::jsonb, ${"hash_" + randomUUID()}
            )
          `,
          "authenticated must not INSERT directly into imported_chronicles",
        );
      });
      passedChecks.push("Owner CRUD verified for userA (with full transaction rollback)");

      // Verify anon can SELECT imported_chronicles and cannot INSERT/UPDATE/DELETE
      const seededImportId = await tx<{ id: string }[]>`
        INSERT INTO public.imported_chronicles (
          short_id, realm_slug, character_slug, character_name, class_file, race_file, faction, payload, payload_hash
        ) VALUES (
          ${"rls_" + randomUUID().slice(0, 8)}, 'us', 'anon-check', 'Anon-Check', 'MAGE', 'Human', 'Alliance', '{}'::jsonb, ${"anon_hash_" + randomUUID()}
        )
        RETURNING id
      `;
      await runAsRole(tx, "anon", null, async () => {
        const rows = await tx`SELECT id FROM public.imported_chronicles WHERE id = ${seededImportId[0]!.id}::uuid`;
        assertCondition(rows.length === 1, "anon must be able to SELECT public imported_chronicles");
        await expectPostgresRejected(
          tx,
          () => tx`
            INSERT INTO public.imported_chronicles (
              short_id, realm_slug, character_slug, character_name, class_file, race_file, faction, payload, payload_hash
            ) VALUES (
              ${"bad_" + randomUUID().slice(0, 8)}, 'us', 'bad-hero', 'Bad-Hero', 'WARRIOR', 'Human', 'Alliance', '{}'::jsonb, ${"bad_hash_" + randomUUID()}
            )
          `,
          "anon must not INSERT into imported_chronicles",
        );
        await expectPostgresRejected(
          tx,
          () => tx`DELETE FROM public.imported_chronicles WHERE id = ${seededImportId[0]!.id}::uuid`,
          "anon must not DELETE from imported_chronicles",
        );
      });
      passedChecks.push("imported_chronicles public SELECT + blocked anon/auth writes verified");

      // Verify keepsake_orders owner isolation + blocked anon/auth writes + stripe_webhook_events lockdown
      const seededOrder = await tx<{ id: string }[]>`
        INSERT INTO public.keepsake_orders (
          user_id, character_id, stripe_checkout_session_id, status, amount_cents, currency, poster_theme
        ) VALUES (
          ${userA}::uuid, ${charPrivateA}::uuid, ${"cs_rls_" + randomUUID()}, 'paid', 1200, 'usd', 'parchment'
        )
        RETURNING id
      `;
      await runAsRole(tx, "authenticated", userA, async () => {
        const ownOrders = await tx`SELECT id FROM public.keepsake_orders WHERE id = ${seededOrder[0]!.id}::uuid`;
        assertCondition(ownOrders.length === 1, "userA must see own keepsake_orders");
        await expectPostgresRejected(
          tx,
          () => tx`
            INSERT INTO public.keepsake_orders (
              user_id, character_id, stripe_checkout_session_id, status, amount_cents
            ) VALUES (
              ${userA}::uuid, ${charPrivateA}::uuid, ${"cs_bad_" + randomUUID()}, 'paid', 0
            )
          `,
          "authenticated must not INSERT keepsake_orders directly",
        );
        await expectPostgresRejected(
          tx,
          () => tx`SELECT event_id FROM public.stripe_webhook_events LIMIT 1`,
          "authenticated must not read stripe_webhook_events",
        );
      });
      await runAsRole(tx, "authenticated", userB, async () => {
        const otherOrders = await tx`SELECT id FROM public.keepsake_orders WHERE id = ${seededOrder[0]!.id}::uuid`;
        assertCondition(otherOrders.length === 0, "userB must not see userA keepsake_orders");
      });
      await runAsRole(tx, "anon", null, async () => {
        await expectPostgresRejected(
          tx,
          () => tx`SELECT id FROM public.keepsake_orders LIMIT 1`,
          "anon must not read keepsake_orders",
        );
        await expectPostgresRejected(
          tx,
          () => tx`SELECT event_id FROM public.stripe_webhook_events LIMIT 1`,
          "anon must not read stripe_webhook_events",
        );
      });
      passedChecks.push("keepsake_orders owner isolation + stripe_webhook_events lockdown verified");

      // Verify guild_museums, guild_museum_members, and guild_recap_logs RLS isolation
      const seededMuseum = await tx<{ id: string }[]>`
        INSERT INTO public.guild_museums (
          region, faction, guild_slug, guild_name, owner_user_id, plan_tier, discord_webhook_url_encrypted
        ) VALUES (
          'us', 'alliance', ${"rls-guild-" + randomUUID().slice(0, 8)}, 'RLS Guild', ${userA}::uuid, 'free', 'v1:enc'
        )
        RETURNING id
      `;
      const museumId = seededMuseum[0]!.id;
      await tx`
        INSERT INTO public.guild_museum_members (guild_museum_id, user_id, role)
        VALUES (${museumId}::uuid, ${userA}::uuid, 'gm')
      `;
      await tx`
        INSERT INTO public.guild_recap_logs (guild_museum_id, album_key, sent_by_user_id, status)
        VALUES (${museumId}::uuid, 'album-rls-1', ${userA}::uuid, 'sent')
      `;

      await runAsRole(tx, "authenticated", userA, async () => {
        const ownMuseums = await tx`SELECT id FROM public.guild_museums WHERE id = ${museumId}::uuid`;
        assertCondition(ownMuseums.length === 1, "GM userA must read own guild_museums");
        const ownMembers = await tx`SELECT id FROM public.guild_museum_members WHERE guild_museum_id = ${museumId}::uuid`;
        assertCondition(ownMembers.length === 1, "userA must read own guild_museum_members row");
        const ownLogs = await tx`SELECT id FROM public.guild_recap_logs WHERE guild_museum_id = ${museumId}::uuid`;
        assertCondition(ownLogs.length === 1, "GM userA must read own guild_recap_logs");
        await expectPostgresRejected(
          tx,
          () => tx`DELETE FROM public.guild_museums WHERE id = ${museumId}::uuid`,
          "authenticated must not DELETE directly from guild_museums",
        );
      });

      await runAsRole(tx, "authenticated", userB, async () => {
        const otherMuseums = await tx`SELECT id FROM public.guild_museums WHERE id = ${museumId}::uuid`;
        assertCondition(otherMuseums.length === 0, "userB must not read userA guild_museums");
        const otherLogs = await tx`SELECT id FROM public.guild_recap_logs WHERE guild_museum_id = ${museumId}::uuid`;
        assertCondition(otherLogs.length === 0, "userB must not read userA guild_recap_logs");
      });

      await runAsRole(tx, "anon", null, async () => {
        await expectPostgresRejected(
          tx,
          () => tx`SELECT id FROM public.guild_museums LIMIT 1`,
          "anon must not read guild_museums directly",
        );
        await expectPostgresRejected(
          tx,
          () => tx`SELECT id FROM public.guild_museum_members LIMIT 1`,
          "anon must not read guild_museum_members directly",
        );
        await expectPostgresRejected(
          tx,
          () => tx`SELECT id FROM public.guild_recap_logs LIMIT 1`,
          "anon must not read guild_recap_logs directly",
        );
      });
      passedChecks.push("guild_museums, guild_museum_members & guild_recap_logs RLS verified");

      throw new RollbackSentinel();
    });
  } catch (err) {
    if (!(err instanceof RollbackSentinel)) {
      console.error("[verify-rls] FAIL:", err instanceof Error ? err.stack ?? err.message : String(err));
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
