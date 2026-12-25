"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import type { GuildMuseumAdminMeta, GuildMuseumPublicMeta } from "@/lib/guild/types";

interface GuildMuseumSettingsFormProps {
  museum: GuildMuseumPublicMeta;
  adminMeta: GuildMuseumAdminMeta | null;
  sendingTest: boolean;
  onSendTestRecap: () => void;
  onSaved: (
    museumPatch: {
      motto: string | null;
      bannerUrl: string | null;
      accentColor: string | null;
      isPrivate: boolean;
    },
    adminPatch: {
      discordChannelLabel: string | null;
      discordAutoRecap: boolean;
      webhookConfigured: boolean;
      maskedWebhookUrl?: string | null;
    },
  ) => void;
  onError: (message: string | null) => void;
  onNotice: (message: string | null) => void;
}

export function GuildMuseumSettingsForm({
  museum,
  adminMeta,
  sendingTest,
  onSendTestRecap,
  onSaved,
  onError,
  onNotice,
}: GuildMuseumSettingsFormProps) {
  const [motto, setMotto] = useState(museum.motto ?? "");
  const [bannerUrl, setBannerUrl] = useState(museum.bannerUrl ?? "");
  const [accentColor, setAccentColor] = useState(museum.accentColor ?? "#e5b85c");
  const [isPrivate, setIsPrivate] = useState(museum.isPrivate);
  const [webhookInput, setWebhookInput] = useState("");
  const [channelLabel, setChannelLabel] = useState(adminMeta?.discordChannelLabel ?? "");
  const [autoRecap, setAutoRecap] = useState(adminMeta?.discordAutoRecap ?? false);
  const [savingSettings, setSavingSettings] = useState(false);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    onError(null);
    onNotice(null);
    try {
      const payload: Record<string, unknown> = {
        motto: motto.trim() || null,
        bannerUrl: bannerUrl.trim() || null,
        accentColor: accentColor.trim() || null,
        isPrivate,
        discordChannelLabel: channelLabel.trim() || null,
        discordAutoRecap: autoRecap,
      };
      if (webhookInput.trim() !== "") {
        payload.discordWebhookUrl = webhookInput.trim();
      }
      const res = await fetch(`/api/guilds/${encodeURIComponent(museum.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        error?: string;
        museum?: {
          motto: string | null;
          bannerUrl: string | null;
          accentColor: string | null;
          isPrivate: boolean;
          discordChannelLabel: string | null;
          discordAutoRecap: boolean;
          webhookConfigured: boolean;
          maskedWebhookUrl?: string | null;
        };
      };
      if (!res.ok) {
        onError(json.error ?? "Failed to save settings.");
        return;
      }
      if (json.museum) {
        onSaved(
          {
            motto: json.museum.motto,
            bannerUrl: json.museum.bannerUrl,
            accentColor: json.museum.accentColor,
            isPrivate: json.museum.isPrivate,
          },
          {
            discordChannelLabel: json.museum.discordChannelLabel,
            discordAutoRecap: json.museum.discordAutoRecap,
            webhookConfigured: json.museum.webhookConfigured,
            maskedWebhookUrl: json.museum.maskedWebhookUrl,
          },
        );
      }
      setWebhookInput("");
      onNotice("Guild Museum settings saved.");
    } finally {
      setSavingSettings(false);
    }
  }

  return (
    <form
      onSubmit={handleSaveSettings}
      className="max-w-2xl space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6"
    >
      <div>
        <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
          Guild Museum Settings
        </h2>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Customize branding, privacy, and your encrypted Discord raid-night recap webhook.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Guild Motto
          </label>
          <input
            type="text"
            value={motto}
            onChange={(e) => setMotto(e.target.value)}
            maxLength={200}
            placeholder="For the Hearth!"
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Accent Color (Hex)
          </label>
          <input
            type="text"
            value={accentColor}
            onChange={(e) => setAccentColor(e.target.value)}
            placeholder="#e5b85c"
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
          />
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
          Custom Banner URL (HTTPS • Guild Museum Plan)
        </label>
        <input
          type="url"
          value={bannerUrl}
          onChange={(e) => setBannerUrl(e.target.value)}
          placeholder="https://..."
          className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
        />
      </div>

      <label className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
        <input
          type="checkbox"
          checked={isPrivate}
          onChange={(e) => setIsPrivate(e.target.checked)}
          className="accent-[#e5b85c]"
        />
        Private Guild Museum (members &amp; officers only • Guild Museum Plan)
      </label>

      <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
        <div className="text-xs font-semibold tracking-wider text-[var(--accent-gold)] uppercase">
          Discord Raid-Night Recap Webhook
        </div>
        {adminMeta?.webhookConfigured && (
          <div className="rounded-lg border border-emerald-700/40 bg-emerald-950/20 px-3 py-2 font-mono text-[11px] text-emerald-200">
            Configured: {adminMeta.maskedWebhookUrl}
          </div>
        )}
        <div>
          <label className="mb-1 block text-xs text-[var(--text-secondary)]">
            New Webhook URL (encrypted with AES-256-GCM; leave blank to keep current)
          </label>
          <input
            type="password"
            value={webhookInput}
            onChange={(e) => setWebhookInput(e.target.value)}
            placeholder="https://discord.com/api/webhooks/..."
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">
              Channel Label
            </label>
            <input
              type="text"
              value={channelLabel}
              onChange={(e) => setChannelLabel(e.target.value)}
              placeholder="#raid-recaps"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
          </div>
          <label className="flex items-center gap-2 self-end pb-2 text-xs text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={autoRecap}
              onChange={(e) => setAutoRecap(e.target.checked)}
              className="accent-[#e5b85c]"
            />
            Enable auto-recap flag (Pro)
          </label>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-2">
        <button
          type="submit"
          disabled={savingSettings}
          className="rounded-xl bg-[var(--accent-gold)] px-4 py-2 text-xs font-bold text-[#0b0e14] hover:brightness-110 disabled:opacity-60"
        >
          {savingSettings ? "Saving..." : "Save Settings"}
        </button>
        {adminMeta?.webhookConfigured && (
          <button
            type="button"
            disabled={sendingTest}
            onClick={onSendTestRecap}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-brass)] bg-[var(--bg-canvas)] px-4 py-2 text-xs font-semibold text-[var(--accent-gold)] hover:bg-[var(--bg-elevated)]"
          >
            <Send className="h-3.5 w-3.5" />
            Send Test Recap
          </button>
        )}
      </div>
    </form>
  );
}
