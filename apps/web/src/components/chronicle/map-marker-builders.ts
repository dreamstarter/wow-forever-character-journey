import type * as Leaflet from "leaflet";
import type { ProjectedPoint } from "@hearth-and-trail/shared/coords";
import type {
  ChronicleEventDto,
  ChronicleScreenshotDto,
  StaticItemDto,
} from "@/lib/chronicle/types";

export type MapViewLevel = "world" | "continent" | "zone";

export type LayerKey =
  | "path"
  | "breadcrumbs"
  | "heatmap"
  | "flights"
  | "skullHeatmap"
  | "LEVEL_UP"
  | "BOSS_KILL"
  | "DEATH"
  | "CLOSE_CALL"
  | "LOOT"
  | "PVP_KILL"
  | "ZONE_FIRST"
  | "INSTANCE"
  | "SCREENSHOT";

export interface ProjectedEventItem {
  event: ChronicleEventDto;
  point: ProjectedPoint;
  tsMs: number;
  screenshot?: ChronicleScreenshotDto;
}

export const EVENT_LAYER_COLORS: Record<LayerKey, string> = {
  path: "#E5B85C",
  breadcrumbs: "#F59E0B",
  heatmap: "#F97316",
  flights: "#38BDF8",
  skullHeatmap: "#DC2626",
  LEVEL_UP: "#F5C451",
  BOSS_KILL: "#FB923C",
  DEATH: "#EF4444",
  CLOSE_CALL: "#FB7185",
  LOOT: "#A335EE",
  PVP_KILL: "#F43F5E",
  ZONE_FIRST: "#2DD4BF",
  INSTANCE: "#38BDF8",
  SCREENSHOT: "#10B981",
};

export const LAYER_LABELS: Array<{ key: LayerKey; label: string; dotColor: string }> = [
  { key: "path", label: "Travel Path", dotColor: EVENT_LAYER_COLORS.path },
  { key: "breadcrumbs", label: "Living Trail", dotColor: EVENT_LAYER_COLORS.breadcrumbs },
  { key: "heatmap", label: "Heatmap", dotColor: EVENT_LAYER_COLORS.heatmap },
  { key: "flights", label: "Flight Paths", dotColor: EVENT_LAYER_COLORS.flights },
  { key: "skullHeatmap", label: "Mortality", dotColor: EVENT_LAYER_COLORS.skullHeatmap },
  { key: "LEVEL_UP", label: "Level Ups", dotColor: EVENT_LAYER_COLORS.LEVEL_UP },
  { key: "BOSS_KILL", label: "Boss Kills", dotColor: EVENT_LAYER_COLORS.BOSS_KILL },
  { key: "DEATH", label: "Deaths", dotColor: EVENT_LAYER_COLORS.DEATH },
  { key: "CLOSE_CALL", label: "Close Calls", dotColor: EVENT_LAYER_COLORS.CLOSE_CALL },
  { key: "LOOT", label: "Loot", dotColor: EVENT_LAYER_COLORS.LOOT },
  { key: "PVP_KILL", label: "PvP", dotColor: EVENT_LAYER_COLORS.PVP_KILL },
  { key: "ZONE_FIRST", label: "Discovery", dotColor: EVENT_LAYER_COLORS.ZONE_FIRST },
  { key: "INSTANCE", label: "Dungeons", dotColor: EVENT_LAYER_COLORS.INSTANCE },
  { key: "SCREENSHOT", label: "Screenshots", dotColor: EVENT_LAYER_COLORS.SCREENSHOT },
];

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildContinentBadgeIcon(
  L: typeof Leaflet,
  label: string,
  count: number,
): Leaflet.DivIcon {
  return L.divIcon({
    className: "hat-continent-badge",
    html: `<div style="padding:8px 14px;border-radius:10px;background:rgba(11,14,20,0.9);border:1.5px solid #a68246;color:#f1ede4;text-align:center;box-shadow:0 8px 20px rgba(0,0,0,0.6);white-space:nowrap;cursor:pointer;">
      <div style="font-weight:700;font-size:13px;color:#e5b85c;letter-spacing:0.6px;">${escapeHtml(label)}</div>
      <div style="font-size:11px;color:#9ca7b8;margin-top:2px;">${count} event${count === 1 ? "" : "s"} • Click to open</div>
    </div>`,
    iconSize: [160, 48],
    iconAnchor: [80, 24],
  });
}

