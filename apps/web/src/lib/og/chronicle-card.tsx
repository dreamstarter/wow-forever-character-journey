import { ImageResponse } from "next/og";
import type { ChronicleCharacterDto } from "@/lib/chronicle/types";
import {
  formatClassName,
  formatCopperText,
  formatPlayed,
  formatRaceName,
  getClassColor,
  getRulesetBadge,
} from "@/lib/format/wow";
import { OG_CACHE_CONTROL } from "./og-meta";

export const OG_SIZE = {
  width: 1200,
  height: 630,
};

async function resolveSafeAvatarDataUrl(url: string | null): Promise<string | null> {
  if (!url || !url.startsWith("https://")) {
    return null;
  }
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
    if (!res.ok) return null;
    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.startsWith("image/")) return null;
    const arrayBuffer = await res.arrayBuffer();
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > 2_000_000) {
      return null;
    }
    const base64 = Buffer.from(arrayBuffer).toString("base64");
    return `data:${contentType};base64,${base64}`;
  } catch {
    return null;
  }
}

export function renderGenericOgCard(subtitle = "Chronicles of Azeroth"): ImageResponse {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#0b0d12",
          padding: "44px",
          fontFamily: "sans-serif",
          color: "#f1ede4",
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            border: "2px solid #8a6d29",
            borderRadius: "24px",
            backgroundColor: "#131722",
            padding: "48px 56px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div
              style={{
                display: "flex",
                fontSize: "20px",
                letterSpacing: "4px",
                color: "#d4af37",
                fontWeight: 700,
              }}
            >
              HEARTH &amp; TRAIL • WOW: FOREVER
            </div>
            <div
              style={{
                display: "flex",
                padding: "8px 18px",
                borderRadius: "999px",
                border: "1px solid #8a6d29",
                backgroundColor: "#1a2030",
                color: "#d4af37",
                fontSize: "16px",
                fontWeight: 700,
              }}
            >
              CHRONICLE
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            <div
              style={{
                display: "flex",
                fontSize: "64px",
                fontWeight: 800,
                color: "#f8fafc",
                lineHeight: 1.1,
              }}
            >
              {subtitle}
            </div>
            <div
              style={{
                display: "flex",
                fontSize: "26px",
                color: "#94a3b8",
                lineHeight: 1.4,
              }}
            >
              Level 1 to 60+ Azeroth trail maps, 19-slot Time Machine gear snapshots, and Hardcore memorials.
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderTop: "1px solid #262d3d",
              paddingTop: "24px",
              fontSize: "18px",
              color: "#94a3b8",
            }}
          >
            <div style={{ display: "flex" }}>hearth-and-trail.vercel.app</div>
            <div style={{ display: "flex", color: "#d4af37" }}>
              World of Warcraft: Forever Companion
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      headers: { "Cache-Control": OG_CACHE_CONTROL },
    },
  );
}

export interface OgChronicleSummaryStats {
  totalDeaths?: number;
  bossKills?: number;
  topLootName?: string | null;
  topLootQuality?: number | null;
}

const LOOT_QUALITY_HEX: Record<number, string> = {
  2: "#1eff00",
  3: "#38bdf8",
  4: "#c084fc",
  5: "#fb923c",
};

