"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Copies text to clipboard and tracks a keyed transient "copied" state
 * with automatic unmount timer cleanup.
 */
export function useCopyToClipboard(resetDelayMs = 2000) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const copy = useCallback(
    async (text: string, key = "default"): Promise<boolean> => {
      try {
        await navigator.clipboard.writeText(text);
        setCopiedKey(key);
        clearTimer();
        timerRef.current = setTimeout(() => {
          setCopiedKey((prev) => (prev === key ? null : prev));
          timerRef.current = null;
        }, resetDelayMs);
        return true;
      } catch {
        return false;
      }
    },
    [clearTimer, resetDelayMs],
  );

  const isCopied = useCallback((key = "default") => copiedKey === key, [copiedKey]);

  return { copiedKey, isCopied, copy };
}
