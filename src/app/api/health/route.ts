import { NextResponse } from "next/server";
import { pingDatabase } from "@/lib/server/mongodb";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = await pingDatabase();
  return NextResponse.json(
    {
      status: db.ok ? "ok" : "degraded",
      service: "kinmap-family-tracker",
      database: db.ok ? "connected" : "disconnected",
      dbName: db.dbName,
      dbLatencyMs: db.latencyMs ?? null,
      timestamp: Date.now(),
      uptimeSeconds: Math.round(process.uptime()),
    },
    { status: db.ok ? 200 : 503 }
  );
}
