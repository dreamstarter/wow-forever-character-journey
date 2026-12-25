"use client";

import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

interface ImageLightboxModalProps {
  src: string;
  alt: string;
  onClose: () => void;
  ariaLabel?: string;
  footer?: ReactNode;
}

/**
 * Accessible screenshot lightbox overlay with Escape-key and backdrop dismissal.
 */
export function ImageLightboxModal({
  src,
  alt,
  onClose,
  ariaLabel = "Screenshot preview",
  footer,
}: ImageLightboxModalProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-4xl overflow-hidden rounded-xl border border-[var(--border-brass)] bg-[var(--bg-surface)] shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close preview"
          className="absolute top-3 right-3 z-10 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-black/70 text-[var(--text-primary)] transition hover:border-[var(--border-brass)] hover:text-[var(--accent-gold)]"
        >
          <X className="h-4 w-4" />
        </button>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className="max-h-[75vh] w-full bg-black object-contain" />

        {footer && (
          <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