export async function renderChronicleOgCard(
  character: ChronicleCharacterDto,
  lastZone?: string | null,
  summaryStats?: OgChronicleSummaryStats,
): Promise<ImageResponse> {
  const isFallen = character.isHardcore && character.hcStatus === "fallen";
  const accentColor = isFallen ? "#dc2626" : "#d4af37";
  const borderColor = isFallen ? "#991b1b" : "#8a6d29";
  const cardBg = isFallen ? "#170c0f" : "#131722";
  const classColor = getClassColor(character.classFile);
  const rulesetBadge = getRulesetBadge(character.rulesetSlug);
  const avatarDataUrl = await resolveSafeAvatarDataUrl(character.avatarUrl);

  const badgeText = character.isHardcore
    ? isFallen
      ? "HARDCORE • FALLEN"
      : "HARDCORE • ALIVE"
    : rulesetBadge.label.toUpperCase();

  const effectiveLevel =
    isFallen && character.fallenLevel ? character.fallenLevel : character.currentLevel;
  const fullName = `${character.firstName} ${character.surname}`.trim();
  const initials = `${character.firstName.charAt(0)}${character.surname.charAt(0)}`.toUpperCase();
  const zoneLabel = isFallen
    ? character.fallenZone || lastZone || "Unknown Zone"
    : lastZone || "Azeroth";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          backgroundColor: "#0b0d12",
          padding: "36px",
          fontFamily: "sans-serif",
          color: "#f1ede4",
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            backgroundColor: cardBg,
            border: `2px solid ${borderColor}`,
            borderRadius: "24px",
            padding: "40px 48px",
          }}
        >
          {/* Top Header */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div
              style={{
                display: "flex",
                fontSize: "19px",
                letterSpacing: "3px",
                color: accentColor,
                fontWeight: 700,
              }}
            >
              HEARTH &amp; TRAIL • WOW: FOREVER
            </div>
            <div
              style={{
                display: "flex",
                padding: "8px 18px",
                borderRadius: "999px",
                border: `1px solid ${character.isHardcore ? "#ef4444" : rulesetBadge.border}`,
                backgroundColor: character.isHardcore ? "#450a0a" : rulesetBadge.bg,
                color: character.isHardcore ? "#fecaca" : rulesetBadge.text,
                fontSize: "16px",
                fontWeight: 700,
                letterSpacing: "1px",
              }}
            >
              {badgeText}
            </div>
          </div>

          {/* Center Character Identity */}
          <div style={{ display: "flex", alignItems: "center", gap: "34px" }}>
            {avatarDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarDataUrl}
                width={138}
                height={138}
                alt={fullName}
                style={{
                  borderRadius: "20px",
                  border: `3px solid ${accentColor}`,
                  objectFit: "cover",
                }}
              />
            ) : (
              <div
                style={{
                  width: "138px",
                  height: "138px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: "20px",
                  border: `3px solid ${accentColor}`,
                  backgroundColor: "#0b0d12",
                  color: classColor,
                  fontSize: "48px",
                  fontWeight: 800,
                }}
              >
                {initials || "HT"}
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: "10px", flex: 1 }}>
              <div
                style={{
                  display: "flex",
                  fontSize: "54px",
                  fontWeight: 800,
                  color: "#f8fafc",
                  lineHeight: 1.05,
                }}
              >
                {fullName}
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "12px", fontSize: "26px" }}>
                <div style={{ display: "flex", color: "#e2e8f0", fontWeight: 700 }}>
                  Level {effectiveLevel} {formatRaceName(character.raceFile)}
                </div>
                <div style={{ display: "flex", color: classColor, fontWeight: 700 }}>
                  {formatClassName(character.classFile)}
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "16px",
                  fontSize: "19px",
                  color: "#94a3b8",
                  letterSpacing: "1px",
                }}
              >
                <div style={{ display: "flex" }}>{character.region.toUpperCase()}</div>
                <div style={{ display: "flex" }}>•</div>
                <div style={{ display: "flex" }}>{character.faction.toUpperCase()}</div>
                <div style={{ display: "flex" }}>•</div>
                <div style={{ display: "flex" }}>
                  {character.bnetVerifiedOwner ? "Battle.net Verified" : "Local Addon Chronicle"}
                </div>
              </div>

              {isFallen && character.fallenEpitaph && (
                <div
                  style={{
                    display: "flex",
                    marginTop: "6px",
                    fontSize: "20px",
                    fontStyle: "italic",
                    color: "#fecaca",
                  }}
                >
                  &ldquo;{character.fallenEpitaph.slice(0, 110)}&rdquo;
                </div>
              )}
            </div>
          </div>

          {/* Bottom Stats Bar */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderTop: "1px solid rgba(255,255,255,0.12)",
              paddingTop: "22px",
              gap: "20px",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <div style={{ display: "flex", fontSize: "14px", color: "#94a3b8", letterSpacing: "1px" }}>
                LEVEL
              </div>
              <div style={{ display: "flex", fontSize: "24px", fontWeight: 700, color: "#d4af37" }}>
                {effectiveLevel}
              </div>
            </div>

            {typeof summaryStats?.bossKills === "number" ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <div style={{ display: "flex", fontSize: "14px", color: "#94a3b8", letterSpacing: "1px" }}>
                  BOSS KILLS
                </div>
                <div style={{ display: "flex", fontSize: "24px", fontWeight: 700, color: "#fbbf24" }}>
                  {summaryStats.bossKills}
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <div style={{ display: "flex", fontSize: "14px", color: "#94a3b8", letterSpacing: "1px" }}>
                  TIME PLAYED
                </div>
                <div style={{ display: "flex", fontSize: "24px", fontWeight: 700, color: "#f8fafc" }}>
                  {formatPlayed(character.totalPlayedSeconds)}
                </div>
              </div>
            )}

            {typeof summaryStats?.totalDeaths === "number" ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <div style={{ display: "flex", fontSize: "14px", color: "#94a3b8", letterSpacing: "1px" }}>
                  DEATHS
                </div>
                <div
                  style={{
                    display: "flex",
                    fontSize: "24px",
                    fontWeight: 700,
                    color: summaryStats.totalDeaths > 0 ? "#f87171" : "#34d399",
                  }}
                >
                  {summaryStats.totalDeaths}
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <div style={{ display: "flex", fontSize: "14px", color: "#94a3b8", letterSpacing: "1px" }}>
                  {isFallen ? "FINAL TREASURY" : "GOLD ON HAND"}
                </div>
                <div style={{ display: "flex", fontSize: "24px", fontWeight: 700, color: "#d4af37" }}>
                  {formatCopperText(character.currentMoneyCopper)}
                </div>
              </div>
            )}

            {summaryStats?.topLootName ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "4px", maxWidth: "360px" }}>
                <div style={{ display: "flex", fontSize: "14px", color: "#94a3b8", letterSpacing: "1px" }}>
                  TOP LOOT
                </div>
                <div
                  style={{
                    display: "flex",
                    fontSize: "22px",
                    fontWeight: 700,
                    color: LOOT_QUALITY_HEX[summaryStats.topLootQuality ?? 3] ?? "#e2e8f0",
                  }}
                >
                  {summaryStats.topLootName.slice(0, 28)}
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <div style={{ display: "flex", fontSize: "14px", color: "#94a3b8", letterSpacing: "1px" }}>
                  {isFallen ? "FALLEN LOCATION" : "LAST SEEN"}
                </div>
                <div
                  style={{
                    display: "flex",
                    fontSize: "24px",
                    fontWeight: 700,
                    color: isFallen ? "#fca5a5" : "#e2e8f0",
                  }}
                >
                  {zoneLabel}
                </div>
              </div>
            )}

            {isFallen && character.fallenKiller && (
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <div style={{ display: "flex", fontSize: "14px", color: "#94a3b8", letterSpacing: "1px" }}>
                  SLAIN BY
                </div>
                <div style={{ display: "flex", fontSize: "24px", fontWeight: 700, color: "#f87171" }}>
                  {character.fallenKiller}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      headers: { "Cache-Control": OG_CACHE_CONTROL },
    },
  );
}

