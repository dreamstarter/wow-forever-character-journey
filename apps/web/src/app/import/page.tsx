import type { Metadata } from "next";
import { ImportClient } from "@/components/import/import-client";

export const metadata: Metadata = {
  title: "Import Chronicle — Hearth and Trail",
  description:
    "Paste an HT1: export string from /hat export to preview your interactive Azeroth trail map, Level 1–60 timeline scrubber, and generate a shareable link.",
};

export default function ImportPage() {
  return <ImportClient />;
}
