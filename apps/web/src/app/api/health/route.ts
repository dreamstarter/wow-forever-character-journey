import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    app: "hearth-and-trail",
    phase: 0,
    timestamp: new Date().toISOString(),
  });
}
