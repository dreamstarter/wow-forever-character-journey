"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CornerBrackets } from "@/components/ui/ornaments";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

type AuthMode = "signin" | "signup" | "magic";
type SsoProvider = "battlenet" | "google" | "discord";

export interface LoginFormProps {
  nextPath: string;
  initialError?: string | null;
}

const INITIAL_ERROR_MESSAGES: Record<string, string> = {
  oauth_cancelled: "Sign-in was cancelled before completion. Try again or use email below.",
  bnet_invalid_state: "Battle.net login session expired or failed verification. Please try again.",
  bnet_missing_identity: "Battle.net did not return an account identifier. Please try again.",
  bnet_oauth_failed: "Battle.net sign-in could not be completed. Please try again.",
  bnet_not_configured: "Battle.net OAuth credentials are not configured on this server.",
  auth_callback_failed: "Authentication link expired or invalid. Please sign in again.",
};

function resolveInitialError(code?: string | null): string | null {
  if (!code) return null;
  return INITIAL_ERROR_MESSAGES[code] ?? INITIAL_ERROR_MESSAGES.auth_callback_failed!;
}

function BattleNetIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-sky-400">
      <ellipse
        cx="12"
        cy="12"
        rx="9"
        ry="3.6"
        transform="rotate(30 12 12)"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <ellipse
        cx="12"
        cy="12"
        rx="9"
        ry="3.6"
        transform="rotate(-30 12 12)"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <ellipse
        cx="12"
        cy="12"
        rx="9"
        ry="3.6"
        transform="rotate(90 12 12)"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" />
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.2 14.7 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z"
      />
      <path
        fill="#34A853"
        d="M3.4 7.4l3.2 2.3C7.5 7.5 9.6 6 12 6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.2 14.7 2.2 12 2.2c-3.8 0-7.1 2.2-8.6 5.2z"
      />
      <path
        fill="#FBBC05"
        d="M12 21.8c2.6 0 4.9-.9 6.5-2.4l-3-2.5c-.8.6-1.9 1-3.5 1-3.9 0-5.2-2.6-5.5-3.9l-3.2 2.5c1.5 3.1 4.8 5.3 8.7 5.3z"
      />
      <path
        fill="#4285F4"
        d="M21.4 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.5c-.3 1.4-1.1 2.5-2 3.1l3 2.5c1.8-1.7 2.9-4.2 2.9-7.9z"
      />
    </svg>
  );
}

function DiscordIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-[#5865F2]">
      <path
        fill="currentColor"
        d="M19.3 5.3A15.8 15.8 0 0 0 15.4 4l-.5 1a14.5 14.5 0 0 0-5.8 0l-.5-1a15.8 15.8 0 0 0-3.9 1.3C2.2 9 1.5 12.6 1.8 16.2a16 16 0 0 0 4.8 2.4l1-1.6a10.4 10.4 0 0 1-1.6-.8l.4-.3a11.3 11.3 0 0 0 11.2 0l.4.3c-.5.3-1 .6-1.6.8l1 1.6a16 16 0 0 0 4.8-2.4c.4-4.2-.7-7.8-2.9-10.9zM9.2 14c-.9 0-1.6-.8-1.6-1.8s.7-1.8 1.6-1.8c.9 0 1.6.8 1.6 1.8s-.7 1.8-1.6 1.8zm5.6 0c-.9 0-1.6-.8-1.6-1.8s.7-1.8 1.6-1.8 1.6.8 1.6 1.8-.7 1.8-1.6 1.8z"
      />
    </svg>
  );
}

