export type NetworkGeneration = "5G" | "4G" | "3G" | "2G" | "Wi-Fi" | "Unknown";

export type MapStyleId =
  | "voyager"
  | "satellite"
  | "hybrid"
  | "terrain"
  | "street"
  | "osm"
  | "light"
  | "dark";

export type SpeedUnit = "kmh" | "mph";

export interface TrailPoint {
  lat: number;
  lng: number;
  speedKmh: number;
  accuracyM: number;
  heading: number | null;
  batteryLevel: number | null;
  isCharging: boolean;
  timestamp: number;
}

export interface MemberLocation {
  id: string;
  circleId: string;
  name: string;
  role: string;
  avatarInitials: string;
  color: string;
  lat: number;
  lng: number;
  accuracyM: number;
  speedKmh: number;
  heading: number | null;
  altitudeM: number | null;
  batteryLevel: number | null; // 0..100
  isCharging: boolean;
  networkType: NetworkGeneration;
  downlinkMbps: number | null;
  rttMs: number | null;
  isSimulated: boolean;
  source: "browser" | "api" | "simulation";
  placeLabel: string | null;
  updatedAt: number;
  trail: TrailPoint[];
}

export interface FamilyCircle {
  id: string;
  name: string;
  inviteCode: string;
  createdAt: number;
  isDemo: boolean;
  centerLat: number;
  centerLng: number;
}

export interface CircleSnapshot {
  circle: FamilyCircle;
  members: MemberLocation[];
  serverTime: number;
}

export interface MapLayerSettings {
  showTrails: boolean;
  showAccuracy: boolean;
  showSpeedTags: boolean;
  showTrailDots: boolean;
  showSatelliteLabels: boolean;
  showRailTransit: boolean;
  showHillshade: boolean;
  showDistanceLines: boolean;
  mapStyle: MapStyleId;
  speedUnit: SpeedUnit;
  theme: "light" | "dark";
}

export interface TelemetryPayload {
  circleId: string;
  memberId: string;
  name: string;
  role?: string;
  color?: string;
  lat: number;
  lng: number;
  accuracyM: number;
  speedKmh?: number | null;
  heading?: number | null;
  altitudeM?: number | null;
  batteryLevel?: number | null;
  isCharging?: boolean;
  networkType?: NetworkGeneration;
  downlinkMbps?: number | null;
  rttMs?: number | null;
  placeLabel?: string | null;
  source?: "browser" | "api" | "simulation";
  isSimulated?: boolean;
  timestamp?: number;
}

export type SSEEvent =
  | { type: "snapshot"; payload: CircleSnapshot }
  | { type: "member_update"; payload: { member: MemberLocation; serverTime: number } }
  | { type: "member_remove"; payload: { memberId: string; serverTime: number } }
  | { type: "trail_cleared"; payload: { memberId?: string; serverTime: number } }
  | { type: "heartbeat"; payload: { serverTime: number } };
