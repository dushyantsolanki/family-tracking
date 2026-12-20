import { z } from "zod";

export const locationPostSchema = z.object({
  circleId: z.string().min(2).max(64).regex(/^[a-zA-Z0-9_-]+$/),
  memberId: z.string().min(1).max(64).regex(/^[a-zA-Z0-9_-]+$/),
  name: z.string().min(1).max(60),
  role: z.string().max(32).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracyM: z.number().min(0).max(50000).default(15),
  speedKmh: z.number().min(0).max(1200).nullable().optional(),
  heading: z.number().min(0).max(360).nullable().optional(),
  altitudeM: z.number().min(-500).max(20000).nullable().optional(),
  batteryLevel: z.number().min(0).max(100).nullable().optional(),
  isCharging: z.boolean().optional(),
  networkType: z.enum(["5G", "4G", "3G", "2G", "Wi-Fi", "Unknown"]).optional(),
  downlinkMbps: z.number().min(0).max(10000).nullable().optional(),
  rttMs: z.number().min(0).max(10000).nullable().optional(),
  placeLabel: z.string().max(80).nullable().optional(),
  source: z.enum(["browser", "api", "simulation"]).optional(),
  isSimulated: z.boolean().optional(),
  timestamp: z.number().int().positive().optional(),
});

export const createCircleSchema = z.object({
  name: z.string().min(2).max(50),
  centerLat: z.number().min(-90).max(90).optional(),
  centerLng: z.number().min(-180).max(180).optional(),
});

export const joinCircleSchema = z.object({
  inviteCode: z.string().min(4).max(20),
});

export const clearTrailSchema = z.object({
  circleId: z.string().min(2).max(64),
  memberId: z.string().min(1).max(64).optional(),
});
