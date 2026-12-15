import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  ensureProfileExists,
  requireSessionUser,
  UnauthorizedError,
} from "@/lib/auth/resolve-request-user";
import { generateSyncToken } from "@/lib/auth/sync-tokens";

const CreateTokenSchema = z.object({
  label: z.string().trim().min(1, "Label is required.").max(80, "Label is too long."),
});

const DeleteTokenSchema = z.object({
  id: z.string().uuid("Valid token ID is required."),
});

export async function GET() {
  try {
    const user = await requireSessionUser();
    const db = getDb();

    const tokens = await db
      .select({
        id: schema.syncTokens.id,
        label: schema.syncTokens.label,
        lastUsedAt: schema.syncTokens.lastUsedAt,
        revokedAt: schema.syncTokens.revokedAt,
        createdAt: schema.syncTokens.createdAt,
      })
      .from(schema.syncTokens)
      .where(eq(schema.syncTokens.userId, user.userId))
      .orderBy(desc(schema.syncTokens.createdAt));

    return NextResponse.json({ tokens });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to list sync tokens." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireSessionUser();
    const body = await request.json().catch(() => null);
    const parsed = CreateTokenSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request body.", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const db = getDb();
    await ensureProfileExists(db, user.userId, user.email?.split("@")[0]);

    const { rawToken, tokenHash } = generateSyncToken();
    const [created] = await db
      .insert(schema.syncTokens)
      .values({
        userId: user.userId,
        label: parsed.data.label,
        tokenHash,
      })
      .returning({
        id: schema.syncTokens.id,
        label: schema.syncTokens.label,
        createdAt: schema.syncTokens.createdAt,
      });

    return NextResponse.json({ token: created, rawToken }, { status: 201 });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to create sync token." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireSessionUser();
    const url = new URL(request.url);
    const queryId = url.searchParams.get("id");
    const body = queryId ? { id: queryId } : await request.json().catch(() => null);
    const parsed = DeleteTokenSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Valid token ID is required.", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const db = getDb();
    const [revoked] = await db
      .update(schema.syncTokens)
      .set({ revokedAt: new Date() })
      .where(
        and(eq(schema.syncTokens.id, parsed.data.id), eq(schema.syncTokens.userId, user.userId)),
      )
      .returning({
        id: schema.syncTokens.id,
        revokedAt: schema.syncTokens.revokedAt,
      });

    if (!revoked) {
      return NextResponse.json({ error: "Token not found." }, { status: 404 });
    }

    return NextResponse.json({ revoked });
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to revoke sync token." }, { status: 500 });
  }
}