export function LoginForm({ nextPath, initialError }: LoginFormProps) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);
  const [ssoLoading, setSsoLoading] = useState<SsoProvider | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(() => resolveInitialError(initialError));

  const safeNext = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/sync";
  const isBusy = loading || ssoLoading !== null;

  function handleBattleNetSso() {
    setError(null);
    setMessage(null);
    setSsoLoading("battlenet");
    window.location.assign(
      `/api/auth/battlenet/login?next=${encodeURIComponent(safeNext)}`,
    );
  }

  async function handleSupabaseOAuth(provider: "google" | "discord") {
    setError(null);
    setMessage(null);
    setSsoLoading(provider);

    try {
      const supabase = createBrowserSupabaseClient();
      const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: callbackUrl,
        },
      });
      if (oauthError) {
        throw oauthError;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Single sign-on failed.";
      if (/not enabled/i.test(msg)) {
        const providerLabel = provider === "google" ? "Google" : "Discord";
        setError(
          `${providerLabel} sign-in is not yet enabled in Supabase Authentication → Providers. Enable ${providerLabel} OAuth or continue with Battle.net or email below.`,
        );
      } else {
        setError(msg);
      }
      setSsoLoading(null);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const supabase = createBrowserSupabaseClient();
      const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;

      if (mode === "magic") {
        const { error: otpError } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: {
            emailRedirectTo: callbackUrl,
          },
        });
        if (otpError) {
          throw otpError;
        }
        setMessage("Magic sign-in link sent. Check your inbox and open the link to continue.");
        return;
      }

      if (mode === "signup") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: callbackUrl,
            data: displayName.trim() ? { display_name: displayName.trim() } : undefined,
          },
        });
        if (signUpError) {
          throw signUpError;
        }
        if (data.session) {
          router.push(safeNext);
          router.refresh();
          return;
        }
        setMessage(
          "Account created. Check your email to confirm your address before signing in.",
        );
        return;
      }

      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        throw signInError;
      }

      router.push(safeNext);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative w-full max-w-md rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-xl">
      <CornerBrackets tone="gold" size="sm" />

      {/* SSO Providers */}
      <div className="space-y-2.5">
        <button
          type="button"
          onClick={handleBattleNetSso}
          disabled={isBusy}
          className="flex w-full items-center justify-between gap-3 rounded-lg border border-sky-500/45 bg-sky-950/30 px-4 py-2.5 text-sm font-medium text-sky-100 transition hover:border-sky-400/70 hover:bg-sky-950/50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className="flex items-center gap-2.5">
            <BattleNetIcon />
            <span>
              {ssoLoading === "battlenet" ? "Connecting to Battle.net..." : "Continue with Battle.net"}
            </span>
          </span>
          <span className="rounded bg-sky-900/60 px-1.5 py-0.5 font-mono text-[10px] text-sky-200">
            Auto-links Roster
          </span>
        </button>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => handleSupabaseOAuth("google")}
            disabled={isBusy}
            className="flex items-center justify-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-brass)] hover:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <GoogleIcon />
            <span>{ssoLoading === "google" ? "Redirecting..." : "Google"}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSupabaseOAuth("discord")}
            disabled={isBusy}
            className="flex items-center justify-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[#5865F2]/70 hover:bg-[#5865F2]/15 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <DiscordIcon />
            <span>{ssoLoading === "discord" ? "Redirecting..." : "Discord"}</span>
          </button>
        </div>
      </div>

      {/* Divider */}
      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-[var(--border-subtle)]" />
        <span className="font-mono text-[10px] tracking-wider text-[var(--text-secondary)] uppercase">
          Or continue with email
        </span>
        <div className="h-px flex-1 bg-[var(--border-subtle)]" />
      </div>

      <div className="mb-5 flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1 text-xs font-medium">
        {(
          [
            { id: "signin", label: "Sign In" },
            { id: "signup", label: "Create Account" },
            { id: "magic", label: "Magic Link" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setMode(tab.id);
              setError(null);
              setMessage(null);
            }}
            className={`flex-1 rounded-md px-3 py-2 transition ${
              mode === tab.id
                ? "border border-[var(--border-brass)] bg-[var(--bg-elevated)] text-[var(--accent-gold)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === "signup" && (
          <div>
            <label
              htmlFor="display-name"
              className="mb-1.5 block text-xs font-medium tracking-wide text-[var(--text-secondary)] uppercase"
            >
              Chronicle Author Name (Optional)
            </label>
            <input
              id="display-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Aldric"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/50 focus:border-[var(--border-brass)] focus:outline-none"
            />
          </div>
        )}

        <div>
          <label
            htmlFor="email"
            className="mb-1.5 block text-xs font-medium tracking-wide text-[var(--text-secondary)] uppercase"
          >
            Email Address
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="adventurer@azeroth.example"
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/50 focus:border-[var(--border-brass)] focus:outline-none"
          />
        </div>

        {mode !== "magic" && (
          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-xs font-medium tracking-wide text-[var(--text-secondary)] uppercase"
            >
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={6}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/50 focus:border-[var(--border-brass)] focus:outline-none"
            />
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-red-500/40 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-200">
            {error}
          </div>
        )}

        {message && (
          <div className="rounded-lg border border-[var(--border-brass)]/50 bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-100">
            {message}
          </div>
        )}

        <button
          type="submit"
          disabled={isBusy}
          className="w-full rounded-lg border border-[var(--border-brass)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm font-medium text-[var(--accent-gold)] transition hover:bg-[var(--border-brass)]/20 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading
            ? "Working..."
            : mode === "signin"
              ? "Sign In to Hearth and Trail"
              : mode === "signup"
                ? "Create Chronicle Account"
                : "Send Magic Link"}
        </button>
      </form>
    </div>
  );
}
