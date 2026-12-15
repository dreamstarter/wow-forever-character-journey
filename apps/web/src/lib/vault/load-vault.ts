import { asc, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { extractCharacterSheetSummary } from "@/lib/chronicle/character-sheet";
import type { ChronicleSnapshotDto, StaticItemDto } from "@/lib/chronicle/types";
import { getChronicleSharePath } from "@/lib/format/wow";
import type {
  AccountVaultPayload,
  VaultCharacterSummaryDto,
  VaultContainerDto,
  VaultCurrencyPointDto,
  VaultItemRecordDto,
  VaultLockoutDto,
  VaultProfessionPointDto,
  VaultReputationEntryDto,
} from "./types";

function asNumberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asStringOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function parseSnapshotRowDto(
  row: typeof schema.characterSnapshots.$inferSelect,
): ChronicleSnapshotDto {
  return {
    id: row.id,
    source: row.source === "blizzard_api" ? "blizzard_api" : "addon",
    reason: row.reason,
    capturedAt: row.capturedAt.toISOString(),
    level: row.level,
    playedSeconds: row.playedSeconds,
    moneyCopper: row.moneyCopper,
    mapId: row.mapId,
    coordX: row.coordX ? Number(row.coordX) : null,
    coordY: row.coordY ? Number(row.coordY) : null,
    zoneName: row.zoneName,
    instanceId: row.instanceId,
    instanceName: row.instanceName,
    equipment: (row.equipment ?? {}) as unknown as ChronicleSnapshotDto["equipment"],
    talents: (row.talents ?? {}) as ChronicleSnapshotDto["talents"],
    stats: row.stats ?? {},
    bnetExtras: row.bnetExtras ?? {},
  };
}

function parseContainers(raw: unknown): VaultContainerDto[] {
  if (!Array.isArray(raw)) return [];
  const list: VaultContainerDto[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const r = entry as Record<string, unknown>;
    const scope = r.scope === "bank" ? "bank" : "bags";
    const bagId = asNumberOrNull(r.bagId);
    const name = asStringOrNull(r.name);
    const totalSlots = asNumberOrNull(r.totalSlots);
    const usedSlots = asNumberOrNull(r.usedSlots);
    if (bagId === null || !name || totalSlots === null || usedSlots === null) continue;
    list.push({
      scope,
      bagId,
      name,
      totalSlots,
      usedSlots,
      bagItemId: asNumberOrNull(r.bagItemId),
    });
  }
  return list;
}

function parseVaultItems(raw: unknown): VaultItemRecordDto[] {
  if (!Array.isArray(raw)) return [];
  const list: VaultItemRecordDto[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const r = entry as Record<string, unknown>;
    const container = r.container === "bank" ? "bank" : "bags";
    const bagId = asNumberOrNull(r.bagId);
    const slotId = asNumberOrNull(r.slotId);
    const itemId = asNumberOrNull(r.itemId);
    if (slotId === null || itemId === null || itemId <= 0) continue;
    list.push({
      container,
      bagId,
      slotId,
      itemId,
      count: Math.max(1, Math.round(asNumberOrNull(r.count) ?? 1)),
      name: asStringOrNull(r.name),
      quality:
        typeof r.quality === "number" || typeof r.quality === "string" ? r.quality : null,
      itemLevel: asNumberOrNull(r.itemLevel),
      isBound: r.isBound === true,
    });
  }
  return list;
}

/**
 * Loads strictly owner-only Account Vault telemetry across all owned characters
 * for `userId`. Never touches public discovery or anonymous visitors.
 */
export async function loadAccountVault(userId: string): Promise<AccountVaultPayload> {
  const db = getDb();

  const characterRows = await db
    .select()
    .from(schema.characters)
    .where(eq(schema.characters.userId, userId))
    .orderBy(
      desc(schema.characters.currentLevel),
      desc(schema.characters.lastAddonSyncAt),
    );

  if (characterRows.length === 0) {
    return {
      generatedAt: new Date().toISOString(),
      totals: {
        characterCount: 0,
        vaultSyncedCount: 0,
        totalGoldCopper: 0,
        totalTrackedItems: 0,
        bagsTotalSlots: 0,
        bagsFreeSlots: 0,
        bankTotalSlots: 0,
        bankFreeSlots: 0,
        activeLockoutsCount: 0,
        maxMountsCount: null,
        maxPetsCount: null,
      },
      characters: [],
      staticItems: {},
    };
  }

  const charIds = characterRows.map((c) => c.id);

  const [
    inventoryRows,
    snapshotRows,
    lockoutRows,
    currencyRows,
    professionRows,
    reputationRows,
  ] = await Promise.all([
    db
      .select()
      .from(schema.characterInventorySnapshots)
      .where(eq(schema.characterInventorySnapshots.userId, userId))
      .orderBy(desc(schema.characterInventorySnapshots.capturedAt)),
    db
      .select()
      .from(schema.characterSnapshots)
      .where(inArray(schema.characterSnapshots.characterId, charIds))
      .orderBy(desc(schema.characterSnapshots.capturedAt)),
    db
      .select()
      .from(schema.characterLockouts)
      .where(eq(schema.characterLockouts.userId, userId))
      .orderBy(asc(schema.characterLockouts.resetAt)),
    db
      .select()
      .from(schema.characterCurrencies)
      .where(eq(schema.characterCurrencies.userId, userId))
      .orderBy(asc(schema.characterCurrencies.capturedAt)),
    db
      .select()
      .from(schema.characterAccountProfessions)
      .where(eq(schema.characterAccountProfessions.userId, userId))
      .orderBy(asc(schema.characterAccountProfessions.capturedAt)),
    db
      .select()
      .from(schema.characterReputations)
      .where(eq(schema.characterReputations.userId, userId))
      .orderBy(asc(schema.characterReputations.capturedAt)),
  ]);

  const latestInventoryByChar = new Map<
    string,
    typeof schema.characterInventorySnapshots.$inferSelect
  >();
  for (const row of inventoryRows) {
    if (!latestInventoryByChar.has(row.characterId)) {
      latestInventoryByChar.set(row.characterId, row);
    }
  }

  const latestGearByChar = new Map<string, ChronicleSnapshotDto>();
  const latestArmoryByChar = new Map<string, ChronicleSnapshotDto>();
  for (const row of snapshotRows) {
    const dto = parseSnapshotRowDto(row);
    if (!latestGearByChar.has(row.characterId) && Object.keys(dto.equipment).length > 0) {
      latestGearByChar.set(row.characterId, dto);
    }
    if (!latestArmoryByChar.has(row.characterId) && row.source === "blizzard_api") {
      latestArmoryByChar.set(row.characterId, dto);
    }
  }

  const nowMs = Date.now();
  const lockoutsByChar = new Map<string, VaultLockoutDto[]>();
  for (const row of lockoutRows) {
    if (row.resetAt.getTime() <= nowMs) continue;
    const list = lockoutsByChar.get(row.characterId) ?? [];
    list.push({
      id: row.id,
      instanceName: row.instanceName,
      instanceId: row.instanceId,
      difficultyName: row.difficultyName,
      lockoutId: row.lockoutId,
      resetAt: row.resetAt.toISOString(),
      locked: row.locked,
      extended: row.extended,
      encounterProgress: row.encounterProgress,
      totalEncounters: row.totalEncounters,
      capturedAt: row.capturedAt.toISOString(),
    });
    lockoutsByChar.set(row.characterId, list);
  }

  const currencyHistoryByChar = new Map<string, VaultCurrencyPointDto[]>();
  for (const row of currencyRows) {
    const list = currencyHistoryByChar.get(row.characterId) ?? [];
    list.push({
      currencyId: row.currencyId,
      name: row.name,
      quantity: row.quantity,
      maxQuantity: row.maxQuantity,
      iconFileId: row.iconFileId,
      capturedAt: row.capturedAt.toISOString(),
    });
    currencyHistoryByChar.set(row.characterId, list);
  }

  const professionHistoryByChar = new Map<string, VaultProfessionPointDto[]>();
  for (const row of professionRows) {
    const list = professionHistoryByChar.get(row.characterId) ?? [];
    list.push({
      professionName: row.professionName,
      category: row.category === "secondary" ? "secondary" : "primary",
      skillPoints: row.skillPoints,
      maxSkillPoints: row.maxSkillPoints,
      tierName: row.tierName,
      source: row.source === "blizzard_api" ? "blizzard_api" : "addon",
      capturedAt: row.capturedAt.toISOString(),
    });
    professionHistoryByChar.set(row.characterId, list);
  }

  const reputationHistoryByChar = new Map<string, VaultReputationEntryDto[]>();
  for (const row of reputationRows) {
    const list = reputationHistoryByChar.get(row.characterId) ?? [];
    list.push({
      factionKey: row.factionKey,
      factionId: row.factionId,
      factionName: row.factionName,
      standingId: row.standingId,
      standingName: row.standingName,
      currentValue: row.currentValue,
      maxValue: row.maxValue,
      capturedAt: row.capturedAt.toISOString(),
    });
    reputationHistoryByChar.set(row.characterId, list);
  }

  const referencedItemIds = new Set<number>();
  const characters: VaultCharacterSummaryDto[] = [];

  for (const char of characterRows) {
    const inv = latestInventoryByChar.get(char.id) ?? null;
    const gearSnap = latestGearByChar.get(char.id) ?? null;
    const armorySnap = latestArmoryByChar.get(char.id) ?? null;

    const containers = inv ? parseContainers(inv.containers) : [];
    const containerItems = inv ? parseVaultItems(inv.items) : [];
    const equippedItems: VaultItemRecordDto[] = [];

    if (gearSnap) {
      for (const [slotStr, eqSlot] of Object.entries(gearSnap.equipment)) {
        const slotId = Number(slotStr);
        if (!Number.isInteger(slotId) || slotId <= 0 || !eqSlot.itemId) continue;
        equippedItems.push({
          container: "equipped",
          bagId: null,
          slotId,
          itemId: eqSlot.itemId,
          count: 1,
          name: eqSlot.name ?? null,
          quality: eqSlot.quality ?? null,
          itemLevel: eqSlot.itemLevel ?? null,
          isBound: true,
        });
      }
    }

    const allItems = [...containerItems, ...equippedItems];
    for (const c of containers) {
      if (c.bagItemId && c.bagItemId > 0) referencedItemIds.add(c.bagItemId);
    }
    for (const item of allItems) {
      if (item.itemId > 0) referencedItemIds.add(item.itemId);
    }

    // Latest currency per currencyId
    const currHist = currencyHistoryByChar.get(char.id) ?? [];
    const latestCurrencyMap = new Map<number, VaultCurrencyPointDto>();
    for (const pt of currHist) {
      latestCurrencyMap.set(pt.currencyId, pt);
    }

    // Latest profession per professionName + Armory fallback when no addon professions exist
    const profHist = professionHistoryByChar.get(char.id) ?? [];
    const latestProfMap = new Map<string, VaultProfessionPointDto>();
    for (const pt of profHist) {
      latestProfMap.set(pt.professionName, pt);
    }

    // Latest reputation per factionKey + Armory fallback when no addon reps exist
    const repHist = reputationHistoryByChar.get(char.id) ?? [];
    const latestRepMap = new Map<string, VaultReputationEntryDto>();
    for (const rep of repHist) {
      latestRepMap.set(rep.factionKey, rep);
    }

    if ((latestProfMap.size === 0 || latestRepMap.size === 0) && armorySnap) {
      const sheet = extractCharacterSheetSummary({
        armorySnapshot: armorySnap,
        equipmentSnapshot: gearSnap,
        staticItems: {},
      });
      if (latestProfMap.size === 0) {
        for (const p of sheet.professions.primaries) {
          latestProfMap.set(p.name, {
            professionName: p.name,
            category: "primary",
            skillPoints: p.skillPoints,
            maxSkillPoints: p.maxSkillPoints,
            tierName: p.tierName,
            source: "blizzard_api",
            capturedAt: armorySnap.capturedAt,
          });
        }
        for (const p of sheet.professions.secondaries) {
          latestProfMap.set(p.name, {
            professionName: p.name,
            category: "secondary",
            skillPoints: p.skillPoints,
            maxSkillPoints: p.maxSkillPoints,
            tierName: p.tierName,
            source: "blizzard_api",
            capturedAt: armorySnap.capturedAt,
          });
        }
      }
      if (latestRepMap.size === 0) {
        for (const r of sheet.reputations) {
          const key = r.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
          latestRepMap.set(key, {
            factionKey: key,
            factionId: r.id,
            factionName: r.name,
            standingId: Math.min(8, Math.max(1, r.tier + 1)),
            standingName: r.standingName,
            currentValue: r.value,
            maxValue: r.max,
            capturedAt: armorySnap.capturedAt,
          });
        }
      }
    }

    const bagsTotalSlots = inv?.bagsTotalSlots ?? 0;
    const bagsUsedSlots = inv?.bagsUsedSlots ?? 0;
    const bankTotalSlots = inv?.bankTotalSlots ?? 0;
    const bankUsedSlots = inv?.bankUsedSlots ?? 0;
    const collectionsObj = (inv?.collections ?? {}) as Record<string, unknown>;

    characters.push({
      characterId: char.id,
      region: char.region,
      firstName: char.firstName,
      surname: char.surname,
      slug: char.slug,
      chroniclePath: getChronicleSharePath({
        region: char.region,
        slug: char.slug,
        shareId: char.shareId,
        isPublic: char.isPublic,
        bnetVerifiedOwner: char.bnetVerifiedOwner,
      }),
      rulesetSlug: char.rulesetSlug,
      isHardcore: char.isHardcore,
      hcStatus: char.hcStatus === "fallen" ? "fallen" : "alive",
      classFile: char.classFile,
      raceFile: char.raceFile,
      faction: char.faction,
      currentLevel: char.currentLevel,
      currentMoneyCopper: char.currentMoneyCopper,
      totalPlayedSeconds: char.totalPlayedSeconds,
      avatarUrl: char.avatarUrl,
      lastAddonSyncAt: char.lastAddonSyncAt ? char.lastAddonSyncAt.toISOString() : null,
      lastVaultSyncAt: inv ? inv.capturedAt.toISOString() : null,
      hasVaultData: Boolean(inv),
      bagsTotalSlots,
      bagsUsedSlots,
      bagsFreeSlots: Math.max(0, bagsTotalSlots - bagsUsedSlots),
      bankTotalSlots,
      bankUsedSlots,
      bankFreeSlots: Math.max(0, bankTotalSlots - bankUsedSlots),
      bankCapturedAt: inv?.bankCapturedAt ? inv.bankCapturedAt.toISOString() : null,
      collections: {
        mountsCount: asNumberOrNull(collectionsObj.mountsCount),
        petsCount: asNumberOrNull(collectionsObj.petsCount),
      },
      containers,
      items: allItems,
      currencies: Array.from(latestCurrencyMap.values()),
      currencyHistory: currHist,
      professions: Array.from(latestProfMap.values()),
      professionHistory: profHist,
      reputations: Array.from(latestRepMap.values()).sort(
        (a, b) => b.standingId - a.standingId || b.currentValue - a.currentValue,
      ),
      lockouts: lockoutsByChar.get(char.id) ?? [],
    });
  }

  const staticItems: Record<number, StaticItemDto> = {};
  const itemIdList = Array.from(referencedItemIds);
  if (itemIdList.length > 0) {
    const staticRows = await db
      .select()
      .from(schema.staticItems)
      .where(inArray(schema.staticItems.itemId, itemIdList));
    for (const sRow of staticRows) {
      staticItems[sRow.itemId] = {
        itemId: sRow.itemId,
        name: sRow.name,
        quality: sRow.quality,
        itemLevel: sRow.itemLevel,
        inventoryType: sRow.inventoryType,
        iconUrl: sRow.iconUrl,
        tooltipData: sRow.tooltipData ?? {},
      };
    }
  }

  let vaultSyncedCount = 0;
  let totalGoldCopper = 0;
  let totalTrackedItems = 0;
  let bagsTotalSlots = 0;
  let bagsFreeSlots = 0;
  let bankTotalSlots = 0;
  let bankFreeSlots = 0;
  let activeLockoutsCount = 0;
  let maxMountsCount: number | null = null;
  let maxPetsCount: number | null = null;

  for (const c of characters) {
    if (c.hasVaultData) vaultSyncedCount += 1;
    totalGoldCopper += c.currentMoneyCopper;
    totalTrackedItems += c.items.reduce((sum, it) => sum + it.count, 0);
    bagsTotalSlots += c.bagsTotalSlots;
    bagsFreeSlots += c.bagsFreeSlots;
    bankTotalSlots += c.bankTotalSlots;
    bankFreeSlots += c.bankFreeSlots;
    activeLockoutsCount += c.lockouts.length;
    if (c.collections.mountsCount !== null) {
      maxMountsCount =
        maxMountsCount === null
          ? c.collections.mountsCount
          : Math.max(maxMountsCount, c.collections.mountsCount);
    }
    if (c.collections.petsCount !== null) {
      maxPetsCount =
        maxPetsCount === null
          ? c.collections.petsCount
          : Math.max(maxPetsCount, c.collections.petsCount);
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    totals: {
      characterCount: characters.length,
      vaultSyncedCount,
      totalGoldCopper,
      totalTrackedItems,
      bagsTotalSlots,
      bagsFreeSlots,
      bankTotalSlots,
      bankFreeSlots,
      activeLockoutsCount,
      maxMountsCount,
      maxPetsCount,
    },
    characters,
    staticItems,
  };
}
