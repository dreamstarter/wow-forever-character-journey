import { describe, expect, it, vi } from "vitest";
import {
  buildSyntheticBattleNetEmail,
  completeBattleNetSsoSignIn,
  extractBnetAccountId,
  type BattleNetSsoAuthAdmin,
  type BattleNetSsoProfileRecord,
  type BattleNetSsoSessionClient,
  type BattleNetSsoStore,
} from "./battlenet-sso";

function makeInMemoryDeps(initialProfiles: Array<BattleNetSsoProfileRecord & { email: string }> = []) {
  const profiles = new Map(initialProfiles.map((p) => [p.id, { ...p }]));
  const authUsers = new Map(initialProfiles.map((p) => [p.id, { id: p.id, email: p.email }]));
  const verifiedTokens: string[] = [];
  let createdSeq = 1;

  const store: BattleNetSsoStore = {
    async findProfileByBnetAccountId(bnetAccountId) {
      for (const p of profiles.values()) {
        if (p.bnetAccountId === bnetAccountId) return p;
      }
      return null;
    },
    async findProfileByBattletagWithoutAccountId(battletag) {
      const target = battletag.trim().toLowerCase();
      for (const p of profiles.values()) {
        if (!p.bnetAccountId && p.bnetBattletag?.trim().toLowerCase() === target) {
          return p;
        }
      }
      return null;
    },
    async upsertProfileBnetLink(input) {
      const existing = profiles.get(input.userId);
      profiles.set(input.userId, {
        id: input.userId,
        displayName: existing?.displayName ?? input.displayName,
        bnetAccountId: input.bnetAccountId,
        bnetBattletag: input.bnetBattletag ?? existing?.bnetBattletag ?? null,
        email: existing?.email ?? buildSyntheticBattleNetEmail(input.bnetAccountId),
      });
    },
  };

  const authAdmin: BattleNetSsoAuthAdmin = {
    async getUserById(userId) {
      return { email: authUsers.get(userId)?.email ?? null };
    },
    async createUser(input) {
      const id = `new-user-${createdSeq++}`;
      authUsers.set(id, { id, email: input.email });
      return { id, email: input.email };
    },
    async generateMagicLinkToken(email) {
      return `magic_hash_for_${email}`;
    },
  };

  const sessionClient: BattleNetSsoSessionClient = {
    async verifyMagicLinkToken(tokenHash) {
      verifiedTokens.push(tokenHash);
    },
  };

  return { profiles, authUsers, verifiedTokens, store, authAdmin, sessionClient };
}

describe("completeBattleNetSsoSignIn", () => {
  it("logs in an existing user matched by immutable bnetAccountId and refreshes encrypted token", async () => {
    const deps = makeInMemoryDeps([
      {
        id: "user-existing",
        displayName: "Aldric",
        bnetAccountId: "99887766",
        bnetBattletag: "Aldric#1234",
        email: "aldric@example.com",
      },
    ]);

    const result = await completeBattleNetSsoSignIn({
      store: deps.store,
      authAdmin: deps.authAdmin,
      sessionClient: deps.sessionClient,
      userInfo: { sub: "99887766", battletag: "Aldric#1234" },
      encryptedToken: "v1:fresh-enc",
    });

    expect(result).toEqual({
      userId: "user-existing",
      isNewUser: false,
      linkedExistingAccount: false,
      bnetAccountId: "99887766",
      battletag: "Aldric#1234",
    });
    expect(deps.verifiedTokens).toEqual(["magic_hash_for_aldric@example.com"]);
  });

  it("links legacy accounts matched by BattleTag when bnetAccountId is null and mints a session", async () => {
    const deps = makeInMemoryDeps([
      {
        id: "user-legacy",
        displayName: "Dreamstarter",
        bnetAccountId: null,
        bnetBattletag: "Dreamstarter#1443",
        email: "dreamstarter@gmail.com",
      },
    ]);

    const result = await completeBattleNetSsoSignIn({
      store: deps.store,
      authAdmin: deps.authAdmin,
      sessionClient: deps.sessionClient,
      userInfo: { id: 1443001, battletag: "dreamstarter#1443" },
      encryptedToken: "v1:linked-enc",
    });

    expect(result.userId).toBe("user-legacy");
    expect(result.isNewUser).toBe(false);
    expect(result.linkedExistingAccount).toBe(true);
    expect(deps.profiles.get("user-legacy")?.bnetAccountId).toBe("1443001");
    expect(deps.verifiedTokens).toEqual(["magic_hash_for_dreamstarter@gmail.com"]);
  });

  it("provisions a new confirmed user with synthetic email when no profile matches", async () => {
    const deps = makeInMemoryDeps();

    const result = await completeBattleNetSsoSignIn({
      store: deps.store,
      authAdmin: deps.authAdmin,
      sessionClient: deps.sessionClient,
      userInfo: { sub: "55443322", battletag: "Frostmane#777" },
      encryptedToken: "v1:new-enc",
    });

    expect(result).toEqual({
      userId: "new-user-1",
      isNewUser: true,
      linkedExistingAccount: false,
      bnetAccountId: "55443322",
      battletag: "Frostmane#777",
    });
    expect(deps.profiles.get("new-user-1")?.bnetBattletag).toBe("Frostmane#777");
    expect(deps.verifiedTokens).toEqual([
      "magic_hash_for_bnet-55443322@users.hearthandtrail.app",
    ]);
  });

  it("rejects missing Battle.net account identity cleanly", () => {
    expect(() => extractBnetAccountId({ battletag: "NoSub#123" })).toThrow(
      "bnet_missing_identity",
    );
  });

  it("surfaces session minting errors instead of leaving a partial login", async () => {
    const deps = makeInMemoryDeps([
      {
        id: "user-1",
        displayName: "Hero",
        bnetAccountId: "111",
        bnetBattletag: "Hero#111",
        email: "hero@example.com",
      },
    ]);

    const failingSession: BattleNetSsoSessionClient = {
      verifyMagicLinkToken: vi.fn().mockRejectedValue(new Error("OTP verification failed")),
    };

    await expect(
      completeBattleNetSsoSignIn({
        store: deps.store,
        authAdmin: deps.authAdmin,
        sessionClient: failingSession,
        userInfo: { sub: "111", battletag: "Hero#111" },
        encryptedToken: "v1:enc",
      }),
    ).rejects.toThrow("OTP verification failed");
  });
});
