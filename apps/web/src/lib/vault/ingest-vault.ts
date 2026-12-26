import { and, desc, eq, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import {
  computeVaultSnapshotHash,
  type AccountVaultBatch,
  type Region,
  type VaultContainer,
  type VaultItem,
} from "@hearth-and-trail/shared";
import * as schema from "@/db/schema";
import { slugifyIdentifier } from "@/lib/community/slugs";
import { normalizeRulesetSlug } from "@/lib/sync/ingest-service";

export interface VaultInventoryInsertRow {
  userId: string;
  characterId: string;
  snapshotHash: string;
  capturedAt: Date;
  bagsTotalSlots: number;
  bagsUsedSlots: number;
  bankTotalSlots: number;
  bankUsedSlots: number;
  bankCapturedAt: Date | null;
  containers: VaultContainer[];
  items: VaultItem[];
  collections: Record<string, unknown>;
}

export interface VaultCurrencyInsertRow {
  userId: string;
  characterId: string;
  currencyId: number;
  name: string;
  quantity: number;
  maxQuantity: number | null;
  iconFileId: number | null;
  capturedAt: Date;
}

export interface VaultProfessionInsertRow {
  userId: string;
  characterId: string;
  professionName: string;
  category: "primary" | "secondary";
  skillPoints: number;
  maxSkillPoints: number;
  tierName: string | null;
  source: "addon" | "blizzard_api";
  capturedAt: Date;
}

export interface VaultReputationInsertRow {
  userId: string;
  characterId: string;
  factionKey: string;
  factionId: number | null;
  factionName: string;
  standingId: number;
  standingName: string;
  currentValue: number;
  maxValue: number;
  capturedAt: Date;
}

export interface VaultLockoutUpsertRow {
  userId: string;
  characterId: string;
  instanceName: string;
  instanceId: number | null;
  difficultyName: string;
  lockoutId: number | null;
  resetAt: Date;
  locked: boolean;
  extended: boolean;
  encounterProgress: number | null;
  totalEncounters: number | null;
  capturedAt: Date;
}

export interface VaultRecipeUpsertRow {
  userId: string;
  characterId: string;
  professionName: string;
  recipeId: number;
  itemId: number | null;
  recipeName: string;
  category: string | null;
  quality: number | null;
  capturedAt: Date;
}

export interface VaultAttunementUpsertRow {
  userId: string;
  characterId: string;
  attunementKey: string;
  label: string;
  completed: boolean;
  source: string | null;
  updatedAt: Date;
}

export interface VaultCollectionUpsertRow {
  userId: string;
  characterId: string;
  kind: "mount" | "pet" | "title";
  collectionId: number;
  name: string;
  iconFileId: number | null;
}

export interface VaultCharacterResolveInput {
  userId: string;
  region: Region;
  firstName: string;
  surname: string;
  slug: string;
  rulesetSlug: string;
  isHardcore: boolean;
  classFile: string;
  raceFile: string;
  faction: string;
}

export interface VaultIngestStore {
  ensureProfile(userId: string): Promise<void>;
  resolveOrCreateCharacter(input: VaultCharacterResolveInput): Promise<{ id: string }>;
  getLatestInventorySnapshot(characterId: string): Promise<{
    bankTotalSlots: number;
    bankUsedSlots: number;
    bankCapturedAt: Date | null;
    containers: VaultContainer[];
    items: VaultItem[];
  } | null>;
  insertInventorySnapshot(row: VaultInventoryInsertRow): Promise<{ inserted: boolean }>;
  getLatestCurrencies(
    characterId: string,
  ): Promise<Map<number, { quantity: number; maxQuantity: number | null }>>;
  insertCurrencies(rows: VaultCurrencyInsertRow[]): Promise<{ insertedCount: number }>;
  getLatestProfessions(
    characterId: string,
  ): Promise<Map<string, { skillPoints: number; maxSkillPoints: number; tierName: string | null }>>;
  insertProfessions(rows: VaultProfessionInsertRow[]): Promise<{ insertedCount: number }>;
  getLatestReputations(
    characterId: string,
  ): Promise<Map<string, { standingId: number; currentValue: number; maxValue: number }>>;
  insertReputations(rows: VaultReputationInsertRow[]): Promise<{ insertedCount: number }>;
  upsertLockouts(rows: VaultLockoutUpsertRow[]): Promise<{ upsertedCount: number }>;
  upsertRecipes?(rows: VaultRecipeUpsertRow[]): Promise<{ upsertedCount: number }>;
  upsertAttunements?(rows: VaultAttunementUpsertRow[]): Promise<{ upsertedCount: number }>;
  upsertCollections?(rows: VaultCollectionUpsertRow[]): Promise<{ upsertedCount: number }>;
}

export interface IngestVaultResult {
  status: "success";
  characterId: string;
  inventorySnapshotInserted: boolean;
  bankPreservedFromPrevious: boolean;
  currenciesInserted: number;
  professionsInserted: number;
  reputationsInserted: number;
  lockoutsUpserted: number;
  recipesUpserted?: number;
  attunementsUpserted?: number;
  collectionsUpserted?: number;
}

function makeFactionKey(name: string, factionId?: number): string {
  const slug = slugifyIdentifier(name, "");
  if (slug.length > 0) return slug;
  return factionId ? `faction-${factionId}` : "unknown";
}

function collectVaultItemIds(
  containers: VaultContainer[],
  items: VaultItem[],
): number[] {
  const ids = new Set<number>();
  for (const container of containers) {
    if (container.bagItemId && Number.isInteger(container.bagItemId) && container.bagItemId > 0) {
      ids.add(container.bagItemId);
    }
  }
  for (const item of items) {
    if (Number.isInteger(item.itemId) && item.itemId > 0) {
      ids.add(item.itemId);
    }
  }
  return Array.from(ids);
}

export function createDrizzleVaultIngestStore(
  db: PostgresJsDatabase<typeof schema>,
): VaultIngestStore {
  return {
    async ensureProfile(userId) {
      await db
        .insert(schema.profiles)
        .values({ id: userId })
        .onConflictDoNothing({ target: schema.profiles.id });
    },

    async resolveOrCreateCharacter(input) {
      await db
        .insert(schema.characters)
        .values({
          userId: input.userId,
          region: input.region,
          firstName: input.firstName,
          surname: input.surname,
          slug: input.slug,
          rulesetSlug: input.rulesetSlug,
          isHardcore: input.isHardcore,
          classFile: input.classFile,
          raceFile: input.raceFile,
          faction: input.faction,
          currentLevel: 1,
          currentMoneyCopper: 0,
          totalPlayedSeconds: 0,
          lastAddonSyncAt: new Date(),
        })
        .onConflictDoNothing({
          target: [schema.characters.userId, schema.characters.region, schema.characters.slug],
        });

      const [existing] = await db
        .select({ id: schema.characters.id })
        .from(schema.characters)
        .where(
          and(
            eq(schema.characters.userId, input.userId),
            eq(schema.characters.region, input.region),
            eq(schema.characters.slug, input.slug),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new Error(`Failed to resolve character ${input.region}:${input.slug}`);
      }
      return existing;
    },

    async getLatestInventorySnapshot(characterId) {
      const [row] = await db
        .select({
          bankTotalSlots: schema.characterInventorySnapshots.bankTotalSlots,
          bankUsedSlots: schema.characterInventorySnapshots.bankUsedSlots,
          bankCapturedAt: schema.characterInventorySnapshots.bankCapturedAt,
          containers: schema.characterInventorySnapshots.containers,
          items: schema.characterInventorySnapshots.items,
        })
        .from(schema.characterInventorySnapshots)
        .where(eq(schema.characterInventorySnapshots.characterId, characterId))
        .orderBy(desc(schema.characterInventorySnapshots.capturedAt))
        .limit(1);

      if (!row) return null;
      return {
        bankTotalSlots: row.bankTotalSlots,
        bankUsedSlots: row.bankUsedSlots,
        bankCapturedAt: row.bankCapturedAt,
        containers: (Array.isArray(row.containers) ? row.containers : []) as unknown as VaultContainer[],
        items: (Array.isArray(row.items) ? row.items : []) as unknown as VaultItem[],
      };
    },

    async insertInventorySnapshot(row) {
      const inserted = await db
        .insert(schema.characterInventorySnapshots)
        .values({
          userId: row.userId,
          characterId: row.characterId,
          snapshotHash: row.snapshotHash,
          capturedAt: row.capturedAt,
          bagsTotalSlots: row.bagsTotalSlots,
          bagsUsedSlots: row.bagsUsedSlots,
          bankTotalSlots: row.bankTotalSlots,
          bankUsedSlots: row.bankUsedSlots,
          bankCapturedAt: row.bankCapturedAt,
          containers: row.containers as unknown as Array<Record<string, unknown>>,
          items: row.items as unknown as Array<Record<string, unknown>>,
          collections: row.collections,
        })
        .onConflictDoNothing({
          target: [
            schema.characterInventorySnapshots.characterId,
            schema.characterInventorySnapshots.snapshotHash,
          ],
        })
        .returning({ id: schema.characterInventorySnapshots.id });

      return { inserted: inserted.length > 0 };
    },

    async getLatestCurrencies(characterId) {
      const rows = await db
        .select({
          currencyId: schema.characterCurrencies.currencyId,
          quantity: schema.characterCurrencies.quantity,
          maxQuantity: schema.characterCurrencies.maxQuantity,
        })
        .from(schema.characterCurrencies)
        .where(eq(schema.characterCurrencies.characterId, characterId))
        .orderBy(desc(schema.characterCurrencies.capturedAt));

      const map = new Map<number, { quantity: number; maxQuantity: number | null }>();
      for (const row of rows) {
        if (!map.has(row.currencyId)) {
          map.set(row.currencyId, {
            quantity: row.quantity,
            maxQuantity: row.maxQuantity,
          });
        }
      }
      return map;
    },

    async insertCurrencies(rows) {
      if (rows.length === 0) return { insertedCount: 0 };
      const inserted = await db
        .insert(schema.characterCurrencies)
        .values(rows)
        .onConflictDoNothing({
          target: [
            schema.characterCurrencies.characterId,
            schema.characterCurrencies.currencyId,
            schema.characterCurrencies.capturedAt,
          ],
        })
        .returning({ id: schema.characterCurrencies.id });

      return { insertedCount: inserted.length };
    },

    async getLatestProfessions(characterId) {
      const rows = await db
        .select({
          professionName: schema.characterAccountProfessions.professionName,
          skillPoints: schema.characterAccountProfessions.skillPoints,
          maxSkillPoints: schema.characterAccountProfessions.maxSkillPoints,
          tierName: schema.characterAccountProfessions.tierName,
        })
        .from(schema.characterAccountProfessions)
        .where(eq(schema.characterAccountProfessions.characterId, characterId))
        .orderBy(desc(schema.characterAccountProfessions.capturedAt));

      const map = new Map<
        string,
        { skillPoints: number; maxSkillPoints: number; tierName: string | null }
      >();
      for (const row of rows) {
        if (!map.has(row.professionName)) {
          map.set(row.professionName, {
            skillPoints: row.skillPoints,
            maxSkillPoints: row.maxSkillPoints,
            tierName: row.tierName,
          });
        }
      }
      return map;
    },

    async insertProfessions(rows) {
      if (rows.length === 0) return { insertedCount: 0 };
      const inserted = await db
        .insert(schema.characterAccountProfessions)
        .values(rows)
        .onConflictDoNothing({
          target: [
            schema.characterAccountProfessions.characterId,
            schema.characterAccountProfessions.professionName,
            schema.characterAccountProfessions.capturedAt,
          ],
        })
        .returning({ id: schema.characterAccountProfessions.id });

      return { insertedCount: inserted.length };
    },

    async getLatestReputations(characterId) {
      const rows = await db
        .select({
          factionKey: schema.characterReputations.factionKey,
          standingId: schema.characterReputations.standingId,
          currentValue: schema.characterReputations.currentValue,
          maxValue: schema.characterReputations.maxValue,
        })
        .from(schema.characterReputations)
        .where(eq(schema.characterReputations.characterId, characterId))
        .orderBy(desc(schema.characterReputations.capturedAt));

      const map = new Map<
        string,
        { standingId: number; currentValue: number; maxValue: number }
      >();
      for (const row of rows) {
        if (!map.has(row.factionKey)) {
          map.set(row.factionKey, {
            standingId: row.standingId,
            currentValue: row.currentValue,
            maxValue: row.maxValue,
          });
        }
      }
      return map;
    },

    async insertReputations(rows) {
      if (rows.length === 0) return { insertedCount: 0 };
      const inserted = await db
        .insert(schema.characterReputations)
        .values(rows)
        .onConflictDoNothing({
          target: [
            schema.characterReputations.characterId,
            schema.characterReputations.factionKey,
            schema.characterReputations.capturedAt,
          ],
        })
        .returning({ id: schema.characterReputations.id });

      return { insertedCount: inserted.length };
    },

    async upsertLockouts(rows) {
      let upsertedCount = 0;
      for (const row of rows) {
        await db
          .insert(schema.characterLockouts)
          .values(row)
          .onConflictDoUpdate({
            target: [
              schema.characterLockouts.characterId,
              schema.characterLockouts.instanceName,
              schema.characterLockouts.difficultyName,
              schema.characterLockouts.resetAt,
            ],
            set: {
              locked: row.locked,
              extended: row.extended,
              encounterProgress: row.encounterProgress,
              totalEncounters: row.totalEncounters,
              lockoutId: row.lockoutId,
              capturedAt: row.capturedAt,
            },
          });
        upsertedCount += 1;
      }
      return { upsertedCount };
    },

    async upsertRecipes(rows) {
      if (rows.length === 0) return { upsertedCount: 0 };
      let upsertedCount = 0;
      try {
        for (const row of rows) {
          await db
            .insert(schema.characterRecipes)
            .values(row)
            .onConflictDoUpdate({
              target: [
                schema.characterRecipes.characterId,
                schema.characterRecipes.professionName,
                schema.characterRecipes.recipeId,
              ],
              set: {
                itemId: row.itemId,
                recipeName: row.recipeName,
                category: row.category,
                quality: row.quality,
                capturedAt: row.capturedAt,
              },
            });
          upsertedCount += 1;
        }
      } catch {
        return { upsertedCount };
      }
      return { upsertedCount };
    },

    async upsertAttunements(rows) {
      if (rows.length === 0) return { upsertedCount: 0 };
      let upsertedCount = 0;
      try {
        for (const row of rows) {
          await db
            .insert(schema.characterAttunements)
            .values(row)
            .onConflictDoUpdate({
              target: [
                schema.characterAttunements.characterId,
                schema.characterAttunements.attunementKey,
              ],
              set: {
                label: row.label,
                completed: row.completed,
                source: row.source,
                updatedAt: row.updatedAt,
              },
            });
          upsertedCount += 1;
        }
      } catch {
        return { upsertedCount };
      }
      return { upsertedCount };
    },

    async upsertCollections(rows) {
      if (rows.length === 0) return { upsertedCount: 0 };
      let upsertedCount = 0;
      try {
        for (const row of rows) {
          await db
            .insert(schema.characterCollections)
            .values({
              userId: row.userId,
              characterId: row.characterId,
              kind: row.kind,
              collectionId: row.collectionId,
              name: row.name,
              iconFileId: row.iconFileId,
            })
            .onConflictDoUpdate({
              target: [
                schema.characterCollections.characterId,
                schema.characterCollections.kind,
                schema.characterCollections.collectionId,
              ],
              set: {
                name: row.name,
                iconFileId: sql`COALESCE(excluded.icon_file_id, ${schema.characterCollections.iconFileId})`,
              },
            });
          upsertedCount += 1;
        }
      } catch {
        return { upsertedCount };
      }
      return { upsertedCount };
    },
  };
}

/**
 * Ingests a validated owner-only `AccountVaultBatch` into dedicated strictly-RLS-isolated
 * Account Vault tables without touching `character_snapshots` or `journey_events`.
 */
export async function ingestAccountVaultPayload({
  store,
  userId,
  payload,
  hydrateItems,
}: {
  store: VaultIngestStore;
  userId: string;
  payload: AccountVaultBatch;
  hydrateItems?: (region: Region, itemIds: number[]) => Promise<unknown>;
}): Promise<IngestVaultResult> {
  await store.ensureProfile(userId);

  const rulesetSlug = normalizeRulesetSlug(payload.meta.ruleset);
  const isHardcore = Boolean(payload.meta.isHardcore || rulesetSlug === "hardcore");

  const character = await store.resolveOrCreateCharacter({
    userId,
    region: payload.meta.region,
    firstName: payload.meta.firstName,
    surname: payload.meta.surname,
    slug: payload.meta.slug.toLowerCase(),
    rulesetSlug,
    isHardcore,
    classFile: payload.meta.classFile,
    raceFile: payload.meta.raceFile,
    faction: payload.meta.faction,
  });

  const v = payload.vault;
  const capturedAt =
    v.capturedAt > 0 ? new Date(v.capturedAt * 1000) : new Date();

  let containers = [...v.containers];
  let items = [...v.items];
  let bankTotalSlots = v.bankTotalSlots;
  let bankUsedSlots = v.bankUsedSlots;
  let bankCapturedAt: Date | null =
    v.bankCapturedAt && v.bankCapturedAt > 0 ? new Date(v.bankCapturedAt * 1000) : null;
  let bankPreservedFromPrevious = false;

  const incomingHasBank =
    bankTotalSlots > 0 ||
    bankCapturedAt !== null ||
    containers.some((c) => c.scope === "bank") ||
    items.some((i) => i.container === "bank");

  if (!incomingHasBank) {
    const previous = await store.getLatestInventorySnapshot(character.id);
    if (
      previous &&
      (previous.bankTotalSlots > 0 ||
        previous.bankCapturedAt !== null ||
        previous.items.some((i) => i.container === "bank"))
    ) {
      bankPreservedFromPrevious = true;
      bankTotalSlots = previous.bankTotalSlots;
      bankUsedSlots = previous.bankUsedSlots;
      bankCapturedAt = previous.bankCapturedAt;
      containers = [
        ...containers.filter((c) => c.scope !== "bank"),
        ...previous.containers.filter((c) => c.scope === "bank"),
      ];
      items = [
        ...items.filter((i) => i.container !== "bank"),
        ...previous.items.filter((i) => i.container === "bank"),
      ];
    }
  }

  const snapshotHash = computeVaultSnapshotHash({
    characterKey: payload.characterKey,
    bagsTotalSlots: v.bagsTotalSlots,
    bagsUsedSlots: v.bagsUsedSlots,
    bankTotalSlots,
    bankUsedSlots,
    bankCapturedAt: bankCapturedAt ? Math.floor(bankCapturedAt.getTime() / 1000) : null,
    containers,
    items,
    collections: v.collections ?? {},
  });

  const { inserted: inventorySnapshotInserted } = await store.insertInventorySnapshot({
    userId,
    characterId: character.id,
    snapshotHash,
    capturedAt,
    bagsTotalSlots: v.bagsTotalSlots,
    bagsUsedSlots: v.bagsUsedSlots,
    bankTotalSlots,
    bankUsedSlots,
    bankCapturedAt,
    containers,
    items,
    collections: (v.collections ?? {}) as Record<string, unknown>,
  });

  // Currencies (append only when new or changed)
  const latestCurrencies = await store.getLatestCurrencies(character.id);
  const currencyRows: VaultCurrencyInsertRow[] = [];
  for (const c of v.currencies) {
    const prev = latestCurrencies.get(c.currencyId);
    const maxQty = c.maxQuantity ?? null;
    if (!prev || prev.quantity !== c.quantity || prev.maxQuantity !== maxQty) {
      currencyRows.push({
        userId,
        characterId: character.id,
        currencyId: c.currencyId,
        name: c.name,
        quantity: c.quantity,
        maxQuantity: maxQty,
        iconFileId: c.iconFileId ?? null,
        capturedAt,
      });
    }
  }
  const { insertedCount: currenciesInserted } = await store.insertCurrencies(currencyRows);

  // Professions (append only when new or skill changed)
  const latestProfessions = await store.getLatestProfessions(character.id);
  const professionRows: VaultProfessionInsertRow[] = [];
  for (const prof of v.professions) {
    const prev = latestProfessions.get(prof.name);
    const tierName = prof.tierName ?? null;
    if (
      !prev ||
      prev.skillPoints !== prof.skillPoints ||
      prev.maxSkillPoints !== prof.maxSkillPoints ||
      prev.tierName !== tierName
    ) {
      professionRows.push({
        userId,
        characterId: character.id,
        professionName: prof.name,
        category: prof.category,
        skillPoints: prof.skillPoints,
        maxSkillPoints: prof.maxSkillPoints,
        tierName,
        source: "addon",
        capturedAt,
      });
    }
  }
  const { insertedCount: professionsInserted } = await store.insertProfessions(professionRows);

  // Reputations (append only when new or standing/progress changed)
  const latestReputations = await store.getLatestReputations(character.id);
  const reputationRows: VaultReputationInsertRow[] = [];
  for (const rep of v.reputations) {
    const factionKey = rep.factionKey ?? makeFactionKey(rep.name, rep.factionId);
    const prev = latestReputations.get(factionKey);
    if (
      !prev ||
      prev.standingId !== rep.standingId ||
      prev.currentValue !== rep.currentValue ||
      prev.maxValue !== rep.maxValue
    ) {
      reputationRows.push({
        userId,
        characterId: character.id,
        factionKey,
        factionId: rep.factionId ?? null,
        factionName: rep.name,
        standingId: rep.standingId,
        standingName: rep.standingName,
        currentValue: rep.currentValue,
        maxValue: rep.maxValue,
        capturedAt,
      });
    }
  }
  const { insertedCount: reputationsInserted } = await store.insertReputations(reputationRows);

  // Lockouts (upsert per reset window)
  const lockoutRows: VaultLockoutUpsertRow[] = v.lockouts.map((lock) => ({
    userId,
    characterId: character.id,
    instanceName: lock.instanceName,
    instanceId: lock.instanceId ?? null,
    difficultyName: lock.difficultyName ?? "Normal",
    lockoutId: lock.lockoutId ?? null,
    resetAt: new Date(lock.resetAt * 1000),
    locked: lock.locked,
    extended: lock.extended,
    encounterProgress: lock.encounterProgress ?? null,
    totalEncounters: lock.totalEncounters ?? null,
    capturedAt,
  }));
  const { upsertedCount: lockoutsUpserted } = await store.upsertLockouts(lockoutRows);

  // Wave 4B: Recipes & Raid Attunements
  let recipesUpserted = 0;
  if (v.recipes && v.recipes.length > 0 && store.upsertRecipes) {
    const recipeRows: VaultRecipeUpsertRow[] = v.recipes.map((r) => ({
      userId,
      characterId: character.id,
      professionName: r.profession,
      recipeId: r.recipeId,
      itemId: r.itemId ?? null,
      recipeName: r.name,
      category: r.category ?? null,
      quality: r.quality ?? null,
      capturedAt,
    }));
    const res = await store.upsertRecipes(recipeRows);
    recipesUpserted = res.upsertedCount;
  }

  let attunementsUpserted = 0;
  if (v.attunements && v.attunements.length > 0 && store.upsertAttunements) {
    const attRows: VaultAttunementUpsertRow[] = v.attunements.map((a) => ({
      userId,
      characterId: character.id,
      attunementKey: a.key,
      label: a.label,
      completed: a.completed,
      source: a.source ?? null,
      updatedAt: capturedAt,
    }));
    const res = await store.upsertAttunements(attRows);
    attunementsUpserted = res.upsertedCount;
  }

  let collectionsUpserted = 0;
  if (v.collections && store.upsertCollections) {
    const colRows: VaultCollectionUpsertRow[] = [];
    for (const m of v.collections.mounts ?? []) {
      colRows.push({
        userId,
        characterId: character.id,
        kind: "mount",
        collectionId: m.id,
        name: m.name,
        iconFileId: m.iconFileId ?? null,
      });
    }
    for (const p of v.collections.pets ?? []) {
      colRows.push({
        userId,
        characterId: character.id,
        kind: "pet",
        collectionId: p.id,
        name: p.name,
        iconFileId: p.iconFileId ?? null,
      });
    }
    for (const t of v.collections.titles ?? []) {
      colRows.push({
        userId,
        characterId: character.id,
        kind: "title",
        collectionId: t.id,
        name: t.name,
        iconFileId: t.iconFileId ?? null,
      });
    }
    if (colRows.length > 0) {
      const res = await store.upsertCollections(colRows);
      collectionsUpserted = res.upsertedCount;
    }
  }

  if (hydrateItems) {
    const itemIds = collectVaultItemIds(containers, items);
    if (itemIds.length > 0) {
      await hydrateItems(payload.meta.region, itemIds.slice(0, 40)).catch(() => undefined);
    }
  }

  return {
    status: "success",
    characterId: character.id,
    inventorySnapshotInserted,
    bankPreservedFromPrevious,
    currenciesInserted,
    professionsInserted,
    reputationsInserted,
    lockoutsUpserted,
    recipesUpserted,
    attunementsUpserted,
    collectionsUpserted,
  };
}
