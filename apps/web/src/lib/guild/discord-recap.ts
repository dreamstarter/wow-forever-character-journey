import { formatPlayed } from "@/lib/format/wow";
import type { RaidNightAlbum } from "./types";

export const DISCORD_WEBHOOK_URL_RE =
  /^https:\/\/(discord\.com|discordapp\.com|ptb\.discord\.com|canary\.discord\.com)\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+$/;

export interface DiscordEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface DiscordWebhookPayload {
  username: string;
  embeds: Array<{
    title: string;
    url?: string;
    description?: string;
    color: number;
    fields: DiscordEmbedField[];
    thumbnail?: { url: string };
    footer: { text: string };
    timestamp: string;
  }>;
}

/**
 * Strict SSRF guard: only official HTTPS Discord webhook URLs are accepted.
 */
export function validateDiscordWebhookUrl(url: string): boolean {
  return DISCORD_WEBHOOK_URL_RE.test(url.trim());
}

/**
 * Masks the secret token segment of a Discord webhook URL for safe display in UI.
 */
export function maskDiscordWebhookUrl(url: string): string {
  const match = url.trim().match(/^(https:\/\/[^/]+\/api\/webhooks\/)(\d{4})(\d*)\/(.+)$/);
  if (!match) {
    return "https://discord.com/api/webhooks/••••/••••";
  }
  return `${match[1]}${match[2]}…/••••`;
}

function hexToDiscordInt(hex: string | null | undefined, fallback: number): number {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) {
    return fallback;
  }
  return Number.parseInt(hex.slice(1), 16);
}

function formatDurationShort(seconds: number): string {
  return formatPlayed(Math.max(60, seconds));
}

/**
 * Formats a rich Discord Raid Night Recap embed from a merged `RaidNightAlbum`.
 */
export function buildDiscordRecapEmbed(
  album: RaidNightAlbum,
  guildMeta: { guildName: string; accentColor?: string | null },
  albumUrl: string,
): DiscordWebhookPayload {
  const hasHardcoreDeath = album.deaths.some((d) => d.isHardcore);
  const embedColor = hasHardcoreDeath
    ? 0xdc2626
    : hexToDiscordInt(guildMeta.accentColor, 0xe5b85c);

  const bossesText =
    album.encounters.length > 0
      ? album.encounters
          .slice(0, 10)
          .map(
            (e) =>
              `• ${e.isFirstKill ? "★ " : ""}${e.bossName} (${e.roster.length} allies)`,
          )
          .join("\n")
      : "No boss kills recorded.";

  const dropsText =
    album.notableDrops.length > 0
      ? album.notableDrops
          .slice(0, 8)
          .map((d) => `• **${d.itemName}** — ${d.looterName}`)
          .join("\n")
      : "No rare/epic drops logged.";

  const deathsText =
    album.deaths.length > 0
      ? [
          `${album.deaths.length} total death${album.deaths.length === 1 ? "" : "s"}`,
          ...album.deaths
            .filter((d) => d.isHardcore)
            .slice(0, 3)
            .map(
              (d) =>
                `☠ **Hardcore Fallen:** ${d.characterName} (Lv ${d.level}${d.killerName ? ` — ${d.killerName}` : ""})`,
            ),
        ].join("\n")
      : "Zero deaths — clean run!";

  const statsParts = [
    `${album.attendees.length} Guildmates`,
    formatDurationShort(album.clearTimeSeconds ?? album.durationSeconds),
    `${album.pooledPhotos.length} pooled photos`,
  ];
  if (typeof album.wipeCount === "number" && album.wipeCount > 0) {
    statsParts.push(`${album.wipeCount} wipe${album.wipeCount === 1 ? "" : "s"}`);
  }
  if (typeof album.fastestKillSeconds === "number" && album.fastestKillSeconds > 0) {
    statsParts.push(`Fastest kill: ${formatDurationShort(album.fastestKillSeconds)}`);
  }
  const rosterText = statsParts.join(" • ");

  const thumbnailUrl = album.pooledPhotos[0]?.signedUrl;

  return {
    username: "Hearth & Trail Chronicle",
    embeds: [
      {
        title: `⚔️ Raid Night Recap — <${guildMeta.guildName}> • ${album.instanceName ?? "Azeroth"}`,
        url: albumUrl,
        description: `View the merged timeline & multi-perspective album at ${albumUrl}`,
        color: embedColor,
        fields: [
          {
            name: `Bosses Downed (${album.encounters.length})`,
            value: bossesText.slice(0, 1024),
            inline: true,
          },
          {
            name: `Notable Drops (${album.notableDrops.length})`,
            value: dropsText.slice(0, 1024),
            inline: true,
          },
          {
            name: "Deaths & Memorials",
            value: deathsText.slice(0, 1024),
            inline: true,
          },
          {
            name: "Raid Roster & Album",
            value: rosterText,
            inline: true,
          },
        ],
        ...(thumbnailUrl ? { thumbnail: { url: thumbnailUrl } } : {}),
        footer: {
          text: "Hearth & Trail — Forever Chronicle Guild Museum",
        },
        timestamp: album.endedAt,
      },
    ],
  };
}

