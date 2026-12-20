import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "kinmap-family-tracker",
    timestamp: Date.now(),
    uptimeSeconds: Math.round(process.uptime()),
  });
}
