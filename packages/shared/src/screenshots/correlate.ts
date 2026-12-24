export type ParsedScreenshotFilename =
  | {
      matched: true;
      localDate: Date;
      epochSeconds: number;
      extension: string;
    }
  | {
      matched: false;
    };

export interface ScreenshotCandidateFile {
  id?: string;
  filename: string;
  lastModifiedMs?: number;
}

export interface CorrelatableEvent {
  id?: string | number;
  eventHash?: string;
  type: string;
  ts: number;
  screenshotRequestedAt?: number;
  screenshotHint?: string;
  level?: number;
  zone?: string;
}

export interface MatchedScreenshot<
  F extends ScreenshotCandidateFile,
  E extends CorrelatableEvent,
> {
  file: F;
  event: E;
  deltaSeconds: number;
  capturedAtSeconds: number;
}

export interface UnmatchedScreenshot<F extends ScreenshotCandidateFile> {
  file: F;
  capturedAtSeconds: number | null;
}

export interface ScreenshotCorrelationResult<
  F extends ScreenshotCandidateFile,
  E extends CorrelatableEvent,
> {
  matched: Array<MatchedScreenshot<F, E>>;
  unmatched: Array<UnmatchedScreenshot<F>>;
}

const WOW_SCREENSHOT_FILENAME_RE =
  /^WoWScrnShot_(\d{2})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})\.(jpg|jpeg|png|tga)$/i;

/**
 * Returns true if `filename` (or full path) matches WoW's screenshot naming pattern.
 */
export function isWowScreenshotFilename(filename: string): boolean {
  const basename = filename.split(/[\\/]/).pop() ?? "";
  return WOW_SCREENSHOT_FILENAME_RE.test(basename);
}

/**
 * Parses a WoW screenshot filename (`WoWScrnShot_MMDDYY_HHMMSS.<ext>`) into
 * a validated local Date and UTC epoch seconds. Browser & Web-Worker safe.
 */
export function parseWowScreenshotFilename(
  filename: string,
): ParsedScreenshotFilename {
  const basename = filename.split(/[\\/]/).pop() ?? "";
  const match = WOW_SCREENSHOT_FILENAME_RE.exec(basename);
  if (!match) {
    return { matched: false };
  }

  const mm = Number.parseInt(match[1]!, 10);
  const dd = Number.parseInt(match[2]!, 10);
  const yy = Number.parseInt(match[3]!, 10);
  const hh = Number.parseInt(match[4]!, 10);
  const mi = Number.parseInt(match[5]!, 10);
  const ss = Number.parseInt(match[6]!, 10);
  const extension = match[7]!.toLowerCase();

  if (
    mm < 1 ||
    mm > 12 ||
    dd < 1 ||
    dd > 31 ||
    hh < 0 ||
    hh > 23 ||
    mi < 0 ||
    mi > 59 ||
    ss < 0 ||
    ss > 59
  ) {
    return { matched: false };
  }

  const fullYear = 2000 + yy;
  const localDate = new Date(fullYear, mm - 1, dd, hh, mi, ss);

  // Reject calendar rollovers like Feb 30 -> Mar 2
  if (
    localDate.getFullYear() !== fullYear ||
    localDate.getMonth() !== mm - 1 ||
    localDate.getDate() !== dd ||
    localDate.getHours() !== hh ||
    localDate.getMinutes() !== mi ||
    localDate.getSeconds() !== ss
  ) {
    return { matched: false };
  }

  return {
    matched: true,
    localDate,
    epochSeconds: Math.floor(localDate.getTime() / 1000),
    extension,
  };
}

function resolveCapturedAtSeconds(
  file: ScreenshotCandidateFile,
): number | null {
  const parsed = parseWowScreenshotFilename(file.filename);
  if (parsed.matched) {
    return parsed.epochSeconds;
  }

  if (
    typeof file.lastModifiedMs === "number" &&
    Number.isFinite(file.lastModifiedMs)
  ) {
    return Math.floor(file.lastModifiedMs / 1000);
  }

  return null;
}

interface CandidatePair {
  fileIndex: number;
  eventIndex: number;
  deltaSeconds: number;
  hasScreenshotRequestedAt: boolean;
  capturedAtSeconds: number;
}

/**
 * Greedily correlates screenshot files to journey events within `±windowSeconds`
 * using 1-to-1 assignment ordered by smallest delta, explicit `screenshotRequestedAt`
 * preference, and deterministic input order.
 */
export function correlateScreenshotsToEvents<
  F extends ScreenshotCandidateFile,
  E extends CorrelatableEvent,
