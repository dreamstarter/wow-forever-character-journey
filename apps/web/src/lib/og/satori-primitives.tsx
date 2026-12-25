import type { ReactNode } from "react";

export interface OgCardShellProps {
  padding?: string;
  innerPadding?: string;
  cardBg?: string;
  borderColor?: string;
  kicker: string;
  kickerColor?: string;
  kickerSize?: string;
  kickerLetterSpacing?: string;
  badge?: ReactNode;
  footerLeft: ReactNode;
  footerRight: ReactNode;
  footerBorderColor?: string;
  footerPaddingTop?: string;
  footerFontSize?: string;
  children: ReactNode;
}

/**
 * Shared Satori-safe outer/inner shell for 1200×630 OpenGraph cards.
 * Every multi-child container explicitly sets `display: "flex"`.
 */
export function OgCardShell({
  padding = "36px",
  innerPadding = "40px 48px",
  cardBg = "#131722",
  borderColor = "#8a6d29",
  kicker,
  kickerColor = "#d4af37",
  kickerSize = "19px",
  kickerLetterSpacing = "3px",
  badge,
  footerLeft,
  footerRight,
  footerBorderColor = "rgba(255,255,255,0.12)",
  footerPaddingTop = "22px",
  footerFontSize = "18px",
  children,
}: OgCardShellProps) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        backgroundColor: "#0b0d12",
        padding,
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
          padding: innerPadding,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div
            style={{
              display: "flex",
              fontSize: kickerSize,
              letterSpacing: kickerLetterSpacing,
              color: kickerColor,
              fontWeight: 700,
            }}
          >
            {kicker}
          </div>
          {badge}
        </div>

        {children}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: `1px solid ${footerBorderColor}`,
            paddingTop: footerPaddingTop,
            fontSize: footerFontSize,
            color: "#94a3b8",
          }}
        >
          <div style={{ display: "flex" }}>{footerLeft}</div>
          <div style={{ display: "flex", color: kickerColor }}>{footerRight}</div>
        </div>
      </div>
    </div>
  );
}

export interface OgBadgePillProps {
  label: string;
  borderColor: string;
  backgroundColor: string;
  textColor: string;
  fontSize?: string;
  letterSpacing?: string;
}

export function OgBadgePill({
  label,
  borderColor,
  backgroundColor,
  textColor,
  fontSize = "16px",
  letterSpacing,
}: OgBadgePillProps) {
  return (
    <div
      style={{
        display: "flex",
        padding: "8px 18px",
        borderRadius: "999px",
        border: `1px solid ${borderColor}`,
        backgroundColor,
        color: textColor,
        fontSize,
        fontWeight: 700,
        ...(letterSpacing ? { letterSpacing } : {}),
      }}
    >
      {label}
    </div>
  );
}

export interface OgStatBlockProps {
  label: string;
  value: string | number;
  valueColor?: string;
  valueFontSize?: string;
  maxWidth?: string;
}

export function OgStatBlock({
  label,
  value,
  valueColor = "#f8fafc",
  valueFontSize = "24px",
  maxWidth,
}: OgStatBlockProps) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "4px",
        ...(maxWidth ? { maxWidth } : {}),
      }}
    >
      <div style={{ display: "flex", fontSize: "14px", color: "#94a3b8", letterSpacing: "1px" }}>
        {label}
      </div>
      <div style={{ display: "flex", fontSize: valueFontSize, fontWeight: 700, color: valueColor }}>
        {value}
      </div>
    </div>
  );
}
