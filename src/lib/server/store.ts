import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type {
  CircleSnapshot,
  FamilyCircle,
  MemberLocation,
  TelemetryPayload,
  TrailPoint,
} from "@/lib/types";
import {
  computeBearingDeg,
  generateInviteCode,
  getInitials,
  haversineDistanceM,
  sanitizeHexColor,
} from "@/lib/geo";
import { createDemoSeed, DEMO_CENTER, DEMO_CIRCLE_ID } from "@/lib/server/seed";
import { publishCircleEvent } from "@/lib/server/event-bus";

const MAX_TRAIL_POINTS = 120;
const MAX_MEMBERS_PER_CIRCLE = 50;
const SAVE_DEBOUNCE_MS = 1200;

interface StoreSchema {
  version: 2;
  circles: Record<string, FamilyCircle>;
  members: Record<string, Record<string, MemberLocation>>;
}

type GlobalStore = typeof globalThis & {
  __kinmapStore?: StoreSchema;
  __kinmapSaveTimer?: NodeJS.Timeout | null;
  __kinmapRateMap?: Map<string, { count: number; resetAt: number }>;
};

function getDataFilePath(): string {
  return process.env.DATA_FILE_PATH || path.join(process.cwd(), ".data", "familytracking.json");
}

function createInitialStore(): StoreSchema {
  const seed = createDemoSeed();
  const memberMap: Record<string, MemberLocation> = {};
  for (const m of seed.members) {
    memberMap[m.id] = m;
  }
  return {
    version: 2,
    circles: { [seed.circle.id]: seed.circle },
    members: { [seed.circle.id]: memberMap },
  };
}

function loadStore(): StoreSchema {
  const g = globalThis as GlobalStore;
  if (g.__kinmapStore) return g.__kinmapStore;

  const filePath = getDataFilePath();
  if (existsSync(/*turbopackIgnore: true*/ filePath)) {
    try {
      const raw = readFileSync(/*turbopackIgnore: true*/ filePath, "utf8");
      const parsed = JSON.parse(raw) as StoreSchema;
      if (parsed && parsed.circles && parsed.members) {
        if (!parsed.circles[DEMO_CIRCLE_ID]) {
          const seed = createDemoSeed();
          parsed.circles[seed.circle.id] = seed.circle;
          parsed.members[seed.circle.id] = Object.fromEntries(seed.members.map((m) => [m.id, m]));
        }
        parsed.version = 2;
        g.__kinmapStore = parsed;
        return parsed;
      }
    } catch (err) {
      console.warn("[KinMap] Failed to load persisted store, creating fresh seed:", err);
    }
  }

  const fresh = createInitialStore();
  g.__kinmapStore = fresh;
  schedulePersist();
  return fresh;
}

function schedulePersist(): void {
  const g = globalThis as GlobalStore;
  if (g.__kinmapSaveTimer) return;
  g.__kinmapSaveTimer = setTimeout(() => {
    g.__kinmapSaveTimer = null;
    try {
      const store = g.__kinmapStore;
      if (!store) return;
      const filePath = getDataFilePath();
      const dir = path.dirname(filePath);
      if (!existsSync(/*turbopackIgnore: true*/ dir)) mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
      const tmpPath = `${filePath}.tmp`;
      writeFileSync(/*turbopackIgnore: true*/ tmpPath, JSON.stringify(store), "utf8");
      renameSync(/*turbopackIgnore: true*/ tmpPath, /*turbopackIgnore: true*/ filePath);
    } catch (err) {
      console.warn("[KinMap] Failed to persist store:", err);
    }
  }, SAVE_DEBOUNCE_MS);
}

