import type { FamilyCircle, MemberLocation, TrailPoint } from "@/lib/types";
import { computeBearingDeg, haversineDistanceM } from "@/lib/geo";

export const DEMO_CIRCLE_ID = "family-demo";
export const DEMO_INVITE_CODE = "KIN-DEMO";

export const DEMO_CENTER = { lat: 23.0355, lng: 72.5485 };

export interface RouteWaypoint {
  lat: number;
  lng: number;
  label: string;
  targetSpeedKmh: number;
}

export const DEMO_MEMBER_ROUTES: Record<string, RouteWaypoint[]> = {
  aarav: [
    { lat: 23.0125, lng: 72.5071, label: "SG Highway · Prahlad Nagar", targetSpeedKmh: 46 },
    { lat: 23.0241, lng: 72.5082, label: "SG Highway · Iscon Cross Rd", targetSpeedKmh: 54 },
    { lat: 23.0385, lng: 72.5105, label: "Thaltej Cross Rd", targetSpeedKmh: 42 },
    { lat: 23.0512, lng: 72.5158, label: "Sola Flyover", targetSpeedKmh: 58 },
    { lat: 23.0631, lng: 72.5262, label: "Gota Highway Approach", targetSpeedKmh: 49 },
    { lat: 23.0544, lng: 72.5364, label: "Chanakyapuri Rd", targetSpeedKmh: 36 },
    { lat: 23.0365, lng: 72.5295, label: "Drive-In Cinema Rd", targetSpeedKmh: 39 },
    { lat: 23.0218, lng: 72.5224, label: "Satellite Rd", targetSpeedKmh: 34 },
  ],
  priya: [
    { lat: 23.0195, lng: 72.5718, label: "Sabarmati Riverfront East", targetSpeedKmh: 28 },
    { lat: 23.0298, lng: 72.5734, label: "Ellis Bridge Promenade", targetSpeedKmh: 31 },
    { lat: 23.0394, lng: 72.5721, label: "Ashram Rd · Nehru Bridge", targetSpeedKmh: 25 },
    { lat: 23.0492, lng: 72.5698, label: "Usmanpura Riverfront", targetSpeedKmh: 35 },
    { lat: 23.0561, lng: 72.5642, label: "Vadaj Junction", targetSpeedKmh: 29 },
    { lat: 23.0458, lng: 72.5592, label: "Navrangpura Stadium", targetSpeedKmh: 22 },
    { lat: 23.0342, lng: 72.5618, label: "CG Road", targetSpeedKmh: 26 },
  ],
  rohan: [
    { lat: 23.0418, lng: 72.5488, label: "Gujarat University", targetSpeedKmh: 16 },
    { lat: 23.0456, lng: 72.5419, label: "Memnagar Lake", targetSpeedKmh: 19 },
    { lat: 23.0412, lng: 72.5361, label: "Vastrapur Lake", targetSpeedKmh: 14 },
    { lat: 23.0349, lng: 72.5398, label: "IIM Road", targetSpeedKmh: 12 },
    { lat: 23.0332, lng: 72.5485, label: "HL College Rd", targetSpeedKmh: 18 },
    { lat: 23.0384, lng: 72.5529, label: "Commerce Six Rd", targetSpeedKmh: 15 },
  ],
  maya: [
    { lat: 23.0684, lng: 72.5012, label: "Science City Park", targetSpeedKmh: 6 },
    { lat: 23.0695, lng: 72.5038, label: "Science City Plaza", targetSpeedKmh: 4 },
    { lat: 23.0711, lng: 72.5059, label: "Aquatics Gallery Gate", targetSpeedKmh: 5 },
    { lat: 23.0702, lng: 72.5082, label: "Hebatpur Rd Walk", targetSpeedKmh: 7 },
    { lat: 23.0679, lng: 72.5052, label: "Nature Park Loop", targetSpeedKmh: 4 },
  ],
};

