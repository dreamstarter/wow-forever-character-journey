import { ImageResponse } from "next/og";
import type { ProfileTheme } from "@/lib/billing/entitlements";
import {
  formatClassName,
  formatCopperText,
  formatPlayed,
  formatRaceName,
  getClassColor,
  getRulesetBadge,
} from "@/lib/format/wow";
import type { JourneyPosterData } from "./poster-data";

export const POSTER_SIZE = {
  width: 1200,
  height: 1800,
};

interface PosterPalette {
  outerBg: string;
  cardBg: string;
  panelBg: string;
  border: string;
  accent: string;
  textPrimary: string;
  textSecondary: string;
}

function resolvePalette(theme: ProfileTheme, classFile: string): PosterPalette {
  if (theme === "parchment") {
    return {
      outerBg: "#1b140d",
      cardBg: "#f2e5cb",
      panelBg: "#e6d3ad",
      border: "#9a7332",
      accent: "#7c4a12",
      textPrimary: "#2b1d0e",
      textSecondary: "#5d4425",
    };
  }
  if (theme === "dark_fantasy") {
    return {
      outerBg: "#090612",
      cardBg: "#140f24",
      panelBg: "#1e1736",
      border: "#7c3aed",
      accent: "#c4b5fd",
      textPrimary: "#f5f3ff",
      textSecondary: "#a78bfa",
    };
  }
  if (theme === "class_themed") {
    const classColor = getClassColor(classFile);
    return {
      outerBg: "#090d14",
      cardBg: "#111827",
      panelBg: "#1a2438",
      border: classColor,
      accent: classColor,
      textPrimary: "#f8fafc",
      textSecondary: "#94a3b8",
    };
  }
  return {
    outerBg: "#0b0d12",
    cardBg: "#131722",
    panelBg: "#1a2030",
    border: "#9a7836",
    accent: "#e5b85c",
    textPrimary: "#f8fafc",
    textSecondary: "#94a3b8",
  };
}

const LOOT_COLORS: Record<number, string> = {
  2: "#16a34a",
  3: "#0284c7",
  4: "#9333ea",
  5: "#ea580c",
};