export function renderFallenHallOgCard(stats: {
  totalFallen: number;
  latestHeroName?: string;
  latestHeroLevel?: number | null;
  latestHeroZone?: string | null;
}): ImageResponse {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          backgroundColor: "#0b0d12",
          padding: "36px",
          fontFamily: "sans-serif",
          color: "#f1ede4",
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            backgroundColor: "#170c0f",
            border: "2px solid #991b1b",
            borderRadius: "24px",
            padding: "44px 52px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div
              style={{
                display: "flex",
                fontSize: "20px",
                letterSpacing: "3px",
                color: "#f87171",
                fontWeight: 700,
              }}
            >
              HEARTH &amp; TRAIL • HARDCORE MEMORIAL
            </div>
            <div
              style={{
                display: "flex",
                padding: "8px 18px",
                borderRadius: "999px",
                border: "1px solid #ef4444",
                backgroundColor: "#450a0a",
                color: "#fecaca",
                fontSize: "16px",
                fontWeight: 700,
              }}
            >
              {stats.totalFallen} FALLEN HEROES
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div style={{ display: "flex", fontSize: "64px", fontWeight: 800, color: "#fef2f2" }}>
              Hall of the Fallen
            </div>
            <div style={{ display: "flex", fontSize: "26px", color: "#cbd5e1", lineHeight: 1.4 }}>
              Permanent memorials honoring World of Warcraft: Forever Hardcore adventurers who fell in the line of duty.
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderTop: "1px solid rgba(255,255,255,0.12)",
              paddingTop: "22px",
              fontSize: "20px",
            }}
          >
            <div style={{ display: "flex", color: "#fca5a5" }}>
              {stats.latestHeroName
                ? `Most Recent Memorial: ${stats.latestHeroName}${stats.latestHeroLevel ? ` (Lv ${stats.latestHeroLevel})` : ""}${stats.latestHeroZone ? ` • ${stats.latestHeroZone}` : ""}`
                : "One life. Zero compromises."}
            </div>
            <div style={{ display: "flex", color: "#d4af37" }}>hearth-and-trail.vercel.app</div>
          </div>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      headers: { "Cache-Control": OG_CACHE_CONTROL },
    },
  );
}

export type MilestoneCardKind = "level" | "hc_survival" | "fallen" | "pace";