function buildInitialTrail(
  waypoints: RouteWaypoint[],
  endIdx: number,
  steps: number,
  baseBattery: number,
  isCharging: boolean,
  now: number
): TrailPoint[] {
  const trail: TrailPoint[] = [];
  const totalWaypoints = waypoints.length;
  const stepMs = 15_000;

  for (let s = steps; s >= 0; s--) {
    const floatPos = (endIdx - s * 0.25 + totalWaypoints * 4) % totalWaypoints;
    const i0 = Math.floor(floatPos) % totalWaypoints;
    const i1 = (i0 + 1) % totalWaypoints;
    const frac = floatPos - Math.floor(floatPos);

    const a = waypoints[i0];
    const b = waypoints[i1];
    const lat = a.lat + (b.lat - a.lat) * frac;
    const lng = a.lng + (b.lng - a.lng) * frac;
    const heading = computeBearingDeg(a.lat, a.lng, b.lat, b.lng);
    const speedKmh = Math.max(
      0,
      Math.round(a.targetSpeedKmh * (1 - frac) + b.targetSpeedKmh * frac)
    );
    const batteryDrift = isCharging ? -Math.floor(s * 0.4) : Math.floor(s * 0.3);
    const batteryLevel = Math.max(8, Math.min(100, baseBattery + batteryDrift));

    trail.push({
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      speedKmh,
      accuracyM: 8 + ((s * 3) % 14),
      heading: Math.round(heading),
      batteryLevel,
      isCharging,
      timestamp: now - s * stepMs,
    });
  }

  return trail;
}

export function createDemoSeed(): {
  circle: FamilyCircle;
  members: MemberLocation[];
} {
  const now = Date.now();
  const circle: FamilyCircle = {
    id: DEMO_CIRCLE_ID,
    name: "Solanki Family",
    inviteCode: DEMO_INVITE_CODE,
    createdAt: now - 86_400_000 * 3,
    isDemo: true,
    centerLat: DEMO_CENTER.lat,
    centerLng: DEMO_CENTER.lng,
  };

  const defs = [
    {
      id: "aarav",
      name: "Aarav",
      role: "Dad · Driving",
      avatarInitials: "AA",
      color: "#007aff",
      startIdx: 2.3,
      accuracyM: 9,
      batteryLevel: 78,
      isCharging: true,
      networkType: "5G" as const,
      downlinkMbps: 142.4,
      rttMs: 24,
    },
    {
      id: "priya",
      name: "Priya",
      role: "Mom · Commute",
      avatarInitials: "PR",
      color: "#ff3b30",
      startIdx: 1.8,
      accuracyM: 12,
      batteryLevel: 64,
      isCharging: false,
      networkType: "5G" as const,
      downlinkMbps: 89.2,
      rttMs: 32,
    },
    {
      id: "rohan",
      name: "Rohan",
      role: "Brother · Cycling",
      avatarInitials: "RO",
      color: "#34c759",
      startIdx: 3.1,
      accuracyM: 18,
      batteryLevel: 26,
      isCharging: false,
      networkType: "4G" as const,
      downlinkMbps: 28.6,
      rttMs: 56,
    },
    {
      id: "maya",
      name: "Maya",
      role: "Sister · Walking",
      avatarInitials: "MA",
      color: "#ff9f0a",
      startIdx: 1.5,
      accuracyM: 14,
      batteryLevel: 92,
      isCharging: true,
      networkType: "Wi-Fi" as const,
      downlinkMbps: 210.5,
      rttMs: 14,
    },
  ];

  const members: MemberLocation[] = defs.map((def) => {
    const route = DEMO_MEMBER_ROUTES[def.id];
    const trail = buildInitialTrail(
      route,
      def.startIdx,
      18,
      def.batteryLevel,
      def.isCharging,
      now
    );
    const last = trail[trail.length - 1];
    const prev = trail[trail.length - 2] ?? last;
    const wp = route[Math.floor(def.startIdx) % route.length];
    const dist = haversineDistanceM(prev.lat, prev.lng, last.lat, last.lng);
    const heading =
      dist > 1 ? computeBearingDeg(prev.lat, prev.lng, last.lat, last.lng) : last.heading;

    return {
      id: def.id,
      circleId: DEMO_CIRCLE_ID,
      name: def.name,
      role: def.role,
      avatarInitials: def.avatarInitials,
      color: def.color,
      lat: last.lat,
      lng: last.lng,
      accuracyM: def.accuracyM,
      speedKmh: last.speedKmh,
      heading: heading !== null ? Math.round(heading) : null,
      altitudeM: 52,
      batteryLevel: def.batteryLevel,
      isCharging: def.isCharging,
      networkType: def.networkType,
      downlinkMbps: def.downlinkMbps,
      rttMs: def.rttMs,
      isSimulated: true,
      source: "simulation",
      placeLabel: wp.label,
      updatedAt: now,
      trail,
    };
  });

  return { circle, members };
}
