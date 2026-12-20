import { NextRequest, NextResponse } from "next/server";
import { clearTrails } from "@/lib/server/store";
import { clearTrailSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function DELETE(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    const circleId = req.nextUrl.searchParams.get("circleId");
    const memberId = req.nextUrl.searchParams.get("memberId") || undefined;
    if (!circleId) {
      return NextResponse.json({ error: "Missing circleId" }, { status: 400 });
    }
    body = { circleId, memberId };
  }

  const parsed = clearTrailSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  await clearTrails(parsed.data.circleId, parsed.data.memberId);
  return NextResponse.json({ ok: true });
}
