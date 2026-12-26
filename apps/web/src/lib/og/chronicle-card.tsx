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
import { OgBadgePill, OgCardShell, OgStatBlock } from "./satori-primitives";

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
      <OgCardShell
        padding="44px"
        innerPadding="48px 56px"
        kicker="HEARTH & TRAIL • WOW: FOREVER"
        kickerSize="20px"
        kickerLetterSpacing="4px"
        badge={
          <OgBadgePill
            label="CHRONICLE"
            borderColor="#8a6d29"
            backgroundColor="#1a2030"
            textColor="#d4af37"
          />
        }
        footerLeft="hearth-and-trail.vercel.app"
        footerRight="World of Warcraft: Forever Companion"
        footerBorderColor="#262d3d"
        footerPaddingTop="24px"
      >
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
      </OgCardShell>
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
  topNemesis?: string | null;
  duelWins?: number;
  duelLosses?: number;
  latestTitle?: string | null;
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
      <OgCardShell
        cardBg={cardBg}
        borderColor={borderColor}
        kicker="HEARTH & TRAIL • WOW: FOREVER"
        kickerColor={accentColor}
        badge={
          <OgBadgePill
            label={badgeText}
            borderColor={character.isHardcore ? "#ef4444" : rulesetBadge.border}
            backgroundColor={character.isHardcore ? "#450a0a" : rulesetBadge.bg}
            textColor={character.isHardcore ? "#fecaca" : rulesetBadge.text}
            letterSpacing="1px"
          />
        }
        footerLeft={`${character.region.toUpperCase()} • ${character.faction.toUpperCase()}`}
        footerRight="hearth-and-trail.vercel.app"
      >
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

            {(summaryStats?.topNemesis ||
              typeof summaryStats?.duelWins === "number" ||
              summaryStats?.latestTitle) && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "10px",
                  marginTop: "4px",
                }}
              >
                {summaryStats?.topNemesis && (
                  <div
                    style={{
                      display: "flex",
                      padding: "4px 12px",
                      borderRadius: "999px",
                      border: "1px solid #9f1239",
                      backgroundColor: "#4c0519",
                      color: "#fecdd3",
                      fontSize: "15px",
                      fontWeight: 600,
                      maxWidth: "340px",
                      overflow: "hidden",
                    }}
                  >
                    Nemesis: {summaryStats.topNemesis.slice(0, 26)}
                  </div>
                )}
                {typeof summaryStats?.duelWins === "number" &&
                  typeof summaryStats?.duelLosses === "number" && (
                    <div
                      style={{
                        display: "flex",
                        padding: "4px 12px",
                        borderRadius: "999px",
                        border: "1px solid #92400e",
                        backgroundColor: "#451a03",
                        color: "#fde68a",
                        fontSize: "15px",
                        fontWeight: 600,
                      }}
                    >
                      Duels {summaryStats.duelWins}W-{summaryStats.duelLosses}L
                    </div>
                  )}
                {summaryStats?.latestTitle && (
                  <div
                    style={{
                      display: "flex",
                      padding: "4px 12px",
                      borderRadius: "999px",
                      border: "1px solid #475569",
                      backgroundColor: "#1e293b",
                      color: "#e2e8f0",
                      fontSize: "15px",
                      fontWeight: 600,
                      maxWidth: "300px",
                      overflow: "hidden",
                    }}
                  >
                    {summaryStats.latestTitle.slice(0, 24)}
                  </div>
                )}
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
          <OgStatBlock label="LEVEL" value={effectiveLevel} valueColor="#d4af37" />

          {typeof summaryStats?.bossKills === "number" ? (
            <OgStatBlock label="BOSS KILLS" value={summaryStats.bossKills} valueColor="#fbbf24" />
          ) : (
            <OgStatBlock
              label="TIME PLAYED"
              value={formatPlayed(character.totalPlayedSeconds)}
              valueColor="#f8fafc"
            />
          )}

          {typeof summaryStats?.totalDeaths === "number" ? (
            <OgStatBlock
              label="DEATHS"
              value={summaryStats.totalDeaths}
              valueColor={summaryStats.totalDeaths > 0 ? "#f87171" : "#34d399"}
            />
          ) : (
            <OgStatBlock
              label={isFallen ? "FINAL TREASURY" : "GOLD ON HAND"}
              value={formatCopperText(character.currentMoneyCopper)}
              valueColor="#d4af37"
            />
          )}

          {summaryStats?.topLootName ? (
            <OgStatBlock
              label="TOP LOOT"
              value={summaryStats.topLootName.slice(0, 28)}
              valueColor={LOOT_QUALITY_HEX[summaryStats.topLootQuality ?? 3] ?? "#e2e8f0"}
              valueFontSize="22px"
              maxWidth="360px"
            />
          ) : (
            <OgStatBlock
              label={isFallen ? "FALLEN LOCATION" : "LAST SEEN"}
              value={zoneLabel}
              valueColor={isFallen ? "#fca5a5" : "#e2e8f0"}
            />
          )}

          {isFallen && character.fallenKiller && (
            <OgStatBlock label="SLAIN BY" value={character.fallenKiller} valueColor="#f87171" />
          )}
        </div>
      </OgCardShell>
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
      <OgCardShell
        innerPadding="44px 52px"
        cardBg="#170c0f"
        borderColor="#991b1b"
        kicker="HEARTH & TRAIL • HARDCORE MEMORIAL"
        kickerColor="#f87171"
        kickerSize="20px"
        badge={
          <OgBadgePill
            label={`${stats.totalFallen} FALLEN HEROES`}
            borderColor="#ef4444"
            backgroundColor="#450a0a"
            textColor="#fecaca"
          />
        }
        footerLeft={
          <div style={{ display: "flex", color: "#fca5a5" }}>
            {stats.latestHeroName
              ? `Most Recent Memorial: ${stats.latestHeroName}${stats.latestHeroLevel ? ` (Lv ${stats.latestHeroLevel})` : ""}${stats.latestHeroZone ? ` • ${stats.latestHeroZone}` : ""}`
              : "One life. Zero compromises."}
          </div>
        }
        footerRight={<div style={{ display: "flex", color: "#d4af37" }}>hearth-and-trail.vercel.app</div>}
        footerFontSize="20px"
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ display: "flex", fontSize: "64px", fontWeight: 800, color: "#fef2f2" }}>
            Hall of the Fallen
          </div>
          <div style={{ display: "flex", fontSize: "26px", color: "#cbd5e1", lineHeight: 1.4 }}>
            Permanent memorials honoring World of Warcraft: Forever Hardcore adventurers who fell in the line of duty.
          </div>
        </div>
      </OgCardShell>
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
    kind === "fallen" ? `Fallen at Level ${level}` : `Reached Level ${level}`;

  const subline =
    kind === "fallen"
      ? `Slain by ${killerName || "Unknown"} in ${zone}`
      : `${zone} • ${formatPlayed(playedSeconds)} /played`;

  return new ImageResponse(
    (
      <OgCardShell
        cardBg={bgColor}
        borderColor={borderColor}
        kicker={`HEARTH & TRAIL • ${kicker}`}
        kickerColor={accentColor}
        kickerSize="18px"
        badge={
          <OgBadgePill
            label={badge.label.toUpperCase()}
            borderColor={character.isHardcore ? "#ef4444" : badge.border}
            backgroundColor={character.isHardcore ? "#450a0a" : badge.bg}
            textColor={character.isHardcore ? "#fecaca" : badge.text}
            fontSize="15px"
          />
        }
        footerLeft={`${character.region.toUpperCase()} • ${character.faction.toUpperCase()}${character.guildName ? ` • <${character.guildName}>` : ""}`}
        footerRight="hearth-and-trail.vercel.app"
        footerPaddingTop="20px"
      >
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
      </OgCardShell>
    ),
    {
      ...OG_SIZE,
      headers: { "Cache-Control": OG_CACHE_CONTROL },
    },
  );
}
