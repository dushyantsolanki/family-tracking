import { EventEmitter } from "node:events";
import type { SSEEvent } from "@/lib/types";

type GlobalBus = typeof globalThis & {
  __kinmapEventBus?: EventEmitter;
};

function getBus(): EventEmitter {
  const g = globalThis as GlobalBus;
  if (!g.__kinmapEventBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(500);
    g.__kinmapEventBus = emitter;
  }
  return g.__kinmapEventBus;
}

export function publishCircleEvent(circleId: string, event: SSEEvent): void {
  getBus().emit(`circle:${circleId}`, event);
}

export function subscribeCircleEvents(
  circleId: string,
  listener: (event: SSEEvent) => void
): () => void {
  const bus = getBus();
  const channel = `circle:${circleId}`;
  bus.on(channel, listener);
  return () => {
    bus.off(channel, listener);
  };
}
