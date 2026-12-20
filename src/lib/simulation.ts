import { computeBearingDeg } from "@/lib/geo";
import type { MemberLocation } from "@/lib/types";

interface SimWaypoint {
  lat: number;
  lng: number;
  label: string;
  speedKmh: number;
}

const ROUTES: Record<string, SimWaypoint[]> = {
  aarav: [
    { lat: 23.0125, lng: 72.5071, label: "SG Highway · Prahlad Nagar", speedKmh: 46 },
    { lat: 23.0241, lng: 72.5082, label: "SG Highway · Iscon Cross Rd", speedKmh: 56 },
    { lat: 23.0385, lng: 72.5105, label: "Thaltej Cross Rd", speedKmh: 42 },
    { lat: 23.0512, lng: 72.5158, label: "Sola Flyover", speedKmh: 62 },
    { lat: 23.0631, lng: 72.5262, label: "Gota Highway Approach", speedKmh: 49 },
    { lat: 23.0544, lng: 72.5364, label: "Chanakyapuri Rd", speedKmh: 36 },
    { lat: 23.0365, lng: 72.5295, label: "Drive-In Cinema Rd", speedKmh: 39 },
    { lat: 23.0218, lng: 72.5224, label: "Satellite Rd", speedKmh: 34 },
  ],
  priya: [
    { lat: 23.0195, lng: 72.5718, label: "Sabarmati Riverfront East", speedKmh: 28 },
    { lat: 23.0298, lng: 72.5734, label: "Ellis Bridge Promenade", speedKmh: 33 },
    { lat: 23.0394, lng: 72.5721, label: "Ashram Rd · Nehru Bridge", speedKmh: 24 },
    { lat: 23.0492, lng: 72.5698, label: "Usmanpura Riverfront", speedKmh: 36 },
    { lat: 23.0561, lng: 72.5642, label: "Vadaj Junction", speedKmh: 29 },
    { lat: 23.0458, lng: 72.5592, label: "Navrangpura Stadium", speedKmh: 22 },
    { lat: 23.0342, lng: 72.5618, label: "CG Road", speedKmh: 27 },
  ],
  rohan: [
    { lat: 23.0418, lng: 72.5488, label: "Gujarat University", speedKmh: 16 },
    { lat: 23.0456, lng: 72.5419, label: "Memnagar Lake", speedKmh: 21 },
    { lat: 23.0412, lng: 72.5361, label: "Vastrapur Lake", speedKmh: 14 },
    { lat: 23.0349, lng: 72.5398, label: "IIM Road", speedKmh: 13 },
    { lat: 23.0332, lng: 72.5485, label: "HL College Rd", speedKmh: 19 },
    { lat: 23.0384, lng: 72.5529, label: "Commerce Six Rd", speedKmh: 15 },
  ],
  maya: [
    { lat: 23.0684, lng: 72.5012, label: "Science City Park", speedKmh: 6 },
    { lat: 23.0695, lng: 72.5038, label: "Science City Plaza", speedKmh: 4 },
    { lat: 23.0711, lng: 72.5059, label: "Aquatics Gallery Gate", speedKmh: 5 },
    { lat: 23.0702, lng: 72.5082, label: "Hebatpur Rd Walk", speedKmh: 7 },
    { lat: 23.0679, lng: 72.5052, label: "Nature Park Loop", speedKmh: 4 },
  ],
};

export interface SimProgress {
  waypointIndex: number;
  fraction: number;
}

export function stepSimulatedMember(
  member: MemberLocation,
  progressMap: Record<string, SimProgress>
): MemberLocation | null {
  if (!member.isSimulated) return null;
  const route = ROUTES[member.id];
  if (!route || route.length < 2) return null;

  if (!progressMap[member.id]) {
    progressMap[member.id] = {
      waypointIndex:
        member.id === "aarav" ? 2 : member.id === "priya" ? 1 : member.id === "rohan" ? 3 : 1,
      fraction: 0.35,
    };
  }

  const prog = progressMap[member.id];
  const stepFrac =
    member.id === "aarav"
      ? 0.08
      : member.id === "priya"
      ? 0.075
      : member.id === "rohan"
      ? 0.07
      : 0.065;
  prog.fraction += stepFrac;
  if (prog.fraction >= 1) {
    prog.fraction -= 1;
    prog.waypointIndex = (prog.waypointIndex + 1) % route.length;
  }

  const a = route[prog.waypointIndex];
  const b = route[(prog.waypointIndex + 1) % route.length];
  const lat = a.lat + (b.lat - a.lat) * prog.fraction;
  const lng = a.lng + (b.lng - a.lng) * prog.fraction;
  const heading = Math.round(computeBearingDeg(a.lat, a.lng, b.lat, b.lng));

  const speedJitter = (Math.random() - 0.5) * 6;
  const speedKmh = Math.max(
    0,
    Math.round(a.speedKmh * (1 - prog.fraction) + b.speedKmh * prog.fraction + speedJitter)
  );
  const accuracyM = Math.max(5, Math.min(34, Math.round(member.accuracyM + (Math.random() - 0.5) * 5)));

  let batteryLevel = member.batteryLevel ?? 75;
  if (member.isCharging) {
    batteryLevel = Math.min(100, batteryLevel + (Math.random() > 0.65 ? 1 : 0));
  } else {
    batteryLevel = Math.max(8, batteryLevel - (Math.random() > 0.78 ? 1 : 0));
  }

  const now = Date.now();

  return {
    ...member,
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    accuracyM,
    speedKmh,
    heading,
    batteryLevel,
    placeLabel: prog.fraction > 0.5 ? b.label : a.label,
    updatedAt: now,
    trail: [
      ...member.trail,
      {
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        speedKmh,
        accuracyM,
        heading,
        batteryLevel,
        isCharging: member.isCharging,
        timestamp: now,
      },
    ].slice(-120),
  };
}
