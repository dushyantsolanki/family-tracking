import type { Collection } from "mongodb";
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
import { getDb } from "@/lib/server/mongodb";
import { createDefaultCircle, DEFAULT_CENTER, DEFAULT_CIRCLE_ID } from "@/lib/server/seed";
import { publishCircleEvent } from "@/lib/server/event-bus";

const MAX_TRAIL_POINTS = 120;
const MAX_MEMBERS_PER_CIRCLE = 50;

type GlobalRate = typeof globalThis & {
  __kinmapRateMap?: Map<string, { count: number; resetAt: number }>;
};

async function getCollections(): Promise<{
  circlesCol: Collection<FamilyCircle>;
  membersCol: Collection<MemberLocation>;
}> {
  const db = await getDb();
  return {
    circlesCol: db.collection<FamilyCircle>("circles"),
    membersCol: db.collection<MemberLocation>("members"),
  };
}

/** Ensure the default empty family circle exists in MongoDB (no fake members) */
async function ensureDefaultCircle(): Promise<void> {
  const { circlesCol } = await getCollections();
  const existing = await circlesCol.findOne(
    { id: DEFAULT_CIRCLE_ID },
    { projection: { _id: 0, id: 1 } }
  );
  if (existing) return;

  const circle = createDefaultCircle();
  await circlesCol.updateOne(
    { id: circle.id },
    { $setOnInsert: circle },
    { upsert: true }
  );
}

/** Simple sliding window rate limiter suitable for single-instance deployment */
export function checkRateLimit(key: string, limit = 120, windowMs = 60_000): boolean {
  const g = globalThis as GlobalRate;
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

export async function listCircles(): Promise<Array<FamilyCircle & { memberCount: number }>> {
  await ensureDefaultCircle();
  const { circlesCol, membersCol } = await getCollections();
  const circles = await circlesCol.find({}, { projection: { _id: 0 } }).toArray();
  const counts = await membersCol
    .aggregate<{ _id: string; count: number }>([
      { $group: { _id: "$circleId", count: { $sum: 1 } } },
    ])
    .toArray();
  const countMap = new Map(counts.map((c) => [c._id, c.count]));

  return circles.map((c) => ({
    ...c,
    memberCount: countMap.get(c.id) ?? 0,
  }));
}

export async function getCircleByInviteCode(code: string): Promise<FamilyCircle | null> {
  await ensureDefaultCircle();
  const { circlesCol } = await getCollections();
  const normalized = code.trim().toUpperCase();
  const doc = await circlesCol.findOne(
    { inviteCode: normalized },
    { projection: { _id: 0 } }
  );
  return doc ?? null;
}

export async function createCircle(
  name: string,
  centerLat?: number,
  centerLng?: number
): Promise<FamilyCircle> {
  const { circlesCol } = await getCollections();
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 24);
  const id = `${slug || "circle"}-${Math.random().toString(36).slice(2, 6)}`;

  let inviteCode = generateInviteCode();
  while (await circlesCol.findOne({ inviteCode }, { projection: { _id: 1 } })) {
    inviteCode = generateInviteCode();
  }

  const circle: FamilyCircle = {
    id,
    name: name.trim(),
    inviteCode,
    createdAt: Date.now(),
    centerLat: centerLat ?? DEFAULT_CENTER.lat,
    centerLng: centerLng ?? DEFAULT_CENTER.lng,
  };

  await circlesCol.insertOne({ ...circle });
  return circle;
}

export async function getCircleSnapshot(circleId: string): Promise<CircleSnapshot> {
  if (circleId === DEFAULT_CIRCLE_ID) {
    await ensureDefaultCircle();
  }
  const { circlesCol, membersCol } = await getCollections();
  const circle = await circlesCol.findOne({ id: circleId }, { projection: { _id: 0 } });
  if (!circle) {
    throw new Error("CIRCLE_NOT_FOUND");
  }

  const members = await membersCol
    .find({ circleId }, { projection: { _id: 0 } })
    .sort({ name: 1 })
    .toArray();

  return {
    circle,
    members,
    serverTime: Date.now(),
  };
}

export async function upsertMemberLocation(payload: TelemetryPayload): Promise<{
  member: MemberLocation;
}> {
  const { circlesCol, membersCol } = await getCollections();

  // Ensure circle exists (auto-provision if pushed via REST API)
  const existingCircle = await circlesCol.findOne(
    { id: payload.circleId },
    { projection: { _id: 0, id: 1 } }
  );
  if (!existingCircle) {
    let inviteCode = generateInviteCode();
    while (await circlesCol.findOne({ inviteCode }, { projection: { _id: 1 } })) {
      inviteCode = generateInviteCode();
    }
    const newCircle: FamilyCircle = {
      id: payload.circleId,
      name: payload.circleId.replace(/[-_]+/g, " "),
      inviteCode,
      createdAt: Date.now(),
      centerLat: payload.lat,
      centerLng: payload.lng,
    };
    await circlesCol.updateOne(
      { id: payload.circleId },
      { $setOnInsert: newCircle },
      { upsert: true }
    );
  }

  const prev = await membersCol.findOne(
    { circleId: payload.circleId, id: payload.memberId },
    { projection: { _id: 0 } }
  );

  if (!prev) {
    const memberCount = await membersCol.countDocuments({ circleId: payload.circleId });
    if (memberCount >= MAX_MEMBERS_PER_CIRCLE) {
      throw new Error("CIRCLE_FULL");
    }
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
    source: payload.source ?? "api",
    placeLabel: payload.placeLabel !== undefined ? payload.placeLabel : prev?.placeLabel ?? null,
    updatedAt: now,
    trail,
  };

  await membersCol.replaceOne(
    { circleId: member.circleId, id: member.id },
    { ...member },
    { upsert: true }
  );

  publishCircleEvent(payload.circleId, {
    type: "member_update",
    payload: { member, serverTime: Date.now() },
  });

  return { member };
}

export async function clearTrails(circleId: string, memberId?: string): Promise<void> {
  const { membersCol } = await getCollections();
  const filter = memberId ? { circleId, id: memberId } : { circleId };
  const docs = await membersCol.find(filter, { projection: { _id: 0 } }).toArray();

  await Promise.all(
    docs.map((m) =>
      membersCol.updateOne(
        { circleId: m.circleId, id: m.id },
        {
          $set: {
            trail: [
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
            ],
          },
        }
      )
    )
  );

  publishCircleEvent(circleId, {
    type: "trail_cleared",
    payload: { memberId, serverTime: Date.now() },
  });
}

export async function removeMember(circleId: string, memberId: string): Promise<boolean> {
  const { membersCol } = await getCollections();
  const res = await membersCol.deleteOne({ circleId, id: memberId });
  if (res.deletedCount > 0) {
    publishCircleEvent(circleId, {
      type: "member_remove",
      payload: { memberId, serverTime: Date.now() },
    });
    return true;
  }
  return false;
}
