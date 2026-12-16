import type { Region } from "@hearth-and-trail/shared";

export type { Region };

const BNET_AUTHORIZE_URL = "https://oauth.battle.net/authorize";
const BNET_TOKEN_URL = "https://oauth.battle.net/token";
const BNET_USERINFO_URL = "https://oauth.battle.net/userinfo";
const TOKEN_EXPIRY_BUFFER_MS = 60_000;
const DEFAULT_LOCALE = "en_US";

export interface BattleNetClientConfig {
  clientId: string;
  clientSecret: string;
  staticNamespaces?: Partial<Record<Region, string>>;
  fetchImpl?: typeof fetch;
}

export interface BattleNetNamedRef {
  id?: number;
  name?: string;
  slug?: string;
  key?: { href: string };
}

export interface BattleNetRulesetRef {
  id: number;
  name?: string;
  slug?: string;
  key?: { href: string };
}

export interface BattleNetRulesetIndex {
  rulesets?: BattleNetRulesetRef[];
}

export interface BattleNetCharacterProfile {
  id?: number;
  name?: string;
  gender?: { type?: string; name?: string };
  faction?: { type?: string; name?: string };
  race?: BattleNetNamedRef;
  character_class?: BattleNetNamedRef;
  active_spec?: BattleNetNamedRef;
  realm?: BattleNetNamedRef;
  ruleset?: BattleNetNamedRef;
  guild?: BattleNetNamedRef & { faction?: { type?: string; name?: string } };
  level?: number;
  experience?: number;
  achievement_points?: number;
  last_login_timestamp?: number;
  average_item_level?: number;
  equipped_item_level?: number;
  [key: string]: unknown;
}

export interface BattleNetMediaAsset {
  key: string;
  value: string;
  file_data_id?: number;
}

export interface BattleNetCharacterMedia {
  assets?: BattleNetMediaAsset[];
  avatar_url?: string;
  bust_url?: string;
  render_url?: string;
  [key: string]: unknown;
}

export interface BattleNetEquippedItem {
  item?: { id: number; key?: { href: string } };
  slot?: { type?: string; name?: string };
  name?: string;
  quality?: { type?: string; name?: string };
  enchantments?: Array<{
    display_string?: string;
    enchantment_id?: number;
  }>;
  [key: string]: unknown;
}

export interface BattleNetCharacterEquipment {
  equipped_items?: BattleNetEquippedItem[];
  [key: string]: unknown;
}

export interface BattleNetStaticItem {
  id: number;
  name?: string;
  quality?: { type?: string; name?: string };
  level?: number;
  required_level?: number;
  item_class?: BattleNetNamedRef;
  item_subclass?: BattleNetNamedRef;
  inventory_type?: { type?: string; name?: string };
  media?: { id?: number; key?: { href: string } };
  [key: string]: unknown;
}

export interface BattleNetStaticItemMedia {
  id?: number;
  assets?: BattleNetMediaAsset[];
  [key: string]: unknown;
}

export interface BattleNetUserWowCharacter {
  id?: number;
  name?: string;
  surname?: string;
  character?: { href?: string; [key: string]: unknown };
  level?: number;
  realm?: BattleNetNamedRef;
  ruleset?: BattleNetNamedRef;
  playable_class?: BattleNetNamedRef;
  playable_race?: BattleNetNamedRef;
  faction?: { type?: string; name?: string };
  [key: string]: unknown;
}

export interface BattleNetUserWowAccount {
  id?: number;
  characters?: BattleNetUserWowCharacter[];
  [key: string]: unknown;
}

export interface BattleNetUserWowProfile {
  id?: number;
  wow_accounts?: BattleNetUserWowAccount[];
  [key: string]: unknown;
}

export interface BattleNetCharacterSpecializations {
  [key: string]: unknown;
}

export interface BattleNetCharacterProfessions {
  [key: string]: unknown;
}

export interface BattleNetCharacterReputations {
  [key: string]: unknown;
}

export interface BattleNetCharacterAchievements {
  [key: string]: unknown;
}

