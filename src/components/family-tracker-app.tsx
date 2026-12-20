"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import {
  Download,
  Layers,
  Maximize2,
  Minus,
  Moon,
  Navigation,
  Pause,
  Play,
  Plus,
  Ruler,
  Share2,
  Sun,
  Users,
  WifiOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { MemberPanel } from "@/components/member-panel";
import { CircleModal } from "@/components/circle-modal";
import { MAP_TILE_PROVIDERS } from "@/components/map/map-tiles";
import { MapLayersPicker, MapStyleQuickButton } from "@/components/map/map-layers-picker";
import type { TrackingMapHandle } from "@/components/map/tracking-map";
import { usePwaInstall } from "@/hooks/use-pwa-install";
import { useDeviceTracker, type DeviceProfile } from "@/hooks/use-device-tracker";
import { formatDistance, haversineDistanceM } from "@/lib/geo";
import { stepSimulatedMember, type SimProgress } from "@/lib/simulation";
import type {
  CircleSnapshot,
  FamilyCircle,
  MapLayerSettings,
  MapStyleId,
  MemberLocation,
  SSEEvent,
} from "@/lib/types";
import { cn } from "@/lib/utils";

// Dynamically load Leaflet map client-side only (SSR-safe)
const TrackingMap = dynamic(
  () => import("@/components/map/tracking-map").then((mod) => mod.TrackingMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-slate-100 dark:bg-black">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-3 border-primary border-t-transparent" />
          <span className="text-xs font-semibold text-muted-foreground">Loading KinMap…</span>
        </div>
      </div>
    ),
  }
);

const DEFAULT_CIRCLE_ID = "family-demo";

const DEFAULT_LAYERS: MapLayerSettings = {
  showTrails: true,
  showAccuracy: true,
  showSpeedTags: true,
  showTrailDots: true,
  showSatelliteLabels: true,
  showRailTransit: false,
  showHillshade: false,
  showDistanceLines: true,
  mapStyle: "voyager",
  speedUnit: "kmh",
  theme: "light",
};

function getInitialProfile(): DeviceProfile {
  if (typeof window === "undefined") {
    return { memberId: "device-web", name: "My Device", color: "#007aff" };
  }
  try {
    const saved = localStorage.getItem("kinmap_profile");
    if (saved) return JSON.parse(saved) as DeviceProfile;
  } catch {
    // ignore
  }
  const fresh: DeviceProfile = {
    memberId: `web-${Math.random().toString(36).slice(2, 8)}`,
    name: "My Device",
    color: "#007aff",
  };
  try {
    localStorage.setItem("kinmap_profile", JSON.stringify(fresh));
  } catch {
    // ignore
  }
  return fresh;
}

