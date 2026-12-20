import { NextRequest, NextResponse } from "next/server";
import { getCircleByInviteCode } from "@/lib/server/store";
import { joinCircleSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = joinCircleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid invite code format" }, { status: 400 });
  }

  const circle = await getCircleByInviteCode(parsed.data.inviteCode);
  if (!circle) {
    return NextResponse.json({ error: "No family circle found for that invite code" }, { status: 404 });
  }

  return NextResponse.json({ circle });
}