export function buildPortalMarkerIcon(
  L: typeof Leaflet,
  count: number,
  isFutureAll: boolean,
): Leaflet.DivIcon {
  return L.divIcon({
    className: "hat-map-pin",
    html: `<div style="display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:9999px;background:#0c2238;border:2px solid #38BDF8;color:#bae6fd;font-size:10px;font-weight:700;opacity:${isFutureAll ? 0.35 : 0.96};box-shadow:0 0 12px rgba(56,189,248,0.5);">◈${count > 1 ? `<span style="position:absolute;top:-5px;right:-6px;background:#0b0e14;border:1px solid #38BDF8;border-radius:999px;padding:0 4px;font-size:9px;color:#e0f2fe;">${count}</span>` : ""}</div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

export function buildPortalPopupHtml(group: {
  label: string;
  zoneName: string;
  items: ProjectedEventItem[];
}): string {
  const listHtml = group.items
    .slice(0, 6)
    .map(
      (it) =>
        `<div style="font-size:11px;color:#9ca7b8;">• Lv ${it.event.level} ${escapeHtml(it.event.eventType)}</div>`,
    )
    .join("");

  return `<div style="min-width:170px;">
    <div style="font-weight:700;color:#38BDF8;margin-bottom:4px;">${escapeHtml(group.label)}</div>
    <div style="font-size:11px;color:#f1ede4;margin-bottom:4px;">Entrance in ${escapeHtml(group.zoneName)}</div>
    ${listHtml}
  </div>`;
}

export function buildEventMarkerIcon(
  L: typeof Leaflet,
  event: ChronicleEventDto,
  hasShot: boolean,
  opacity: number,
  isHardcoreFallen: boolean,
): Leaflet.DivIcon {
  const isDeath = event.eventType === "DEATH";
  const isCloseCall = event.eventType === "CLOSE_CALL";
  const isLevel = event.eventType === "LEVEL_UP";
  const isBoss = event.eventType === "BOSS_KILL";
  const isLoot = event.eventType === "LOOT" || event.eventType === "RARE_DROP";
  const isPvp = event.eventType === "PVP_KILL";
  const isZoneFirst = event.eventType === "ZONE_FIRST";
  const isQuestMilestone = event.eventType === "QUEST_MILESTONE";

  let markerHtml = `<div style="width:12px;height:12px;border-radius:9999px;background:#E5B85C;border:2px solid #0b0e14;opacity:${opacity};box-shadow:0 2px 6px rgba(0,0,0,0.7);"></div>`;
  let size: [number, number] = [14, 14];

  if (isDeath) {
    const glow = isHardcoreFallen
      ? "box-shadow:0 0 18px rgba(239,68,68,0.85);"
      : "box-shadow:0 0 8px rgba(239,68,68,0.6);";
    markerHtml = `<div class="${isHardcoreFallen ? "hat-beacon-ring" : ""}" style="display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:9999px;background:#450a0a;border:2px solid #ef4444;color:#fecaca;font-size:13px;opacity:${opacity};${glow}">☠</div>`;
    size = [24, 24];
  } else if (isCloseCall) {
    markerHtml = `<div style="display:flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:9999px;background:#4c0519;border:2px solid #fb7185;color:#ffe4e6;font-size:11px;font-weight:700;opacity:${opacity};box-shadow:0 0 12px rgba(251,113,133,0.7);">♥</div>`;
    size = [20, 20];
  } else if (isBoss) {
    markerHtml = `<div style="display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:9999px;background:#431407;border:2px solid #fb923c;color:#fed7aa;font-size:12px;font-weight:700;opacity:${opacity};box-shadow:0 0 12px rgba(251,146,60,0.65);">♛</div>`;
    size = [24, 24];
  } else if (isLevel) {
    markerHtml = `<div style="display:flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:9999px;background:#2a1f0b;border:2px solid #E5B85C;color:#F5C451;font-size:11px;font-weight:700;opacity:${opacity};box-shadow:0 2px 8px rgba(0,0,0,0.75);">★</div>`;
    size = [20, 20];
  } else if (isPvp) {
    markerHtml = `<div style="display:flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:9999px;background:#4c0519;border:1.5px solid #f43f5e;color:#fecdd3;font-size:10px;opacity:${opacity};box-shadow:0 2px 6px rgba(0,0,0,0.7);">⚔</div>`;
    size = [18, 18];
  } else if (isZoneFirst) {
    markerHtml = `<div style="display:flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:9999px;background:#042f2e;border:1.5px solid #2dd4bf;color:#ccfbf1;font-size:10px;opacity:${opacity};box-shadow:0 2px 6px rgba(0,0,0,0.7);">◎</div>`;
    size = [18, 18];
  } else if (isQuestMilestone) {
    markerHtml = `<div style="display:flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:9999px;background:#451a03;border:1.5px solid #f59e0b;color:#fde68a;font-size:10px;opacity:${opacity};box-shadow:0 2px 6px rgba(0,0,0,0.7);">!</div>`;
    size = [16, 16];
  } else if (hasShot) {
    markerHtml = `<div style="display:flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:6px;background:#064e3b;border:1.5px solid #10B981;color:#d1fae5;font-size:10px;opacity:${opacity};box-shadow:0 2px 6px rgba(0,0,0,0.7);">📷</div>`;
    size = [18, 18];
  } else if (isLoot) {
    const isEpic = Number(event.payload?.quality ?? 0) >= 4;
    const borderCol = isEpic ? "#c084fc" : "#38bdf8";
    markerHtml = `<div style="display:flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:9999px;background:#3b0764;border:1.5px solid ${borderCol};color:#f3e8ff;font-size:10px;opacity:${opacity};box-shadow:0 2px 6px rgba(0,0,0,0.75);">✦</div>`;
    size = [16, 16];
  }

  return L.divIcon({
    className: "hat-map-pin",
    html: markerHtml,
    iconSize: size,
    iconAnchor: [size[0] / 2, size[1] / 2],
  });
}

export function buildEventPopupElement(
  item: ProjectedEventItem,
  staticItems: Record<number, StaticItemDto>,
  onOpenScreenshot: (screenshotId: string) => void,
): HTMLDivElement {
  const { event, point, screenshot } = item;
  const isDeath = event.eventType === "DEATH";
  const isCloseCall = event.eventType === "CLOSE_CALL";
  const isLevel = event.eventType === "LEVEL_UP";
  const isBoss = event.eventType === "BOSS_KILL";
  const isPvp = event.eventType === "PVP_KILL";
  const isZoneFirst = event.eventType === "ZONE_FIRST";
  const isQuestMilestone = event.eventType === "QUEST_MILESTONE";

  const lootItemId =
    typeof event.payload?.itemId === "number" ? event.payload.itemId : null;
  const itemMeta = lootItemId ? staticItems[lootItemId] : undefined;
  const itemName =
    itemMeta?.name ??
    (typeof event.payload?.itemName === "string" ? event.payload.itemName : null);
  const killer =
    typeof event.payload?.killerName === "string" && event.payload.killerName
      ? event.payload.killerName
      : null;
  const bossName =
    typeof event.payload?.encounterName === "string" && event.payload.encounterName
      ? event.payload.encounterName
      : event.note;
  const partyList = Array.isArray(event.payload?.party)
    ? (event.payload.party as Array<{ name?: string; class?: string; guild?: string }>)
    : [];
  const partyHtml =
    partyList.length > 0
      ? `<div style="font-size:10px;color:#cbd5e1;margin-top:4px;border-top:1px solid rgba(255,255,255,0.12);padding-top:4px;">Party (${partyList.length}): ${partyList
          .slice(0, 8)
          .map((m) => escapeHtml(m.name ?? "Ally"))
          .join(", ")}${partyList.length > 8 ? ` +${partyList.length - 8}` : ""}</div>`
      : "";

  const closeCallHpPct =
    typeof event.payload?.hpPct === "number" && Number.isFinite(event.payload.hpPct)
      ? event.payload.hpPct.toFixed(1)
      : null;
  const closeCallTarget =
    typeof event.payload?.targetName === "string" && event.payload.targetName.trim()
      ? event.payload.targetName.trim()
      : null;

  const title = isDeath
    ? `Fallen at Level ${event.level}`
    : isCloseCall
      ? `Close Call! Survived at ${closeCallHpPct ?? "≤15"}% HP`
      : isBoss
        ? `Boss Slain: ${bossName ?? "Encounter"}`
        : isLevel
          ? `Reached Level ${event.level}`
          : isPvp
            ? `PvP Kill: ${event.note ?? "Honorable Kill"}`
            : isZoneFirst
              ? `Discovered ${event.zoneName ?? point.zoneName}`
              : isQuestMilestone
                ? `Milestone: ${event.note ?? "Dungeon Quest"}`
                : itemName
                  ? `Looted ${itemName}`
                  : event.eventType;

  const popupEl = document.createElement("div");
  popupEl.style.minWidth = "180px";
  popupEl.innerHTML = `
    <div style="font-weight:700;color:${isDeath ? "#fca5a5" : isCloseCall ? "#fda4af" : isBoss ? "#fdba74" : isZoneFirst ? "#5eead4" : "#e5b85c"};margin-bottom:3px;">${escapeHtml(title)}</div>
    <div style="font-size:11px;color:#f1ede4;">${escapeHtml(event.zoneName ?? point.zoneName)}${
      event.coordX !== null && event.coordY !== null
        ? ` (${event.coordX.toFixed(1)}, ${event.coordY.toFixed(1)})`
        : ""
    }</div>
    ${killer ? `<div style="font-size:11px;color:#fca5a5;margin-top:2px;">Slain by ${escapeHtml(killer)}</div>` : ""}
    ${isCloseCall && closeCallTarget ? `<div style="font-size:11px;color:#fda4af;margin-top:2px;">vs ${escapeHtml(closeCallTarget)}</div>` : ""}
    ${partyHtml}
    <div style="font-size:10px;color:#9ca7b8;margin-top:4px;">${new Date(event.occurredAt).toLocaleString()}</div>
  `;

  if (screenshot?.signedUrl) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "Open Screenshot";
    btn.style.cssText =
      "margin-top:6px;padding:3px 8px;border-radius:4px;background:#1a2130;border:1px solid #a68246;color:#e5b85c;font-size:11px;cursor:pointer;";
    btn.onclick = () => onOpenScreenshot(screenshot.id);
    popupEl.appendChild(btn);
  }

  return popupEl;
}

export function buildBeaconIcon(
  L: typeof Leaflet,
  isDeathSnapshot: boolean,
): Leaflet.DivIcon {
  return L.divIcon({
    className: "hat-position-beacon",
    html: `<div class="hat-beacon-ring" style="width:26px;height:26px;border-radius:9999px;border:2px solid ${
      isDeathSnapshot ? "#ef4444" : "#E5B85C"
    };background:${
      isDeathSnapshot ? "rgba(239,68,68,0.28)" : "rgba(229,184,92,0.26)"
    };display:flex;align-items:center;justify-content:center;box-shadow:0 0 18px ${
      isDeathSnapshot ? "rgba(239,68,68,0.85)" : "rgba(229,184,92,0.85)"
    };"><div style="width:9px;height:9px;border-radius:9999px;background:${
      isDeathSnapshot ? "#fecaca" : "#fef08a"
    };"></div></div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}
