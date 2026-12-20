"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { NetworkGeneration, TelemetryPayload } from "@/lib/types";

interface BatteryManagerLike extends EventTarget {
  level: number;
  charging: boolean;
}

interface NetworkInfoLike extends EventTarget {
  effectiveType?: string;
  type?: string;
  downlink?: number;
  rtt?: number;
}

function mapNetworkType(conn?: NetworkInfoLike): NetworkGeneration {
  if (!conn) return "Unknown";
  if (conn.type === "wifi" || conn.type === "ethernet") return "Wi-Fi";
  switch (conn.effectiveType) {
    case "4g":
      return conn.downlink && conn.downlink >= 25 ? "5G" : "4G";
    case "3g":
      return "3G";
    case "2g":
    case "slow-2g":
      return "2G";
    default:
      return "Unknown";
  }
}

export interface DeviceProfile {
  memberId: string;
  name: string;
  color: string;
}

interface UseDeviceTrackerOptions {
  circleId: string;
  profile: DeviceProfile;
  onFirstFix?: (lat: number, lng: number) => void;
  onPosted?: () => void;
}

export function useDeviceTracker({
  circleId,
  profile,
  onFirstFix,
  onPosted,
}: UseDeviceTrackerOptions) {
  const [isSharing, setIsSharing] = useState(false);
  const [status, setStatus] = useState<"idle" | "acquiring" | "sharing" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastCoords, setLastCoords] = useState<{ lat: number; lng: number; accuracyM: number } | null>(null);
  const [batterySupported, setBatterySupported] = useState(false);

  const watchIdRef = useRef<number | null>(null);
  const firstFixDoneRef = useRef(false);
  const lastPostTimeRef = useRef(0);
  const batteryRef = useRef<{ level: number | null; isCharging: boolean }>({
    level: null,
    isCharging: false,
  });

  const circleIdRef = useRef(circleId);
  const profileRef = useRef(profile);
  const onFirstFixRef = useRef(onFirstFix);
  const onPostedRef = useRef(onPosted);

  useEffect(() => {
    circleIdRef.current = circleId;
    profileRef.current = profile;
    onFirstFixRef.current = onFirstFix;
    onPostedRef.current = onPosted;
  }, [circleId, profile, onFirstFix, onPosted]);

  // Read live Battery Status API if supported
  useEffect(() => {
    let batteryObj: BatteryManagerLike | null = null;
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManagerLike> };
    if (typeof nav.getBattery !== "function") return;

    const syncBattery = () => {
      if (!batteryObj) return;
      batteryRef.current = {
        level: Math.round(batteryObj.level * 100),
        isCharging: batteryObj.charging,
      };
    };

    nav
      .getBattery()
      .then((b) => {
        batteryObj = b;
        setBatterySupported(true);
        syncBattery();
        b.addEventListener("levelchange", syncBattery);
        b.addEventListener("chargingchange", syncBattery);
      })
      .catch(() => {
        setBatterySupported(false);
      });

    return () => {
      if (batteryObj) {
        batteryObj.removeEventListener("levelchange", syncBattery);
        batteryObj.removeEventListener("chargingchange", syncBattery);
      }
    };
  }, []);

  const stopSharing = useCallback(() => {
    if (watchIdRef.current !== null && "geolocation" in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    firstFixDoneRef.current = false;
    setIsSharing(false);
    setStatus("idle");
    setErrorMessage(null);
  }, []);

  const pushPosition = useCallback(async (pos: GeolocationPosition) => {
    const now = Date.now();
    // Throttle posts to once every 2.2s to keep battery & network clean
    if (now - lastPostTimeRef.current < 2200 && firstFixDoneRef.current) {
      return;
    }
    lastPostTimeRef.current = now;

    const { latitude, longitude, accuracy, speed, heading, altitude } = pos.coords;
    setLastCoords({ lat: latitude, lng: longitude, accuracyM: Math.round(accuracy) });
    setStatus("sharing");
    setErrorMessage(null);

    if (!firstFixDoneRef.current) {
      firstFixDoneRef.current = true;
      onFirstFixRef.current?.(latitude, longitude);
    }

    const nav = navigator as Navigator & { connection?: NetworkInfoLike };
    const conn = nav.connection;

    const payload: TelemetryPayload = {
      circleId: circleIdRef.current,
      memberId: profileRef.current.memberId,
      name: profileRef.current.name || "Me",
      role: "This Device · Live",
      color: profileRef.current.color,
      lat: latitude,
      lng: longitude,
      accuracyM: Math.max(1, accuracy || 15),
      speedKmh: typeof speed === "number" && speed >= 0 ? Math.round(speed * 3.6) : null,
      heading: typeof heading === "number" && Number.isFinite(heading) ? Math.round(heading) : null,
      altitudeM: typeof altitude === "number" ? Math.round(altitude) : null,
      batteryLevel: batteryRef.current.level,
      isCharging: batteryRef.current.isCharging,
      networkType: mapNetworkType(conn),
      downlinkMbps: conn?.downlink ?? null,
      rttMs: conn?.rtt ?? null,
      source: "browser",
      isSimulated: false,
      placeLabel: "Live GPS Signal",
      timestamp: now,
    };

    try {
      await fetch("/api/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      onPostedRef.current?.();
    } catch (err) {
      console.warn("[KinMap] Failed to upload GPS update:", err);
    }
  }, []);

  const startSharing = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setStatus("error");
      setErrorMessage("Geolocation is not supported by this browser.");
      return;
    }

    setErrorMessage(null);
    setStatus("acquiring");
    setIsSharing(true);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        pushPosition(pos).catch(() => undefined);
      },
      (err) => {
        setStatus("error");
        setIsSharing(false);
        if (err.code === err.PERMISSION_DENIED) {
          setErrorMessage("Location permission denied. Allow location access in browser settings.");
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setErrorMessage("GPS signal unavailable right now.");
        } else {
          setErrorMessage("Location request timed out. Try again outdoors or on Wi-Fi.");
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 2000,
        timeout: 15000,
      }
    );
  }, [pushPosition]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && "geolocation" in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  return {
    isSharing,
    status,
    errorMessage,
    lastCoords,
    batterySupported,
    startSharing,
    stopSharing,
  };
}
