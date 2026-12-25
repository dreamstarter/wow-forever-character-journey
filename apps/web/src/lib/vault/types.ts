import type { StaticItemDto } from "@/lib/chronicle/types";

export type VaultItemLocation = "bags" | "bank" | "equipped";

export interface VaultContainerDto {
  scope: "bags" | "bank";
  bagId: number;
  name: string;
  totalSlots: number;
  usedSlots: number;
  bagItemId: number | null;
}

export interface VaultItemRecordDto {
  container: VaultItemLocation;
  bagId: number | null;
  slotId: number;
  itemId: number;
  count: number;
  name: string | null;
  quality: string | number | null;
  itemLevel: number | null;
  isBound: boolean;
}

export interface VaultCurrencyPointDto {
  currencyId: number;
  name: string;
  quantity: number;
  maxQuantity: number | null;
  iconFileId: number | null;
  capturedAt: string;
}

export interface VaultProfessionPointDto {
  professionName: string;
  category: "primary" | "secondary";
  skillPoints: number;
  maxSkillPoints: number;
  tierName: string | null;
  source: "addon" | "blizzard_api";
  capturedAt: string;
}

export interface VaultReputationEntryDto {
  factionKey: string;
  factionId: number | null;
  factionName: string;
  standingId: number;
  standingName: string;
  currentValue: number;
  maxValue: number;
  capturedAt: string;
}

export interface VaultLockoutDto {
  id: string;
  instanceName: string;
  instanceId: number | null;
  difficultyName: string;
  lockoutId: number | null;
  resetAt: string;
  locked: boolean;
  extended: boolean;
  encounterProgress: number | null;
  totalEncounters: number | null;
  capturedAt: string;
}

export interface VaultCharacterSummaryDto {
  characterId: string;
  region: string;
  firstName: string;
  surname: string;
  slug: string;
  chroniclePath: string;
  rulesetSlug: string;
  isHardcore: boolean;
  hcStatus: "alive" | "fallen";
  classFile: string;
  raceFile: string;
  faction: string;
  currentLevel: number;
  currentMoneyCopper: number;
  totalPlayedSeconds: number;
  avatarUrl: string | null;
  lastAddonSyncAt: string | null;
  lastVaultSyncAt: string | null;
  hasVaultData: boolean;
  bagsTotalSlots: number;
  bagsUsedSlots: number;
  bagsFreeSlots: number;
  bankTotalSlots: number;
  bankUsedSlots: number;
  bankFreeSlots: number;
  bankCapturedAt: string | null;
  collections: {
    mountsCount: number | null;
    petsCount: number | null;
  };
  containers: VaultContainerDto[];
  items: VaultItemRecordDto[];
  currencies: VaultCurrencyPointDto[];
  currencyHistory: VaultCurrencyPointDto[];
  professions: VaultProfessionPointDto[];
  professionHistory: VaultProfessionPointDto[];
  reputations: VaultReputationEntryDto[];
  reputationHistory?: VaultReputationEntryDto[];
  lockouts: VaultLockoutDto[];
}

export interface AccountVaultPayload {
  generatedAt: string;
  totals: {
    characterCount: number;
    vaultSyncedCount: number;
    totalGoldCopper: number;
    totalTrackedItems: number;
    bagsTotalSlots: number;
    bagsFreeSlots: number;
    bankTotalSlots: number;
    bankFreeSlots: number;
    activeLockoutsCount: number;
    maxMountsCount: number | null;
    maxPetsCount: number | null;
  };
  characters: VaultCharacterSummaryDto[];
  staticItems: Record<number, StaticItemDto>;
}