/** Simple sliding window rate limiter suitable for single-instance deployment */
export function checkRateLimit(key: string, limit = 120, windowMs = 60_000): boolean {
  const g = globalThis as GlobalStore;
  if (!g.__kinmapRateMap) g.__kinmapRateMap = new Map();
  const map = g.__kinmapRateMap;
  const now = Date.now();
  const current = map.get(key);
  if (!current || now > current.resetAt) {
    map.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}

export function listCircles(): Array<FamilyCircle & { memberCount: number }> {
  const store = loadStore();
  return Object.values(store.circles).map((c) => ({
    ...c,
    memberCount: Object.keys(store.members[c.id] || {}).length,
  }));
}

export function getCircleByInviteCode(code: string): FamilyCircle | null {
  const store = loadStore();
  const normalized = code.trim().toUpperCase();
  return (
    Object.values(store.circles).find((c) => c.inviteCode.toUpperCase() === normalized) ?? null
  );
}

export function createCircle(name: string, centerLat?: number, centerLng?: number): FamilyCircle {
  const store = loadStore();
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 24);
  const id = `${slug || "circle"}-${Math.random().toString(36).slice(2, 6)}`;
  let inviteCode = generateInviteCode();
  while (getCircleByInviteCode(inviteCode)) {
    inviteCode = generateInviteCode();
  }

  const lat = centerLat ?? DEMO_CENTER.lat;
  const lng = centerLng ?? DEMO_CENTER.lng;
  const circle: FamilyCircle = {
    id,
    name: name.trim(),
    inviteCode,
    createdAt: Date.now(),
    isDemo: false,
    centerLat: lat,
    centerLng: lng,
  };

  store.circles[id] = circle;
  store.members[id] = {};
  schedulePersist();
  return circle;
}

export function getCircleSnapshot(circleId: string): CircleSnapshot {
  const store = loadStore();
  if (!store.circles[circleId]) {
    if (circleId === DEMO_CIRCLE_ID) {
      const seed = createDemoSeed();
      store.circles[circleId] = seed.circle;
      store.members[circleId] = Object.fromEntries(seed.members.map((m) => [m.id, m]));
    } else {
      throw new Error("CIRCLE_NOT_FOUND");
    }
  }

  const circle = store.circles[circleId];
  const members = Object.values(store.members[circleId] || {}).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  return {
    circle,
    members,
    serverTime: Date.now(),
  };
}