export function renderJourneyPosterPng(
  data: JourneyPosterData,
  options: { theme: ProfileTheme; watermarked: boolean },
): ImageResponse {
  const pal = resolvePalette(options.theme, data.classFile);
  const classColor = getClassColor(data.classFile);
  const rulesetLabel = getRulesetBadge(data.rulesetSlug).label.toUpperCase();
  const isParchment = options.theme === "parchment";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          backgroundColor: pal.outerBg,
          padding: "48px",
          fontFamily: "sans-serif",
          color: pal.textPrimary,
          position: "relative",
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            backgroundColor: pal.cardBg,
            border: `4px solid ${pal.border}`,
            borderRadius: "28px",
            padding: "56px 60px",
          }}
        >
          {/* Header Crest */}
          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div
                style={{
                  display: "flex",
                  fontSize: "20px",
                  letterSpacing: "4px",
                  fontWeight: 700,
                  color: pal.accent,
                }}
              >
                HEARTH &amp; TRAIL • LEVEL 1–{Math.max(60, data.level)} JOURNEY
              </div>
              <div
                style={{
                  display: "flex",
                  padding: "8px 20px",
                  borderRadius: "999px",
                  border: `2px solid ${data.isHardcore ? "#dc2626" : pal.border}`,
                  backgroundColor: data.isHardcore ? "#450a0a" : pal.panelBg,
                  color: data.isHardcore ? "#fecaca" : pal.accent,
                  fontSize: "18px",
                  fontWeight: 700,
                }}
              >
                {data.isHardcore ? (data.isFallen ? "HARDCORE • FALLEN" : "HARDCORE • ALIVE") : rulesetLabel}
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "10px" }}>
              <div style={{ display: "flex", fontSize: "74px", fontWeight: 800, lineHeight: 1.05 }}>
                {data.characterName}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "16px", fontSize: "30px" }}>
                <div style={{ display: "flex", color: pal.textSecondary, fontWeight: 600 }}>
                  Level {data.level} {formatRaceName(data.raceFile)}
                </div>
                <div style={{ display: "flex", color: isParchment ? pal.accent : classColor, fontWeight: 700 }}>
                  {formatClassName(data.classFile)}
                </div>
              </div>
              <div style={{ display: "flex", gap: "14px", fontSize: "21px", color: pal.textSecondary }}>
                <div style={{ display: "flex" }}>{data.region.toUpperCase()}</div>
                <div style={{ display: "flex" }}>•</div>
                <div style={{ display: "flex" }}>{data.faction.toUpperCase()}</div>
                {data.guildName && (
                  <div style={{ display: "flex" }}>• &lt;{data.guildName}&gt;</div>
                )}
              </div>
            </div>
          </div>

          {/* KPI Strip */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              backgroundColor: pal.panelBg,
              border: `2px solid ${pal.border}`,
              borderRadius: "20px",
              padding: "30px 36px",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <div style={{ display: "flex", fontSize: "15px", color: pal.textSecondary, letterSpacing: "2px" }}>
                TIME PLAYED
              </div>
              <div style={{ display: "flex", fontSize: "34px", fontWeight: 800 }}>
                {formatPlayed(data.totalPlayedSeconds)}
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <div style={{ display: "flex", fontSize: "15px", color: pal.textSecondary, letterSpacing: "2px" }}>
                BOSS KILLS
              </div>
              <div style={{ display: "flex", fontSize: "34px", fontWeight: 800, color: pal.accent }}>
                {data.totalBossKills}
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <div style={{ display: "flex", fontSize: "15px", color: pal.textSecondary, letterSpacing: "2px" }}>
                DEATHS
              </div>
              <div
                style={{
                  display: "flex",
                  fontSize: "34px",
                  fontWeight: 800,
                  color: data.totalDeaths > 0 ? "#dc2626" : "#16a34a",
                }}
              >
                {data.totalDeaths}
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <div style={{ display: "flex", fontSize: "15px", color: pal.textSecondary, letterSpacing: "2px" }}>
                GOLD
              </div>
              <div style={{ display: "flex", fontSize: "30px", fontWeight: 800, color: pal.accent }}>
                {formatCopperText(data.currentMoneyCopper)}
              </div>
            </div>
          </div>

          {/* Journey Route Strip */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "18px",
              backgroundColor: pal.panelBg,
              border: `2px solid ${pal.border}`,
              borderRadius: "20px",
              padding: "30px 36px",
            }}
          >
            <div style={{ display: "flex", fontSize: "18px", fontWeight: 700, letterSpacing: "3px", color: pal.accent }}>
              MAP TRAIL MILESTONES
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}>
              {(data.routeStops.length > 0 ? data.routeStops : [{ zone: "Azeroth", level: data.level }]).map(
                (stop, i) => (
                  <div
                    key={`${stop.zone}-${i}`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      padding: "10px 18px",
                      borderRadius: "999px",
                      border: `1.5px solid ${pal.border}`,
                      backgroundColor: pal.cardBg,
                      fontSize: "20px",
                      fontWeight: 600,
                    }}
                  >
                    <div style={{ display: "flex", color: pal.accent, fontWeight: 800 }}>
                      Lv {stop.level}
                    </div>
                    <div style={{ display: "flex" }}>{stop.zone}</div>
                  </div>
                ),
              )}
            </div>
          </div>

          {/* Two-Column Details: Bosses + Loot */}
          <div style={{ display: "flex", gap: "24px" }}>
            <div
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                gap: "16px",
                backgroundColor: pal.panelBg,
                border: `2px solid ${pal.border}`,
                borderRadius: "20px",
                padding: "28px 32px",
              }}
            >
              <div style={{ display: "flex", fontSize: "17px", fontWeight: 700, letterSpacing: "2px", color: pal.accent }}>
                BOSSES SLAIN
              </div>
              {data.topBosses.length > 0 ? (
                data.topBosses.map((boss, i) => (
                  <div
                    key={`${boss.name}-${i}`}
                    style={{ display: "flex", justifyContent: "space-between", fontSize: "22px" }}
                  >
                    <div style={{ display: "flex", fontWeight: 700 }}>{boss.name.slice(0, 26)}</div>
                    <div style={{ display: "flex", color: pal.textSecondary }}>Lv {boss.level}</div>
                  </div>
                ))
              ) : (
                <div style={{ display: "flex", fontSize: "20px", color: pal.textSecondary }}>
                  Adventures awaiting boss encounters.
                </div>
              )}
            </div>

            <div
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                gap: "16px",
                backgroundColor: pal.panelBg,
                border: `2px solid ${pal.border}`,
                borderRadius: "20px",
                padding: "28px 32px",
              }}
            >
              <div style={{ display: "flex", fontSize: "17px", fontWeight: 700, letterSpacing: "2px", color: pal.accent }}>
                ICONIC LOOT
              </div>
              {data.iconicLoot.length > 0 ? (
                data.iconicLoot.map((item, i) => (
                  <div
                    key={`${item.name}-${i}`}
                    style={{ display: "flex", justifyContent: "space-between", fontSize: "22px" }}
                  >
                    <div
                      style={{
                        display: "flex",
                        fontWeight: 700,
                        color: LOOT_COLORS[item.quality] ?? pal.textPrimary,
                      }}
                    >
                      {item.name.slice(0, 26)}
                    </div>
                    <div style={{ display: "flex", color: pal.textSecondary }}>Lv {item.level}</div>
                  </div>
                ))
              ) : (
                <div style={{ display: "flex", fontSize: "20px", color: pal.textSecondary }}>
                  Rare drops will appear here.
                </div>
              )}
            </div>
          </div>

          {/* Top Allies */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "16px",
              backgroundColor: pal.panelBg,
              border: `2px solid ${pal.border}`,
              borderRadius: "20px",
              padding: "28px 36px",
            }}
          >
            <div style={{ display: "flex", fontSize: "17px", fontWeight: 700, letterSpacing: "2px", color: pal.accent }}>
              TOP ALLIES
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "16px" }}>
              {data.topAllies.length > 0 ? (
                data.topAllies.map((ally, i) => (
                  <div
                    key={`${ally.name}-${i}`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      padding: "10px 18px",
                      borderRadius: "14px",
                      border: `1.5px solid ${pal.border}`,
                      backgroundColor: pal.cardBg,
                      fontSize: "21px",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        fontWeight: 700,
                        color: isParchment ? pal.textPrimary : getClassColor(ally.classFile),
                      }}
                    >
                      {ally.name}
                    </div>
                    <div style={{ display: "flex", color: pal.textSecondary, fontSize: "18px" }}>
                      ×{ally.count}
                    </div>
                  </div>
                ))
              ) : (
                <div style={{ display: "flex", fontSize: "20px", color: pal.textSecondary }}>
                  Solo Chronicle — party up on bosses to record allies.
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              borderTop: `2px solid ${pal.border}`,
              paddingTop: "22px",
              fontSize: "20px",
              color: pal.textSecondary,
            }}
          >
            <div style={{ display: "flex" }}>hearth-and-trail.vercel.app</div>
            <div style={{ display: "flex", color: pal.accent, fontWeight: 700 }}>
              Forever Chronicle Keepsake Edition
            </div>
          </div>
        </div>

        {options.watermarked && (
          <div
            style={{
              position: "absolute",
              top: "780px",
              left: "120px",
              right: "120px",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              padding: "24px 40px",
              borderRadius: "20px",
              backgroundColor: "rgba(0,0,0,0.55)",
              border: "3px solid rgba(229,184,92,0.8)",
              color: "#fef3c7",
              fontSize: "44px",
              fontWeight: 800,
              letterSpacing: "6px",
            }}
          >
            PREVIEW — UNLOCK HD POSTER
          </div>
        )}
      </div>
    ),
    {
      ...POSTER_SIZE,
      headers: {
        "Cache-Control": options.watermarked
          ? "private, max-age=60"
          : "private, max-age=300",
      },
    },
  );
}