export interface BattleNetAuthorizeUrlParams {
  clientId: string;
  redirectUri: string;
  state: string;
  scope?: string;
}

export interface BattleNetAuthorizationTokenResult {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  scope?: string;
}

export interface BattleNetUserInfo {
  id?: number;
  sub?: string;
  battletag?: string;
  [key: string]: unknown;
}

export type CharacterProfileResult =
  | { ok: true; data: BattleNetCharacterProfile }
  | { ok: false; status: 404; reason: "not_found_or_under_level_10" };

export class BattleNetApiError extends Error {
  readonly status: number;
  readonly endpoint: string;

  constructor(status: number, endpoint: string, message: string) {
    super(message);
    this.name = "BattleNetApiError";
    this.status = status;
    this.endpoint = endpoint;
  }
}

interface TokenCacheEntry {
  accessToken: string;
  expiresAtMs: number;
}

interface OAuthTokenResponse {
  access_token?: string;
  expires_in?: number;
  token_type?: string;
  scope?: string;
}

export class BattleNetForeverClient {
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly staticNamespaces: Partial<Record<Region, string>>;
  private readonly fetchImpl: typeof fetch;

  private cachedToken: TokenCacheEntry | null = null;
  private inFlightTokenPromise: Promise<string> | null = null;

  constructor(config: BattleNetClientConfig) {
    this.clientId = config.clientId;
    this.clientSecret = config.clientSecret;
    this.staticNamespaces = config.staticNamespaces ?? {};
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  private getApiBaseUrl(region: Region): string {
    return `https://${region}.api.blizzard.com`;
  }

  private getStaticNamespace(region: Region): string {
    return this.staticNamespaces[region] ?? `static-forever-${region}`;
  }

  /**
   * Fetches and caches an app-level `client_credentials` OAuth token
   * with a 60-second safety buffer before expiration.
   */
  async getAccessToken(): Promise<string> {
    if (
      this.cachedToken &&
      Date.now() < this.cachedToken.expiresAtMs
    ) {
      return this.cachedToken.accessToken;
    }

    if (this.inFlightTokenPromise) {
      return this.inFlightTokenPromise;
    }

    this.inFlightTokenPromise = this.fetchClientCredentialsToken();
    try {
      return await this.inFlightTokenPromise;
    } finally {
      this.inFlightTokenPromise = null;
    }
  }

  private async fetchClientCredentialsToken(): Promise<string> {
    const basicCredentials = Buffer.from(
      `${this.clientId}:${this.clientSecret}`,
      "utf8",
    ).toString("base64");

    const response = await this.fetchImpl(BNET_TOKEN_URL, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicCredentials}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
    });

    if (!response.ok) {
      throw new BattleNetApiError(
        response.status,
        BNET_TOKEN_URL,
        `Battle.net OAuth token request failed with HTTP ${response.status}`,
      );
    }

    const payload = (await response.json()) as OAuthTokenResponse;
    if (!payload.access_token) {
      throw new BattleNetApiError(
        response.status,
        BNET_TOKEN_URL,
        "Battle.net OAuth token response did not contain access_token",
      );
    }

    const expiresInSeconds =
      typeof payload.expires_in === "number" ? payload.expires_in : 3600;
    this.cachedToken = {
      accessToken: payload.access_token,
      expiresAtMs:
        Date.now() + expiresInSeconds * 1000 - TOKEN_EXPIRY_BUFFER_MS,
    };

