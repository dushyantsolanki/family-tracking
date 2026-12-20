import { NextRequest, NextResponse } from "next/server";
import { DEFAULT_CIRCLE_ID } from "@/lib/server/seed";
import { checkRateLimit, getCircleSnapshot, upsertMemberLocation } from "@/lib/server/store";
import { locationPostSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

function getClientKey(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  return fwd?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}

function isAuthorizedExternalWrite(req: NextRequest): boolean {
  const configuredKey = process.env.TRACKER_API_KEY;
  if (!configuredKey) return true;
  const provided = req.headers.get("x-api-key") || req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  // Allow same-origin browser UI requests when Sec-Fetch-Site is same-origin
  if (req.headers.get("sec-fetch-site") === "same-origin") return true;
  return provided === configuredKey;
}

export async function GET(req: NextRequest) {
  const circleId = req.nextUrl.searchParams.get("circleId") || DEFAULT_CIRCLE_ID;
  try {
    const snapshot = await getCircleSnapshot(circleId);
    return NextResponse.json(snapshot, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  } catch (err) {
    if (err instanceof Error && err.message === "CIRCLE_NOT_FOUND") {
      return NextResponse.json({ error: "Circle not found" }, { status: 404 });
    }
    console.error("[GET /api/locations]", err);
    return NextResponse.json({ error: "Failed to load locations" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!isAuthorizedExternalWrite(req)) {
    return NextResponse.json({ error: "Invalid or missing API key" }, { status: 401 });
  }

  const clientKey = getClientKey(req);
  if (!checkRateLimit(`loc:${clientKey}`, 240, 60_000)) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = locationPostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed",
        details: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      },
      { status: 400 }
    );
  }

  try {
    const result = await upsertMemberLocation(parsed.data);
    return NextResponse.json({ ok: true, ...result }, { status: 200 });
  } catch (err) {
    if (err instanceof Error && err.message === "CIRCLE_FULL") {
      return NextResponse.json({ error: "Circle has reached max members (50)" }, { status: 409 });
    }
    console.error("[POST /api/locations]", err);
    return NextResponse.json({ error: "Failed to save location" }, { status: 500 });
  }
}