export type SendDiscordRecapResult =
  | { ok: true; status: number }
  | {
      ok: false;
      status?: number;
      rateLimited?: boolean;
      retryAfterMs?: number;
      webhookInvalid?: boolean;
      error: string;
    };

export interface SendDiscordRecapOptions {
  maxRetries?: number;
  sleep?: (ms: number) => Promise<void>;
}

const MAX_INLINE_RETRY_DELAY_MS = 2_000;

function parseRetryAfterMs(res: Response, bodyText: string): number | undefined {
  const headerVal = res.headers.get("retry-after");
  if (headerVal) {
    const parsed = Number.parseFloat(headerVal);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return Math.ceil(parsed * 1000);
    }
  }
  try {
    const json = JSON.parse(bodyText) as { retry_after?: unknown };
    if (typeof json.retry_after === "number" && Number.isFinite(json.retry_after) && json.retry_after >= 0) {
      return Math.ceil(json.retry_after * 1000);
    }
  } catch {
    // Ignore non-JSON error body
  }
  return undefined;
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

/**
 * Posts a recap embed payload to a strictly validated Discord webhook URL.
 * Handles HTTP 429 rate limits (bounded single retry) and 401/404 invalid/deleted webhooks
 * cleanly without throwing.
 */
export async function sendDiscordRecap(
  webhookUrl: string,
  payload: DiscordWebhookPayload,
  options: SendDiscordRecapOptions = {},
): Promise<SendDiscordRecapResult> {
  const trimmed = webhookUrl.trim();
  if (!validateDiscordWebhookUrl(trimmed)) {
    return {
      ok: false,
      webhookInvalid: true,
      error: "Invalid Discord webhook URL (must be an official HTTPS discord.com/api/webhooks/... URL).",
    };
  }

  const maxRetries = options.maxRetries ?? 1;
  const sleep = options.sleep ?? defaultSleep;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const res = await fetch(trimmed, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10_000),
      });

      if (res.ok) {
        return { ok: true, status: res.status };
      }

      if (res.status === 401 || res.status === 404) {
        return {
          ok: false,
          status: res.status,
          webhookInvalid: true,
          error: `Discord webhook is invalid or has been deleted (HTTP ${res.status}). Update or remove the webhook URL in Museum Settings.`,
        };
      }

      if (res.status === 429) {
        const bodyText = await res.text().catch(() => "");
        const retryAfterMs = parseRetryAfterMs(res, bodyText);
        if (
          attempt < maxRetries &&
          retryAfterMs !== undefined &&
          retryAfterMs <= MAX_INLINE_RETRY_DELAY_MS
        ) {
          await sleep(retryAfterMs);
          continue;
        }
        return {
          ok: false,
          status: 429,
          rateLimited: true,
          ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
          error:
            retryAfterMs !== undefined
              ? `Discord rate limit reached (HTTP 429). Try again in ${Math.max(1, Math.ceil(retryAfterMs / 1000))}s.`
              : "Discord rate limit reached (HTTP 429). Please wait and try again.",
        };
      }

      return {
        ok: false,
        status: res.status,
        error: `Discord returned HTTP ${res.status}. Verify the webhook has not been deleted.`,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to reach Discord webhook endpoint.",
      };
    }
  }

  return {
    ok: false,
    error: "Failed to deliver Discord recap after retries.",
  };
}
