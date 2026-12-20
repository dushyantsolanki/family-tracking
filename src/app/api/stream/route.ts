import { NextRequest } from "next/server";
import { DEFAULT_CIRCLE_ID } from "@/lib/server/seed";
import { subscribeCircleEvents } from "@/lib/server/event-bus";
import { getCircleSnapshot } from "@/lib/server/store";
import type { SSEEvent } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const circleId = req.nextUrl.searchParams.get("circleId") || DEFAULT_CIRCLE_ID;

  let initialSnapshot;
  try {
    initialSnapshot = await getCircleSnapshot(circleId);
  } catch (err) {
    if (err instanceof Error && err.message === "CIRCLE_NOT_FOUND") {
      return new Response(JSON.stringify({ error: "Circle not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }
    console.error("[GET /api/stream]", err);
    return new Response(JSON.stringify({ error: "Database unavailable" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;

      const send = (event: SSEEvent) => {
        if (closed) return;
        try {
          const data = `event: ${event.type}\ndata: ${JSON.stringify(event.payload)}\n\n`;
          controller.enqueue(encoder.encode(data));
        } catch {
          closed = true;
        }
      };

      // Send initial snapshot immediately
      send({ type: "snapshot", payload: initialSnapshot });

      const unsubscribe = subscribeCircleEvents(circleId, (evt) => {
        send(evt);
      });

      const heartbeatTimer = setInterval(() => {
        send({ type: "heartbeat", payload: { serverTime: Date.now() } });
      }, 20_000);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeatTimer);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Stream already closed
        }
      };

      req.signal.addEventListener("abort", () => {
        cleanup?.();
      });
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
