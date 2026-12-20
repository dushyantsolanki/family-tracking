import type { SpeedUnit, TrailPoint } from "@/lib/types";

const EARTH_RADIUS_M = 6_371_000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

/** Distance in meters between two WGS84 coordinates */
export function haversineDistanceM(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Initial compass bearing (0-360 deg) from point 1 to point 2 */
export function computeBearingDeg(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLambda = toRad(lng2 - lng1);
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  const theta = Math.atan2(y, x);
  return (toDeg(theta) + 360) % 360;
}

/** Calculate total trail distance in meters */
export function totalTrailDistanceM(trail: TrailPoint[]): number {
  if (trail.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < trail.length; i++) {
    total += haversineDistanceM(
      trail[i - 1].lat,
      trail[i - 1].lng,
      trail[i].lat,
      trail[i].lng
    );
  }
  return total;
}

/** Convert km/h to display unit */
export function formatSpeed(speedKmh: number, unit: SpeedUnit = "kmh"): string {
  const safe = Math.max(0, Number.isFinite(speedKmh) ? speedKmh : 0);
  if (unit === "mph") {
    return `${Math.round(safe * 0.621371)} mph`;
  }
  return `${Math.round(safe)} km/h`;
}

export function convertSpeedValue(speedKmh: number, unit: SpeedUnit = "kmh"): number {
  const safe = Math.max(0, Number.isFinite(speedKmh) ? speedKmh : 0);
  return unit === "mph" ? Math.round(safe * 0.621371) : Math.round(safe);
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return "0 m";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(meters >= 10000 ? 1 : 2)} km`;
}

/** Estimate travel time string given distance in meters and speed in km/h (defaults to 28 km/h urban avg) */
export function formatEta(distanceM: number, speedKmh?: number): string {
  if (!Number.isFinite(distanceM) || distanceM < 50) return "Here";
  const effectiveKmh = speedKmh && speedKmh >= 4 ? speedKmh : 28;
  const minutes = Math.max(1, Math.round((distanceM / 1000 / effectiveKmh) * 60));
  if (minutes < 60) return `~${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `~${hrs}h ${mins}m` : `~${hrs}h`;
}

export function formatAccuracy(accuracyM: number): string {
  if (!Number.isFinite(accuracyM) || accuracyM <= 0) return "±—";
  if (accuracyM >= 1000) return `±${(accuracyM / 1000).toFixed(1)} km`;
  return `±${Math.round(accuracyM)} m`;
}

export function formatRelativeTime(timestamp: number, now: number = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 5) return "Just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export function getMemberPresence(
  updatedAt: number,
  now: number = Date.now()
): "live" | "idle" | "offline" {
  const diffSec = (now - updatedAt) / 1000;
  if (diffSec <= 45) return "live";
  if (diffSec <= 300) return "idle";
  return "offline";
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function sanitizeHexColor(input?: string): string {
  if (input && /^#[0-9a-fA-F]{6}$/.test(input)) return input;
  const palette = ["#007aff", "#34c759", "#ff9f0a", "#ff3b30", "#5e5ce6", "#00b4d8"];
  return palette[Math.floor(Math.random() * palette.length)];
}

export function formatCoords(lat: number, lng: number): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

export function generateInviteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `KIN-${code.slice(0, 3)}${code.slice(3, 6)}`;
}