>(
  files: F[],
  events: E[],
  windowSeconds = 5,
): ScreenshotCorrelationResult<F, E> {
  const capturedTimes = files.map((file) => resolveCapturedAtSeconds(file));
  const usedFiles = new Set<number>();
  const usedEvents = new Set<number>();
  const matchedEntries: Array<{
    fileIndex: number;
    item: MatchedScreenshot<F, E>;
  }> = [];

  // Pass 1: Deterministic basename match using addon-recorded `screenshotHint`
  // (immune to local/UTC clock or timezone drift between SavedVariables and OS filenames).
  const basename = (raw: string) => (raw.split(/[\\/]/).pop() ?? raw).trim().toLowerCase();
  const fileIndicesByBasename = new Map<string, number[]>();
  for (let fileIndex = 0; fileIndex < files.length; fileIndex += 1) {
    const key = basename(files[fileIndex]!.filename);
    const list = fileIndicesByBasename.get(key) ?? [];
    list.push(fileIndex);
    fileIndicesByBasename.set(key, list);
  }

  for (let eventIndex = 0; eventIndex < events.length; eventIndex += 1) {
    const hint = events[eventIndex]!.screenshotHint;
    if (!hint) continue;
    const key = basename(hint);
    const matchingFiles = fileIndicesByBasename.get(key);
    if (!matchingFiles) continue;
    const freeIdx = matchingFiles.find((idx) => !usedFiles.has(idx));
    if (freeIdx === undefined) continue;

    usedFiles.add(freeIdx);
    usedEvents.add(eventIndex);
    const event = events[eventIndex]!;
    const capturedAtSeconds =
      capturedTimes[freeIdx] ?? event.screenshotRequestedAt ?? event.ts;
    matchedEntries.push({
      fileIndex: freeIdx,
      item: {
        file: files[freeIdx]!,
        event,
        deltaSeconds: 0,
        capturedAtSeconds,
      },
    });
  }

  // Pass 2: ±windowSeconds greedy closest timestamp fallback
  const candidates: CandidatePair[] = [];

  for (let fileIndex = 0; fileIndex < files.length; fileIndex += 1) {
    if (usedFiles.has(fileIndex)) {
      continue;
    }
    const capturedAtSeconds = capturedTimes[fileIndex]!;
    if (capturedAtSeconds === null) {
      continue;
    }

    for (let eventIndex = 0; eventIndex < events.length; eventIndex += 1) {
      if (usedEvents.has(eventIndex)) {
        continue;
      }
      const event = events[eventIndex]!;
      const hasScreenshotRequestedAt =
        event.screenshotRequestedAt !== undefined;
      const targetTs = event.screenshotRequestedAt ?? event.ts;
      const deltaSeconds = Math.abs(capturedAtSeconds - targetTs);

      if (deltaSeconds <= windowSeconds) {
        candidates.push({
          fileIndex,
          eventIndex,
          deltaSeconds,
          hasScreenshotRequestedAt,
          capturedAtSeconds,
        });
      }
    }
  }

  candidates.sort((a, b) => {
    if (a.deltaSeconds !== b.deltaSeconds) {
      return a.deltaSeconds - b.deltaSeconds;
    }
    if (a.hasScreenshotRequestedAt !== b.hasScreenshotRequestedAt) {
      return a.hasScreenshotRequestedAt ? -1 : 1;
    }
    if (a.fileIndex !== b.fileIndex) {
      return a.fileIndex - b.fileIndex;
    }
    return a.eventIndex - b.eventIndex;
  });

  for (const candidate of candidates) {
    if (
      usedFiles.has(candidate.fileIndex) ||
      usedEvents.has(candidate.eventIndex)
    ) {
      continue;
    }

    usedFiles.add(candidate.fileIndex);
    usedEvents.add(candidate.eventIndex);
    matchedEntries.push({
      fileIndex: candidate.fileIndex,
      item: {
        file: files[candidate.fileIndex]!,
        event: events[candidate.eventIndex]!,
        deltaSeconds: candidate.deltaSeconds,
        capturedAtSeconds: candidate.capturedAtSeconds,
      },
    });
  }

  matchedEntries.sort((a, b) => a.fileIndex - b.fileIndex);

  const unmatched: Array<UnmatchedScreenshot<F>> = [];
  for (let fileIndex = 0; fileIndex < files.length; fileIndex += 1) {
    if (!usedFiles.has(fileIndex)) {
      unmatched.push({
        file: files[fileIndex]!,
        capturedAtSeconds: capturedTimes[fileIndex]!,
      });
    }
  }

  return {
    matched: matchedEntries.map((entry) => entry.item),
    unmatched,
  };
}