export function FamilyTrackerApp() {
  const searchParams = useSearchParams();
  const initialCircleParam = searchParams.get("circle") || DEFAULT_CIRCLE_ID;

  const mapRef = useRef<TrackingMapHandle | null>(null);
  const simProgressRef = useRef<Record<string, SimProgress>>({});

  const [circleId, setCircleId] = useState(initialCircleParam);
  const [activeCircle, setActiveCircle] = useState<FamilyCircle>(() => ({
    id: initialCircleParam,
    name: "Solanki Family",
    inviteCode: "KIN-DEMO",
    createdAt: 0,
    isDemo: initialCircleParam === DEFAULT_CIRCLE_ID,
    centerLat: 23.0355,
    centerLng: 72.5485,
  }));

  const [members, setMembers] = useState<MemberLocation[]>([]);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [followMemberId, setFollowMemberId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [layers, setLayers] = useState<MapLayerSettings>(DEFAULT_LAYERS);
  const [styleMenuOpen, setStyleMenuOpen] = useState(false);
  const [circleModalOpen, setCircleModalOpen] = useState(false);
  const [simEnabled, setSimEnabled] = useState(true);
  const [sseState, setSseState] = useState<"connecting" | "live" | "reconnecting">("connecting");
  const [now, setNow] = useState(() => Date.now());
  const [profile, setProfile] = useState<DeviceProfile>({
    memberId: "device-web",
    name: "My Device",
    color: "#007aff",
  });
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  // Load persisted profile & theme once mounted
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setProfile(getInitialProfile());
      try {
        const savedLayers = localStorage.getItem("kinmap_layers");
        if (savedLayers) {
          const parsed = JSON.parse(savedLayers) as Partial<MapLayerSettings>;
          setLayers((prev) => ({ ...prev, ...parsed }));
        }
      } catch {
        // ignore
      }
      if (window.innerWidth < 768) {
        setPanelCollapsed(true);
      }
    });
    return () => cancelAnimationFrame(id);
  }, []);

  // Persist layer settings & sync .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (layers.theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      localStorage.setItem("kinmap_layers", JSON.stringify(layers));
    } catch {
      // ignore
    }
  }, [layers]);

  // Update relative timestamps every 5s
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  const { canInstall, isOnline, promptInstall } = usePwaInstall();

  const tracker = useDeviceTracker({
    circleId,
    profile,
    onFirstFix: (lat, lng) => {
      mapRef.current?.flyToLocation(lat, lng, 16);
      setSelectedMemberId(profile.memberId);
      showToast("Sharing live GPS, speed & battery");
    },
  });

  // Subscribe to Server-Sent Events (SSE) for real-time multi-user sync
  useEffect(() => {
    let closed = false;
    let source: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closed) return;
      setSseState((prev) => (prev === "live" ? "reconnecting" : "connecting"));
      source = new EventSource(`/api/stream?circleId=${encodeURIComponent(circleId)}`);

      source.addEventListener("snapshot", (e) => {
        try {
          const snap = JSON.parse((e as MessageEvent).data) as CircleSnapshot;
          setActiveCircle(snap.circle);
          setMembers(snap.members);
          setSseState("live");
        } catch {
          // ignore
        }
      });

      source.addEventListener("member_update", (e) => {
        try {
          const payload = JSON.parse((e as MessageEvent).data) as Extract<
            SSEEvent,
            { type: "member_update" }
          >["payload"];
          setMembers((prev) => {
            const idx = prev.findIndex((m) => m.id === payload.member.id);
            if (idx === -1) {
              return [...prev, payload.member].sort((a, b) => a.name.localeCompare(b.name));
            }
            const next = [...prev];
            next[idx] = payload.member;
            return next;
          });
        } catch {
          // ignore
        }
      });

      source.addEventListener("member_remove", (e) => {
        try {
          const payload = JSON.parse((e as MessageEvent).data) as { memberId: string };
          setMembers((prev) => prev.filter((m) => m.id !== payload.memberId));
          setSelectedMemberId((curr) => (curr === payload.memberId ? null : curr));
        } catch {
          // ignore
        }
      });

      source.addEventListener("trail_cleared", (e) => {
        try {
          const payload = JSON.parse((e as MessageEvent).data) as { memberId?: string };
          setMembers((prev) =>
            prev.map((m) => {
              if (payload.memberId && m.id !== payload.memberId) return m;
              return {
                ...m,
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
              };
            })
          );
        } catch {
          // ignore
        }
      });

      source.addEventListener("heartbeat", () => {
        setSseState("live");
      });

      source.onerror = () => {
        source?.close();
        if (closed) return;
        setSseState("reconnecting");
        retryTimer = setTimeout(connect, 2500);
      };
    };

    connect();

    return () => {
      closed = true;
      source?.close();
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [circleId]);

  // Smooth demo movement simulation loop
  useEffect(() => {
    if (!simEnabled || !activeCircle.isDemo) return;
    const timer = setInterval(() => {
      setMembers((prev) =>
        prev.map((m) => {
          if (!m.isSimulated) return m;
          const next = stepSimulatedMember(m, simProgressRef.current);
          return next ?? m;
        })
      );
    }, 2400);
    return () => clearInterval(timer);
  }, [simEnabled, activeCircle.isDemo]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q) ||
        (m.placeLabel?.toLowerCase().includes(q) ?? false)
    );
  }, [members, searchQuery]);

  const selectedMember = useMemo(
    () => members.find((m) => m.id === selectedMemberId) ?? null,
    [members, selectedMemberId]
  );

  // Reference member for distance lines & "distance away" badges:
  // prefer your live browser device, else selected member, else first member
  const referenceMember = useMemo(() => {
    if (selectedMember) return selectedMember;
    const ownDevice = members.find((m) => m.id === profile.memberId);
    if (ownDevice) return ownDevice;
    return members[0] ?? null;
  }, [members, profile.memberId, selectedMember]);

  // Closest distance summary for top pill
  const distanceSummary = useMemo(() => {
    if (!referenceMember || members.length < 2) return null;
    const dists = members
      .filter((m) => m.id !== referenceMember.id)
      .map((m) => haversineDistanceM(referenceMember.lat, referenceMember.lng, m.lat, m.lng));
    if (dists.length === 0) return null;
    return {
      minM: Math.min(...dists),
      maxM: Math.max(...dists),
    };
  }, [members, referenceMember]);

  const handleFocusMember = useCallback((memberId: string) => {
    setSelectedMemberId(memberId);
    setPanelCollapsed(false);
    mapRef.current?.flyToMember(memberId, 15);
  }, []);

  const handleToggleFollow = useCallback(
    (memberId: string) => {
      setFollowMemberId((curr) => {
        const next = curr === memberId ? null : memberId;
        if (next) {
          mapRef.current?.flyToMember(next, 15);
          showToast("Following live — drag map to unlock");
        }
        return next;
      });
    },
    [showToast]
  );

  const handleClearTrail = useCallback(
    async (memberId?: string) => {
      try {
        await fetch("/api/locations/trail", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ circleId, memberId }),
        });
        setMembers((prev) =>
          prev.map((m) => {
            if (memberId && m.id !== memberId) return m;
            return {
              ...m,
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
            };
          })
        );
        showToast("Trail cleared");
      } catch {
        showToast("Failed to clear trail");
      }
    },
    [circleId, showToast]
  );

  const handleUpdateProfile = (next: DeviceProfile) => {
    setProfile(next);
    try {
      localStorage.setItem("kinmap_profile", JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleSwitchCircle = (circle: FamilyCircle) => {
    if (tracker.isSharing) tracker.stopSharing();
    setSelectedMemberId(null);
    setFollowMemberId(null);
    setCircleId(circle.id);
    setActiveCircle(circle);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("circle", circle.id);
      window.history.replaceState({}, "", url.toString());
    }
  };

  const toggleLayer = (key: keyof MapLayerSettings) => {
    setLayers((prev) => ({
      ...prev,
      [key]: typeof prev[key] === "boolean" ? !prev[key] : prev[key],
    }));
  };

  const handleSelectMapStyle = (styleId: MapStyleId) => {
    const def = MAP_TILE_PROVIDERS[styleId];
    setLayers((prev) => ({
      ...prev,
      mapStyle: styleId,
      theme: def.isDark ? "dark" : "light",
    }));
  };

  const toggleTheme = () => {
    setLayers((prev) => {
      const nextTheme = prev.theme === "dark" ? "light" : "dark";
      const isAerial = prev.mapStyle === "satellite" || prev.mapStyle === "hybrid";
      const nextMapStyle: MapStyleId = isAerial
        ? prev.mapStyle
        : nextTheme === "dark"
        ? "dark"
        : prev.mapStyle === "dark"
        ? "voyager"
        : prev.mapStyle;
      return { ...prev, theme: nextTheme, mapStyle: nextMapStyle };
    });
  };

  const toggleSpeedUnit = () => {
    setLayers((prev) => ({
      ...prev,
      speedUnit: prev.speedUnit === "kmh" ? "mph" : "kmh",
    }));
  };

  const chargingCount = members.filter((m) => m.isCharging).length;

  return (
    <TooltipProvider delayDuration={200}>
      <div className="relative h-dvh w-screen overflow-hidden bg-background">
        {/* FULL-VIEWPORT OPEN-SOURCE MAP */}
        <TrackingMap
          ref={mapRef}
          members={members}
          selectedMemberId={selectedMemberId}
          referenceMemberId={referenceMember?.id ?? null}
          followMemberId={followMemberId}
          layers={layers}
          defaultCenter={[activeCircle.centerLat, activeCircle.centerLng]}
          onSelectMember={(id) => {
            setSelectedMemberId(id);
            if (id && window.innerWidth < 768) {
              setPanelCollapsed(false);
            }
          }}
          onUserPan={() => setFollowMemberId(null)}
        />

        {/* TOP-LEFT COMPACT iOS LIQUID GLASS STATUS CHIP */}
        <div className="fixed left-3 top-3 pt-safe z-[940] flex items-center gap-2 md:left-4 md:top-4 md:pt-0">
          <button
            type="button"
            onClick={() => setCircleModalOpen(true)}
            className="ios-glass flex items-center gap-2 rounded-full px-3 py-1.5 text-left transition-transform hover:scale-[1.02] cursor-pointer"
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full shrink-0",
                !isOnline
                  ? "bg-rose-500"
                  : sseState === "live"
                  ? "bg-emerald-500 animate-pulse"
                  : "bg-amber-500"
              )}
            />
            <span className="text-[12.5px] font-bold tracking-tight text-foreground">
              {activeCircle.name}
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
              <Users className="h-3 w-3" />
              {members.length}
            </span>
          </button>

          {/* Compact Live Distance Range Pill */}
          {distanceSummary && (
            <button
              type="button"
              onClick={() => toggleLayer("showDistanceLines")}
              className={cn(
                "ios-glass hidden sm:inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[11px] font-bold tabular-nums transition-all cursor-pointer",
                layers.showDistanceLines ? "text-primary" : "text-muted-foreground"
              )}
              title="Toggle live distance lines on map"
            >
              <Ruler className="h-3.5 w-3.5" />
              <span>
                {formatDistance(distanceSummary.minM)} – {formatDistance(distanceSummary.maxM)}
              </span>
            </button>
          )}

          {/* Compact Charging & Unit Chip (desktop) */}
          <button
            type="button"
            onClick={toggleSpeedUnit}
            className="ios-glass hidden lg:inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[10.5px] font-bold text-foreground/80 hover:text-foreground cursor-pointer"
            title="Switch km/h or mph"
          >
            <span className="text-emerald-600 dark:text-emerald-400">{chargingCount} chg</span>
            <span className="opacity-35">·</span>
            <span className="uppercase">{layers.speedUnit === "kmh" ? "km/h" : "mph"}</span>
          </button>
        </div>

        {/* SIGNATURE iPHONE MAPS TOP-RIGHT VERTICAL FROSTED CONTROL STACK */}
        <div className="fixed right-3 top-3 pt-safe z-[940] flex flex-col items-end gap-2.5 md:right-4 md:top-4 md:pt-0">
          <div className="ios-glass flex flex-col overflow-hidden rounded-[20px] divide-y divide-border/70">
            {/* Map Views / Satellite / Hybrid / Terrain */}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setStyleMenuOpen((v) => !v)}
                  className={cn(
                    "flex h-11 w-11 items-center justify-center transition-colors hover:bg-accent cursor-pointer",
                    styleMenuOpen ? "bg-primary text-primary-foreground" : "text-foreground"
                  )}
                  aria-label="Choose map view"
                >
                  <Layers className="h-[19px] w-[19px]" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="left">Satellite, Hybrid, Terrain &amp; Layers</TooltipContent>
            </Tooltip>

            {/* Share My GPS / Location Arrow (iPhone Maps classic!) */}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() =>
                    tracker.isSharing ? tracker.stopSharing() : tracker.startSharing()
                  }
                  className={cn(
                    "flex h-11 w-11 items-center justify-center transition-colors cursor-pointer",
                    tracker.isSharing
                      ? "bg-primary text-primary-foreground"
                      : "text-primary hover:bg-accent"
                  )}
                  aria-label={tracker.isSharing ? "Stop sharing live GPS" : "Share my live GPS"}
                >
                  <Navigation
                    className={cn(
                      "h-[18px] w-[18px]",
                      tracker.isSharing && "fill-current",
                      tracker.status === "acquiring" && "animate-spin"
                    )}
                  />
                </button>
              </TooltipTrigger>
              <TooltipContent side="left">
                {tracker.isSharing ? "Stop Sharing GPS" : "Share My Live GPS"}
              </TooltipContent>
            </Tooltip>

            {/* Distance Lines Ruler Toggle */}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => toggleLayer("showDistanceLines")}
                  className={cn(
                    "flex h-11 w-11 items-center justify-center transition-colors hover:bg-accent cursor-pointer",
                    layers.showDistanceLines ? "text-primary" : "text-muted-foreground"
                  )}
                  aria-label="Toggle live distance lines"
                >
                  <Ruler className="h-[18px] w-[18px]" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="left">Toggle Distance Lines</TooltipContent>
            </Tooltip>

            {/* Fit All */}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => mapRef.current?.fitAll()}
                  className="flex h-11 w-11 items-center justify-center text-foreground transition-colors hover:bg-accent cursor-pointer"
                  aria-label="Fit all family members"
                >
                  <Maximize2 className="h-[17px] w-[17px]" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="left">Show All Devices</TooltipContent>
            </Tooltip>
          </div>

          {/* Compact Secondary Capsule: Sim, Invite, Theme */}
          <div className="ios-glass flex flex-col overflow-hidden rounded-[20px] divide-y divide-border/70">
            {activeCircle.isDemo && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => setSimEnabled((v) => !v)}
                    className="flex h-10 w-11 items-center justify-center hover:bg-accent transition-colors cursor-pointer"
                    aria-label={simEnabled ? "Pause simulation" : "Resume simulation"}
                  >
                    {simEnabled ? (
                      <Pause className="h-4 w-4 text-amber-500" />
                    ) : (
                      <Play className="h-4 w-4 text-emerald-500" />
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="left">
                  {simEnabled ? "Pause Demo Simulation" : "Resume Demo Simulation"}
                </TooltipContent>
              </Tooltip>
            )}

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setCircleModalOpen(true)}
                  className="flex h-10 w-11 items-center justify-center text-foreground hover:bg-accent transition-colors cursor-pointer"
                  aria-label="Invite and API settings"
                >
                  <Share2 className="h-4 w-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="left">Invite Circle &amp; REST API</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="flex h-10 w-11 items-center justify-center text-foreground hover:bg-accent transition-colors cursor-pointer"
                  aria-label="Toggle dark mode"
                >
                  {layers.theme === "dark" ? (
                    <Sun className="h-4 w-4 text-amber-400" />
                  ) : (
                    <Moon className="h-4 w-4" />
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent side="left">Toggle Light / Dark</TooltipContent>
            </Tooltip>
          </div>

          {/* Floating Choose Map Sheet with click-away scrim */}
          {styleMenuOpen && (
            <button
              type="button"
              onClick={() => setStyleMenuOpen(false)}
              aria-label="Close map picker"
              className="fixed inset-0 z-[950] bg-black/20 backdrop-blur-[1px] md:bg-transparent md:backdrop-blur-none cursor-default"
            />
          )}
          <div className="fixed left-1/2 top-1/2 z-[960] -translate-x-1/2 -translate-y-1/2 md:left-auto md:top-4 md:right-[72px] md:translate-x-0 md:translate-y-0">
            <MapLayersPicker
              open={styleMenuOpen}
              onClose={() => setStyleMenuOpen(false)}
              layers={layers}
              previewLat={activeCircle.centerLat}
              previewLng={activeCircle.centerLng}
              onSelectStyle={handleSelectMapStyle}
              onToggleLayer={toggleLayer}
            />
          </div>
        </div>

        {/* Status / Offline / Error Toast Pill */}
        <div className="pointer-events-none fixed left-1/2 top-14 z-[920] flex -translate-x-1/2 flex-col items-center gap-2 md:top-4">
          {!isOnline && (
            <Badge variant="danger" className="ios-glass pointer-events-auto px-3 py-1">
              <WifiOff className="h-3.5 w-3.5" />
              Offline — Cached map active
            </Badge>
          )}
          {tracker.errorMessage && (
            <div className="ios-glass pointer-events-auto rounded-full px-3.5 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-300">
              {tracker.errorMessage}
            </div>
          )}
          {toast && (
            <div className="pointer-events-auto rounded-full bg-slate-900/90 px-4 py-1.5 text-xs font-semibold text-white shadow-xl backdrop-blur-xl">
              {toast}
            </div>
          )}
        </div>

        {/* iPhone Maps / Find My Floating Bottom Sheet (Mobile) & Left Card (Desktop) */}
        <MemberPanel
          members={filteredMembers}
          allMembers={members}
          selectedMember={selectedMember}
          referenceMember={referenceMember}
          followMemberId={followMemberId}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          profileName={profile.name}
          profileColor={profile.color}
          onOpenCircleModal={() => setCircleModalOpen(true)}
          layers={layers}
          onToggleLayer={toggleLayer}
          speedUnit={layers.speedUnit}
          collapsed={panelCollapsed}
          onToggleCollapse={() => setPanelCollapsed((v) => !v)}
          onSelectMember={setSelectedMemberId}
          onFocusMember={handleFocusMember}
          onToggleFollow={handleToggleFollow}
          onClearTrail={handleClearTrail}
          onFitAll={() => mapRef.current?.fitAll()}
          now={now}
        />

        {/* Desktop Quick Map Style Thumbnail + Bottom-Right Zoom Pill */}
        <div className="fixed bottom-8 left-[388px] z-[910] hidden md:block">
          <MapStyleQuickButton
            currentStyle={layers.mapStyle}
            previewLat={activeCircle.centerLat}
            previewLng={activeCircle.centerLng}
            onClick={() => setStyleMenuOpen((v) => !v)}
          />
        </div>

        <div className="fixed bottom-8 right-4 z-[910] hidden md:flex flex-col items-end gap-2">
          {canInstall && (
            <Button
              size="sm"
              variant="default"
              onClick={promptInstall}
              className="rounded-full shadow-xl"
            >
              <Download className="h-3.5 w-3.5" />
              Install App
            </Button>
          )}
          <div className="ios-glass flex flex-col overflow-hidden rounded-[18px] divide-y divide-border/70">
            <button
              type="button"
              onClick={() => mapRef.current?.zoomIn()}
              className="flex h-10 w-10 items-center justify-center text-foreground hover:bg-accent transition-colors cursor-pointer"
              aria-label="Zoom in"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.zoomOut()}
              className="flex h-10 w-10 items-center justify-center text-foreground hover:bg-accent transition-colors cursor-pointer"
              aria-label="Zoom out"
            >
              <Minus className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Circle & Telemetry API Modal */}
        <CircleModal
          open={circleModalOpen}
          onOpenChange={setCircleModalOpen}
          activeCircle={activeCircle}
          profile={profile}
          onUpdateProfile={handleUpdateProfile}
          onSwitchCircle={handleSwitchCircle}
        />
      </div>
    </TooltipProvider>
  );
}