export async function renderMilestoneOgCard(params: {
  character: ChronicleCharacterDto;
  kind: MilestoneCardKind;
  level: number;
  zone: string;
  playedSeconds: number;
  killerName?: string | null;
  epitaph?: string | null;
  deathScreenshotUrl?: string | null;
}): Promise<ImageResponse> {
  const { character, kind, level, zone, playedSeconds, killerName, epitaph, deathScreenshotUrl } =
    params;
  const isFallen = kind === "fallen" || (character.isHardcore && character.hcStatus === "fallen");
  const accentColor = isFallen ? "#dc2626" : "#d4af37";
  const borderColor = isFallen ? "#991b1b" : "#8a6d29";
  const bgColor = isFallen ? "#170c0f" : "#131722";
  const classColor = getClassColor(character.classFile);
  const badge = getRulesetBadge(character.rulesetSlug);
  const shotDataUrl = await resolveSafeAvatarDataUrl(deathScreenshotUrl ?? null);
  const avatarDataUrl = !shotDataUrl
    ? await resolveSafeAvatarDataUrl(character.avatarUrl)
    : null;

  const kicker =
    kind === "fallen"
      ? "FINAL MOMENTS MEMORIAL"
      : kind === "hc_survival"
        ? "HARDCORE SURVIVAL MILESTONE"
        : kind === "pace"
          ? "LEVELING VELOCITY MILESTONE"
          : "LEVELING MILESTONE";

  const headline =
    kind === "fallen"
      ? `Fallen at Level ${level}`
      : `Reached Level ${level}`;

  const subline =
    kind === "fallen"
      ? `Slain by ${killerName || "Unknown"} in ${zone}`
      : `${zone} • ${formatPlayed(playedSeconds)} /played`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          backgroundColor: "#0b0d12",
          padding: "36px",
          fontFamily: "sans-serif",
          color: "#f1ede4",
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            backgroundColor: bgColor,
            border: `2px solid ${borderColor}`,
            borderRadius: "24px",
            padding: "40px 48px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div
              style={{
                display: "flex",
                fontSize: "18px",
                letterSpacing: "3px",
                color: accentColor,
                fontWeight: 700,
              }}
            >
              HEARTH &amp; TRAIL • {kicker}
            </div>
            <div
              style={{
                display: "flex",
                padding: "8px 18px",
                borderRadius: "999px",
                border: `1px solid ${character.isHardcore ? "#ef4444" : badge.border}`,
                backgroundColor: character.isHardcore ? "#450a0a" : badge.bg,
                color: character.isHardcore ? "#fecaca" : badge.text,
                fontSize: "15px",
                fontWeight: 700,
              }}
            >
              {badge.label.toUpperCase()}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "34px" }}>
            {shotDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={shotDataUrl}
                width={260}
                height={156}
                alt="Milestone Moment"
                style={{
                  borderRadius: "16px",
                  border: `2px solid ${accentColor}`,
                  objectFit: "cover",
                }}
              />
            ) : avatarDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarDataUrl}
                width={138}
                height={138}
                alt={character.firstName}
                style={{
                  borderRadius: "20px",
                  border: `3px solid ${accentColor}`,
                  objectFit: "cover",
                }}
              />
            ) : null}

            <div style={{ display: "flex", flexDirection: "column", gap: "10px", flex: 1 }}>
              <div style={{ display: "flex", fontSize: "24px", fontWeight: 700, color: classColor }}>
                {character.firstName} {character.surname} • {formatRaceName(character.raceFile)}{" "}
                {formatClassName(character.classFile)}
              </div>
              <div
                style={{
                  display: "flex",
                  fontSize: "58px",
                  fontWeight: 800,
                  color: isFallen ? "#fecaca" : "#f8fafc",
                  lineHeight: 1.05,
                }}
              >
                {headline}
              </div>
              <div style={{ display: "flex", fontSize: "24px", color: "#cbd5e1" }}>
                {subline}
              </div>
              {epitaph && (
                <div style={{ display: "flex", fontSize: "19px", fontStyle: "italic", color: "#fca5a5" }}>
                  &ldquo;{epitaph.slice(0, 110)}&rdquo;
                </div>
              )}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderTop: "1px solid rgba(255,255,255,0.12)",
              paddingTop: "20px",
              fontSize: "18px",
              color: "#94a3b8",
            }}
          >
            <div style={{ display: "flex" }}>
              {character.region.toUpperCase()} • {character.faction.toUpperCase()}
              {character.guildName ? ` • <${character.guildName}>` : ""}
            </div>
            <div style={{ display: "flex", color: accentColor }}>
              hearth-and-trail.vercel.app
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      headers: { "Cache-Control": OG_CACHE_CONTROL },
    },
  );
}
