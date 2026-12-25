import { NextResponse } from "next/server";
import { z } from "zod";
import { RegionSchema, type Region } from "@hearth-and-trail/shared";
import { UnauthorizedError } from "@/lib/auth/resolve-request-user";

const UUID_SCHEMA = z.string().uuid();

/**
 * Parses a JSON request body against a Zod schema, returning a standardized 400 response on failure.
 */
export async function parseJsonBody<S extends z.ZodTypeAny>(
  request: Request,
  schema: S,
  errorMessage: string,
  options?: { defaultEmptyObject?: boolean; includeIssues?: boolean },
): Promise<{ ok: true; data: z.output<S> } | { ok: false; response: NextResponse }> {
  const raw = await request.json().catch(() => null);
  const candidate = options?.defaultEmptyObject ? (raw ?? {}) : raw;
  const parsed = schema.safeParse(candidate);
  if (!parsed.success) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: errorMessage,
          ...(options?.includeIssues === false ? {} : { issues: parsed.error.flatten() }),
        },
        { status: 400 },
      ),
    };
  }
  return { ok: true, data: parsed.data as z.output<S> };
}

/**
 * Validates and normalizes a `[region]` route parameter (`us | eu | kr | tw`).
 */
export function parseRegionParam(
  rawRegion: string,
): { ok: true; region: Region } | { ok: false; response: NextResponse } {
  const parsed = RegionSchema.safeParse(rawRegion.toLowerCase());
  if (!parsed.success) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Invalid region." }, { status: 400 }),
    };
  }
  return { ok: true, region: parsed.data };
}

/**
 * Validates a UUID route parameter, returning a standardized 400 response on failure.
 */
export function parseUuidParam(
  rawId: string,
  errorMessage = "Invalid ID.",
): { ok: true; id: string } | { ok: false; response: NextResponse } {
  if (!UUID_SCHEMA.safeParse(rawId).success) {
    return {
      ok: false,
      response: NextResponse.json({ error: errorMessage }, { status: 400 }),
    };
  }
  return { ok: true, id: rawId };
}

/**
 * Maps `UnauthorizedError` (401), optional unique constraint conflicts (`23505` -> 409),
 * and unexpected failures (500) to consistent JSON responses without leaking details in prod.
 */
export function handleApiError(
  err: unknown,
  fallbackMessage: string,
  options?: { conflictMessage?: string },
): NextResponse {
  if (err instanceof UnauthorizedError) {
    return NextResponse.json({ error: err.message }, { status: 401 });
  }
  if (options?.conflictMessage) {
    const code = (err as { code?: string } | null)?.code;
    if (code === "23505") {
      return NextResponse.json({ error: options.conflictMessage }, { status: 409 });
    }
  }
  return NextResponse.json(
    {
      error: fallbackMessage,
      ...(process.env.NODE_ENV !== "production"
        ? { detail: err instanceof Error ? err.message : String(err) }
        : {}),
    },
    { status: 500 },
  );
}
