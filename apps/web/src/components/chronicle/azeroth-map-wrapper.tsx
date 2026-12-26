"use client";

import dynamic from "next/dynamic";
import type {
  ChronicleBreadcrumbDto,
  ChronicleEventDto,
  ChronicleExtrasPayload,
  ChronicleScreenshotDto,
  ChronicleSnapshotDto,
  ChronicleTrailMeta,
  StaticItemDto,
} from "@/lib/chronicle/types";

const DynamicAzerothMap = dynamic(
  () => import("./azeroth-map").then((mod) => mod.AzerothMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex aspect-[3/2] w-full items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-secondary)]">
        Unrolling Azerothian atlas...
      </div>
    ),
  },
);

export interface AzerothMapWrapperProps {
  events: ChronicleEventDto[];
  screenshots: ChronicleScreenshotDto[];
  snapshots: ChronicleSnapshotDto[];
  staticItems: Record<number, StaticItemDto>;
  breadcrumbs?: ChronicleBreadcrumbDto[];
  trailMeta?: ChronicleTrailMeta;
  flightSummary?: ChronicleExtrasPayload["flightSummary"];
  activeSnapshot: ChronicleSnapshotDto | null;
  activeTimestampMs: number | null;
  isHardcoreFallen: boolean;
  focusDeathCounter: number;
  selectedEventId: string | null;
  onSelectEvent: (eventId: string) => void;
  onOpenScreenshot: (screenshotId: string) => void;
  tall?: boolean;
}

export function AzerothMapWrapper(props: AzerothMapWrapperProps) {
  return <DynamicAzerothMap {...props} />;
}
