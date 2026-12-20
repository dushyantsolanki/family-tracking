import { NextRequest, NextResponse } from "next/server";
import { createCircle, listCircles } from "@/lib/server/store";
import { createCircleSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  const circles = await listCircles();
  return NextResponse.json({ circles });
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = createCircleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.issues },
      { status: 400 }
    );
  }

  const circle = await createCircle(parsed.data.name, parsed.data.centerLat, parsed.data.centerLng);
  return NextResponse.json({ circle }, { status: 201 });
}
