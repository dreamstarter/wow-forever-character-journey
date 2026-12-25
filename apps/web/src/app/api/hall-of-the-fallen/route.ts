import { NextResponse } from "next/server";
import { getOptionalSessionUser } from "@/lib/auth/resolve-request-user";
import { loadHallOfTheFallen } from "@/lib/community/hall-of-the-fallen-loader";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const scope = url.searchParams.get("scope") ?? "all";
    const sort = url.searchParams.get("sort") ?? "date";
    const rawLimit = Number.parseInt(url.searchParams.get("limit") ?? "24", 10);
    const rawOffset = Number.parseInt(url.searchParams.get("offset") ?? "0", 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 50) : 24;
    const offset = Number.isFinite(rawOffset) ? Math.max(rawOffset, 0) : 0;

    const user = await getOptionalSessionUser().catch(() => null);
    if (scope === "mine" && !user) {
      return NextResponse.json({ entries: [], total: 0, limit, offset });
    }

    const entries = await loadHallOfTheFallen({
      viewerUserId: user?.userId ?? null,
      scope,
      sort,
      limit,
      offset,
    });

    return NextResponse.json({
      entries,
      limit,
      offset,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "Failed to load Hall of the Fallen.",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 },
    );
  }
}
