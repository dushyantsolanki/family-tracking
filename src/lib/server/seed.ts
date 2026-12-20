import type { FamilyCircle } from "@/lib/types";

export const DEFAULT_CIRCLE_ID = "family-home";
export const DEFAULT_INVITE_CODE = "KIN-HOME";

// Default map center before the first live GPS fix arrives
export const DEFAULT_CENTER = { lat: 23.0355, lng: 72.5485 };

export function createDefaultCircle(): FamilyCircle {
  return {
    id: DEFAULT_CIRCLE_ID,
    name: "Solanki Family",
    inviteCode: DEFAULT_INVITE_CODE,
    createdAt: Date.now(),
    centerLat: DEFAULT_CENTER.lat,
    centerLng: DEFAULT_CENTER.lng,
  };
}