    return payload.access_token;
  }

  private async requestJson<T>(
    region: Region,
    path: string,
    query: Record<string, string>,
    options: {
      bearerToken?: string;
      allow404?: boolean;
      staticNamespaceUsed?: string;
    } = {},
  ): Promise<{ status: number; data: T | null }> {
    const url = new URL(`${this.getApiBaseUrl(region)}${path}`);
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, value);
    }

    const endpoint = url.toString();
    const token = options.bearerToken ?? (await this.getAccessToken());

    const response = await this.fetchImpl(endpoint, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
    });

    if (options.allow404 && response.status === 404) {
      return { status: 404, data: null };
    }

    if (response.status === 403 && options.staticNamespaceUsed) {
      throw new BattleNetApiError(
        403,
        endpoint,
        `Battle.net Forever static endpoint returned HTTP 403 for namespace "${options.staticNamespaceUsed}". Blizzard Forever static data requires a version-pinned "static-{build}-forever-${region}" namespace (generic "static-forever-*" returns 403).`,
      );
    }

    if (!response.ok) {
      throw new BattleNetApiError(
        response.status,
        endpoint,
        `Battle.net API request to ${path} failed with HTTP ${response.status}`,
      );
    }

    const data = (await response.json()) as T;
    return { status: response.status, data };
  }

  async getRulesetIndex(region: Region): Promise<BattleNetRulesetIndex> {
    const { data } = await this.requestJson<BattleNetRulesetIndex>(
      region,
      "/data/wow/ruleset/index",
      {
        namespace: `dynamic-forever-${region}`,
        locale: DEFAULT_LOCALE,
      },
    );
    return data ?? {};
  }

  async getRuleset(
    region: Region,
    rulesetId: number,
  ): Promise<BattleNetRulesetRef | null> {
    const result = await this.requestJson<BattleNetRulesetRef>(
      region,
      `/data/wow/ruleset/${rulesetId}`,
      {
        namespace: `dynamic-forever-${region}`,
        locale: DEFAULT_LOCALE,
      },
      { allow404: true },
    );
    return result.data;
  }

  async getCharacterProfile(
    region: Region,
    slug: string,
  ): Promise<CharacterProfileResult> {
    const encodedSlug = encodeURIComponent(slug.toLowerCase());
    const result = await this.requestJson<BattleNetCharacterProfile>(
      region,
      `/profile/wow/character/${encodedSlug}`,
      {
        namespace: `profile-forever-${region}`,
        locale: DEFAULT_LOCALE,
      },
      { allow404: true },
    );

    if (result.status === 404 || result.data === null) {
      return { ok: false, status: 404, reason: "not_found_or_under_level_10" };
    }

    return { ok: true, data: result.data };
  }

  async getCharacterMedia(
    region: Region,
    slug: string,
  ): Promise<BattleNetCharacterMedia | null> {
    const encodedSlug = encodeURIComponent(slug.toLowerCase());
    const result = await this.requestJson<BattleNetCharacterMedia>(
      region,
      `/profile/wow/character/${encodedSlug}/character-media`,
      {
        namespace: `profile-forever-${region}`,
        locale: DEFAULT_LOCALE,
      },
      { allow404: true },
    );
    return result.data;
  }

  async getCharacterEquipment(
    region: Region,
    slug: string,
  ): Promise<BattleNetCharacterEquipment | null> {
    const encodedSlug = encodeURIComponent(slug.toLowerCase());
    const result = await this.requestJson<BattleNetCharacterEquipment>(
      region,
      `/profile/wow/character/${encodedSlug}/equipment`,
      {
        namespace: `profile-forever-${region}`,
        locale: DEFAULT_LOCALE,
      },
      { allow404: true },
    );
    return result.data;
  }

  async getStaticItem(
    region: Region,
    itemId: number,
  ): Promise<BattleNetStaticItem> {
    const staticNamespace = this.getStaticNamespace(region);
    const { data } = await this.requestJson<BattleNetStaticItem>(
      region,
      `/data/wow/item/${itemId}`,
      {
        namespace: staticNamespace,
        locale: DEFAULT_LOCALE,
      },
      { staticNamespaceUsed: staticNamespace },
    );
    return data!;
  }

  async getStaticItemMedia(
    region: Region,
    itemId: number,
  ): Promise<BattleNetStaticItemMedia> {
    const staticNamespace = this.getStaticNamespace(region);
    const { data } = await this.requestJson<BattleNetStaticItemMedia>(
      region,
      `/data/wow/media/item/${itemId}`,
      {
        namespace: staticNamespace,
        locale: DEFAULT_LOCALE,
      },
      { staticNamespaceUsed: staticNamespace },
    );
    return data!;
  }

  async getUserWowProfile(
    region: Region,
    userAccessToken: string,
  ): Promise<BattleNetUserWowProfile> {
    const { data } = await this.requestJson<BattleNetUserWowProfile>(
      region,
      "/profile/user/wow",
      {
        namespace: `profile-forever-${region}`,
        locale: DEFAULT_LOCALE,
      },
      { bearerToken: userAccessToken },
    );
    return data ?? {};
  }

  private async getCharacterSubresource<T extends Record<string, unknown>>(
    region: Region,
    slug: string,
    subresource: string,
  ): Promise<T | null> {
    const encodedSlug = encodeURIComponent(slug.toLowerCase());
    const result = await this.requestJson<T>(
      region,
      `/profile/wow/character/${encodedSlug}/${subresource}`,
      {
        namespace: `profile-forever-${region}`,
        locale: DEFAULT_LOCALE,
      },
      { allow404: true },
    );
    return result.data;
  }

  async getCharacterSpecializations(
    region: Region,
    slug: string,
  ): Promise<BattleNetCharacterSpecializations | null> {
    return this.getCharacterSubresource<BattleNetCharacterSpecializations>(
      region,
      slug,
      "specializations",
    );
  }

  async getCharacterProfessions(
    region: Region,
    slug: string,
  ): Promise<BattleNetCharacterProfessions | null> {
    return this.getCharacterSubresource<BattleNetCharacterProfessions>(
      region,
      slug,
      "professions",
    );
  }

  async getCharacterReputations(
    region: Region,
    slug: string,
  ): Promise<BattleNetCharacterReputations | null> {
    return this.getCharacterSubresource<BattleNetCharacterReputations>(
      region,
      slug,
      "reputations",
    );
  }

  async getCharacterAchievements(
    region: Region,
    slug: string,
  ): Promise<BattleNetCharacterAchievements | null> {
    return this.getCharacterSubresource<BattleNetCharacterAchievements>(
      region,
      slug,
      "achievements",
    );
  }

  async exchangeAuthorizationCode({
    code,
    redirectUri,
  }: {
    code: string;
    redirectUri: string;
  }): Promise<BattleNetAuthorizationTokenResult> {
    const basicCredentials = Buffer.from(
      `${this.clientId}:${this.clientSecret}`,
      "utf8",
    ).toString("base64");

    const body = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
    });

    const response = await this.fetchImpl(BNET_TOKEN_URL, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicCredentials}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });

    if (!response.ok) {
      throw new BattleNetApiError(
        response.status,
        BNET_TOKEN_URL,
        `Battle.net authorization code exchange failed with HTTP ${response.status}`,
      );
    }

    const payload = (await response.json()) as OAuthTokenResponse;
    if (!payload.access_token) {
      throw new BattleNetApiError(
        response.status,
        BNET_TOKEN_URL,
        "Battle.net authorization code response did not contain access_token",
      );
    }

    return {
      accessToken: payload.access_token,
      tokenType: payload.token_type ?? "bearer",
      expiresIn:
        typeof payload.expires_in === "number" ? payload.expires_in : 3600,
      ...(payload.scope !== undefined ? { scope: payload.scope } : {}),
    };
  }

  async getUserInfo(userAccessToken: string): Promise<BattleNetUserInfo> {
    const response = await this.fetchImpl(BNET_USERINFO_URL, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${userAccessToken}`,
        Accept: "application/json",
      },
    });

    if (!response.ok) {
      throw new BattleNetApiError(
        response.status,
        BNET_USERINFO_URL,
        `Battle.net userinfo request failed with HTTP ${response.status}`,
      );
    }

    return (await response.json()) as BattleNetUserInfo;
  }
}

export function buildBattleNetAuthorizeUrl({
  clientId,
  redirectUri,
  state,
  scope = "wow.profile openid",
}: BattleNetAuthorizeUrlParams): string {
  const url = new URL(BNET_AUTHORIZE_URL);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("scope", scope);
  url.searchParams.set("state", state);
  return url.toString();
}

export function createBattleNetClient(
  config: BattleNetClientConfig,
): BattleNetForeverClient {
  return new BattleNetForeverClient(config);
}