export function upsertMemberLocation(payload: TelemetryPayload): {
  member: MemberLocation;
} {
  const store = loadStore();
  if (!store.circles[payload.circleId]) {
    store.circles[payload.circleId] = {
      id: payload.circleId,
      name: payload.circleId.replace(/[-_]+/g, " "),
      inviteCode: generateInviteCode(),
      createdAt: Date.now(),
      isDemo: false,
      centerLat: payload.lat,
      centerLng: payload.lng,
    };
    store.members[payload.circleId] = {};
  }

  const circleMembers = store.members[payload.circleId] || (store.members[payload.circleId] = {});
  const prev = circleMembers[payload.memberId];

  if (!prev && Object.keys(circleMembers).length >= MAX_MEMBERS_PER_CIRCLE) {
    throw new Error("CIRCLE_FULL");
  }

  const now = payload.timestamp ?? Date.now();
  const movedDistM = prev ? haversineDistanceM(prev.lat, prev.lng, payload.lat, payload.lng) : 0;
  const elapsedSec = prev ? Math.max(0.25, (now - prev.updatedAt) / 1000) : 1;

  let speedKmh = 0;
  if (typeof payload.speedKmh === "number" && Number.isFinite(payload.speedKmh)) {
    speedKmh = Math.max(0, Math.round(payload.speedKmh));
  } else if (prev && movedDistM >= 2.5 && elapsedSec <= 300) {
    const computed = (movedDistM / elapsedSec) * 3.6;
    speedKmh = computed > 250 ? prev.speedKmh : Math.round(computed);
  }

  let heading: number | null =
    typeof payload.heading === "number" && Number.isFinite(payload.heading)
      ? Math.round(((payload.heading % 360) + 360) % 360)
      : prev?.heading ?? null;

  if (payload.heading === undefined || payload.heading === null) {
    if (prev && movedDistM >= 3) {
      heading = Math.round(computeBearingDeg(prev.lat, prev.lng, payload.lat, payload.lng));
    }
  }

  const prevTrail = prev?.trail ?? [];
  const shouldAppend =
    prevTrail.length === 0 ||
    movedDistM >= 5 ||
    now - prevTrail[prevTrail.length - 1].timestamp >= 12_000;

  const newPoint: TrailPoint = {
    lat: Number(payload.lat.toFixed(6)),
    lng: Number(payload.lng.toFixed(6)),
    speedKmh,
    accuracyM: Math.round(payload.accuracyM),
    heading,
    batteryLevel:
      payload.batteryLevel !== undefined ? payload.batteryLevel : prev?.batteryLevel ?? null,
    isCharging: payload.isCharging ?? prev?.isCharging ?? false,
    timestamp: now,
  };

  const trail = shouldAppend
    ? [...prevTrail, newPoint].slice(-MAX_TRAIL_POINTS)
    : [...prevTrail.slice(0, -1), newPoint];

  const member: MemberLocation = {
    id: payload.memberId,
    circleId: payload.circleId,
    name: payload.name.trim(),
    role: payload.role?.trim() || prev?.role || "Family Member",
    avatarInitials: getInitials(payload.name),
    color: sanitizeHexColor(payload.color ?? prev?.color),
    lat: Number(payload.lat.toFixed(6)),
    lng: Number(payload.lng.toFixed(6)),
    accuracyM: Math.round(payload.accuracyM),
    speedKmh,
    heading,
    altitudeM: payload.altitudeM !== undefined ? payload.altitudeM : prev?.altitudeM ?? null,
    batteryLevel:
      payload.batteryLevel !== undefined ? payload.batteryLevel : prev?.batteryLevel ?? null,
    isCharging: payload.isCharging ?? prev?.isCharging ?? false,
    networkType: payload.networkType ?? prev?.networkType ?? "Unknown",
    downlinkMbps:
      payload.downlinkMbps !== undefined ? payload.downlinkMbps : prev?.downlinkMbps ?? null,
    rttMs: payload.rttMs !== undefined ? payload.rttMs : prev?.rttMs ?? null,
    isSimulated: payload.isSimulated ?? prev?.isSimulated ?? false,
    source: payload.source ?? (payload.isSimulated ? "simulation" : "api"),
    placeLabel: payload.placeLabel !== undefined ? payload.placeLabel : prev?.placeLabel ?? null,
    updatedAt: now,
    trail,
  };

  circleMembers[payload.memberId] = member;
  schedulePersist();

  publishCircleEvent(payload.circleId, {
    type: "member_update",
    payload: { member, serverTime: Date.now() },
  });

  return { member };
}

export function clearTrails(circleId: string, memberId?: string): void {
  const store = loadStore();
  const circleMembers = store.members[circleId];
  if (!circleMembers) return;

  if (memberId) {
    const m = circleMembers[memberId];
    if (m) {
      m.trail = [
        {
          lat: m.lat,
          lng: m.lng,
          speedKmh: m.speedKmh,
          accuracyM: m.accuracyM,
          heading: m.heading,
          batteryLevel: m.batteryLevel,
          isCharging: m.isCharging,
          timestamp: m.updatedAt,
        },
      ];
    }
  } else {
    for (const m of Object.values(circleMembers)) {
      m.trail = [
        {
          lat: m.lat,
          lng: m.lng,
          speedKmh: m.speedKmh,
          accuracyM: m.accuracyM,
          heading: m.heading,
          batteryLevel: m.batteryLevel,
          isCharging: m.isCharging,
          timestamp: m.updatedAt,
        },
      ];
    }
  }

  schedulePersist();
  publishCircleEvent(circleId, {
    type: "trail_cleared",
    payload: { memberId, serverTime: Date.now() },
  });
}

export function removeMember(circleId: string, memberId: string): boolean {
  const store = loadStore();
  const circleMembers = store.members[circleId];
  if (!circleMembers || !circleMembers[memberId]) return false;
  delete circleMembers[memberId];
  schedulePersist();
  publishCircleEvent(circleId, {
    type: "member_remove",
    payload: { memberId, serverTime: Date.now() },
  });
  return true;
}
