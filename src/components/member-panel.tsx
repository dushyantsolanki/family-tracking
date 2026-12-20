"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Compass,
  Copy,
  Crosshair,
  Gauge,
  Navigation,
  Route,
  Ruler,
  Search,
  Signal,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BatteryPill, NetworkBadge, SpeedSparkline } from "@/components/telemetry-badges";
import {
  computeBearingDeg,
  convertSpeedValue,
  formatAccuracy,
  formatCoords,
  formatDistance,
  formatEta,
  formatRelativeTime,
  formatSpeed,
  getInitials,
  getMemberPresence,
  haversineDistanceM,
  totalTrailDistanceM,
} from "@/lib/geo";
import type { MapLayerSettings, MemberLocation, SpeedUnit } from "@/lib/types";
import { cn } from "@/lib/utils";

interface MemberPanelProps {
  members: MemberLocation[];
  allMembers: MemberLocation[];
  selectedMember: MemberLocation | null;
  referenceMember: MemberLocation | null;
  followMemberId: string | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  profileName: string;
  profileColor: string;
  isSharing: boolean;
  onStartSharing: () => void;
  onOpenCircleModal: () => void;
  layers: MapLayerSettings;
  onToggleLayer: (
    key: "showDistanceLines" | "showTrails" | "showAccuracy" | "showSpeedTags"
  ) => void;
  speedUnit: SpeedUnit;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelectMember: (memberId: string | null) => void;
  onFocusMember: (memberId: string) => void;
  onToggleFollow: (memberId: string) => void;
  onClearTrail: (memberId?: string) => void;
  onFitAll: () => void;
  now: number;
}

function compassLabel(deg: number | null): string {
  if (deg === null) return "—";
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return `${Math.round(deg)}° ${dirs[Math.round(deg / 45) % 8]}`;
}

function cardinalDir(deg: number): string {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(deg / 45) % 8];
}

export function MemberPanel({
  members,
  allMembers,
  selectedMember,
  referenceMember,
  followMemberId,
  searchQuery,
  onSearchChange,
  profileName,
  profileColor,
  isSharing,
  onStartSharing,
  onOpenCircleModal,
  layers,
  onToggleLayer,
  speedUnit,
  collapsed,
  onToggleCollapse,
  onSelectMember,
  onFocusMember,
  onToggleFollow,
  onClearTrail,
  onFitAll,
  now,
}: MemberPanelProps) {
  const [copiedCoords, setCopiedCoords] = useState(false);

  const copyCoords = async (m: MemberLocation) => {
    try {
      await navigator.clipboard.writeText(formatCoords(m.lat, m.lng));
      setCopiedCoords(true);
      setTimeout(() => setCopiedCoords(false), 1600);
    } catch {
      // ignore
    }
  };

  // Summary stats for selected member
  const stats = selectedMember
    ? (() => {
        const speeds = selectedMember.trail.map((p) => p.speedKmh);
        const maxSpeed =
          speeds.length > 0 ? Math.max(...speeds, selectedMember.speedKmh) : selectedMember.speedKmh;
        const avgSpeed =
          speeds.length > 0
            ? speeds.reduce((a, b) => a + b, 0) / speeds.length
            : selectedMember.speedKmh;
        const trailDistM = totalTrailDistanceM(selectedMember.trail);
        const refDistM =
          referenceMember && referenceMember.id !== selectedMember.id
            ? haversineDistanceM(
                referenceMember.lat,
                referenceMember.lng,
                selectedMember.lat,
                selectedMember.lng
              )
            : null;
        const refEta =
          refDistM !== null
            ? formatEta(refDistM, Math.max(selectedMember.speedKmh, referenceMember?.speedKmh ?? 0))
            : null;
        const accuracyQuality =
          selectedMember.accuracyM <= 12
            ? { label: "High", variant: "live" as const }
            : selectedMember.accuracyM <= 35
            ? { label: "Good", variant: "speed" as const }
            : { label: "Coarse", variant: "warn" as const };
        return { maxSpeed, avgSpeed, trailDistM, refDistM, refEta, accuracyQuality };
      })()
    : null;

  const quickChips: Array<{
    key: "showDistanceLines" | "showTrails" | "showAccuracy" | "showSpeedTags";
    label: string;
    icon: React.ReactNode;
  }> = [
    { key: "showDistanceLines", label: "Distance", icon: <Ruler className="h-3 w-3" /> },
    { key: "showTrails", label: "Trails", icon: <Route className="h-3 w-3" /> },
    { key: "showAccuracy", label: "Accuracy", icon: <Crosshair className="h-3 w-3" /> },
    { key: "showSpeedTags", label: "Speed", icon: <Gauge className="h-3 w-3" /> },
  ];

  return (
    <aside
      className={cn(
        "ios-glass-strong fixed z-[900] transition-all duration-300 ease-out overflow-hidden flex flex-col animate-hud-in",
        // iPhone Maps bottom sheet on mobile
        "inset-x-2.5 bottom-2.5 rounded-[28px]",
        collapsed ? "max-h-[144px]" : "max-h-[68dvh]",
        // macOS / iPadOS Apple Maps floating left card on desktop
        "md:inset-x-auto md:bottom-auto md:left-4 md:top-[68px] md:w-[356px] md:rounded-[28px]",
        collapsed ? "md:max-h-[126px]" : "md:max-h-[calc(100dvh-88px)]"
      )}
    >
      {/* Authentic iOS Sheet Grabber Handle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-label={collapsed ? "Expand sheet" : "Collapse sheet"}
        className="flex w-full shrink-0 items-center justify-center pt-2 pb-1 cursor-pointer group"
      >
        <span className="h-[4px] w-9 rounded-full bg-slate-400/55 transition-colors group-hover:bg-slate-500/80 dark:bg-white/30 dark:group-hover:bg-white/50" />
      </button>

      {/* Top Search Bar (Apple Maps signature!) or Selected Member Header */}
      {!selectedMember ? (
        <div className="px-3.5 pb-2.5 shrink-0 space-y-2.5">
          <div className="flex items-center gap-2.5">
            <div className="relative flex flex-1 items-center rounded-full bg-secondary px-3 py-2">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground mr-2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  if (collapsed) onToggleCollapse();
                }}
                placeholder="Search KinMap"
                className="w-full bg-transparent text-[14px] font-medium text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  className="ml-1 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-muted-foreground/30 text-background hover:bg-muted-foreground/50 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenCircleModal}
              title="My Device, Invite Link & API"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold text-white shadow-sm ring-2 ring-white/80 dark:ring-white/15 transition-transform hover:scale-105 cursor-pointer"
              style={{ backgroundColor: profileColor }}
            >
              {getInitials(profileName)}
            </button>
          </div>

          {/* Horizontal Quick Layer Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {quickChips.map((chip) => {
              const active = layers[chip.key];
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => onToggleLayer(chip.key)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer",
                    active
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "bg-secondary text-foreground/75 hover:bg-accent"
                  )}
                >
                  {chip.icon}
                  <span>{chip.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between px-3.5 pb-2.5 border-b border-border/60 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => onSelectMember(null)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground hover:bg-accent cursor-pointer"
              aria-label="Back to people list"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white shadow-sm"
              style={{ backgroundColor: selectedMember.color }}
            >
              {selectedMember.avatarInitials}
            </div>
            <div className="min-w-0">
              <div className="truncate text-[16px] font-bold tracking-tight leading-tight">
                {selectedMember.name}
              </div>
              <div className="truncate text-[11px] text-muted-foreground leading-tight">
                {selectedMember.placeLabel || selectedMember.role}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelectMember(null)}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
            aria-label="Close member details"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Collapsed quick avatar/distance strip */}
      {collapsed && !selectedMember && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar px-3.5 pb-3 pt-0.5">
          {allMembers.map((m) => {
            const distM =
              referenceMember && referenceMember.id !== m.id
                ? haversineDistanceM(referenceMember.lat, referenceMember.lng, m.lat, m.lng)
                : null;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onFocusMember(m.id);
                  if (collapsed) onToggleCollapse();
                }}
                className="flex shrink-0 items-center gap-1.5 rounded-full bg-card/85 px-2.5 py-1 text-[11px] font-semibold shadow-xs ring-1 ring-border/70 transition-colors hover:bg-card cursor-pointer"
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: m.color }} />
                <span>{m.name}</span>
                {distM !== null && (
                  <span className="font-mono text-[10px] font-bold text-primary tabular-nums">
                    {formatDistance(distM)}
                  </span>
                )}
                {m.isCharging && <Zap className="h-2.5 w-2.5 text-emerald-500 fill-emerald-500" />}
              </button>
            );
          })}
        </div>
      )}

      {/* Expanded Grouped iOS People List */}
      {!collapsed && !selectedMember && (
        <div className="hud-scroll flex-1 overflow-y-auto px-3 pb-3.5 space-y-2">
          <div className="flex items-center justify-between px-1.5 pt-0.5">
            <span className="text-[11px] font-semibold text-muted-foreground">
              Family · {allMembers.length} live
              {referenceMember ? ` · Distances from ${referenceMember.name}` : ""}
            </span>
            <button
              type="button"
              onClick={onFitAll}
              className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
            >
              Show All
            </button>
          </div>

          <div className="rounded-[20px] bg-card/85 overflow-hidden divide-y divide-border/60 ring-1 ring-border/50">
            {allMembers.length === 0 ? (
              <div className="px-4 py-7 text-center space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/12 text-primary">
                  <Navigation className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <div className="text-[14px] font-bold tracking-tight">No Live Devices Yet</div>
                  <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                    Start sharing your real GPS location or invite family members to track live
                    distance, speed, accuracy &amp; battery.
                  </p>
                </div>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <Button
                    size="sm"
                    onClick={onStartSharing}
                    disabled={isSharing}
                    className="rounded-full h-9 px-4 text-xs font-bold"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    {isSharing ? "Sharing GPS…" : "Share My GPS"}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={onOpenCircleModal}
                    className="rounded-full h-9 px-4 text-xs font-bold"
                  >
                    Invite Family
                  </Button>
                </div>
              </div>
            ) : members.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                No matching family members.
              </div>
            ) : (
              members.map((m) => {
                const presence = getMemberPresence(m.updatedAt, now);
                const isRef = referenceMember?.id === m.id;
                const distM =
                  referenceMember && !isRef
                    ? haversineDistanceM(referenceMember.lat, referenceMember.lng, m.lat, m.lng)
                    : null;
                const eta =
                  distM !== null
                    ? formatEta(distM, Math.max(m.speedKmh, referenceMember?.speedKmh ?? 0))
                    : null;

                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onFocusMember(m.id)}
                    className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-accent/55 cursor-pointer"
                  >
                    {/* Avatar */}
                    <div className="relative shrink-0">
                      <div
                        className="flex h-11 w-11 items-center justify-center rounded-full text-[12px] font-extrabold text-white shadow-xs"
                        style={{ backgroundColor: m.color }}
                      >
                        {m.avatarInitials}
                      </div>
                      <span
                        className={cn(
                          "absolute -bottom-0.5 -right-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full border-2 border-card",
                          m.isCharging
                            ? "bg-emerald-500"
                            : presence === "live"
                            ? "bg-emerald-500"
                            : presence === "idle"
                            ? "bg-amber-500"
                            : "bg-slate-400"
                        )}
                      >
                        {m.isCharging && <Zap className="h-2.5 w-2.5 text-white fill-white" />}
                      </span>
                    </div>

                    {/* Core details */}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="truncate text-[14.5px] font-bold tracking-tight">
                            {m.name}
                          </span>
                          {m.source === "browser" && (
                            <span className="rounded-full bg-primary/14 px-1.5 py-[1px] text-[9px] font-bold text-primary">
                              YOU
                            </span>
                          )}
                        </div>
                        {/* Prominent Distance Away readout (Apple Find My style!) */}
                        {distM !== null ? (
                          <div className="shrink-0 text-right">
                            <span className="font-mono text-[13px] font-bold text-foreground tabular-nums">
                              {formatDistance(distM)}
                            </span>
                            <span className="ml-1 text-[10px] font-semibold text-primary">
                              {eta}
                            </span>
                          </div>
                        ) : (
                          <span className="shrink-0 rounded-full bg-primary/12 px-2 py-0.5 text-[10px] font-bold text-primary">
                            Origin
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[11.5px] text-muted-foreground">
                        <span className="truncate">{m.placeLabel || m.role}</span>
                        <span className="shrink-0 font-mono text-[10px] tabular-nums">
                          {formatRelativeTime(m.updatedAt, now)}
                        </span>
                      </div>

                      {/* Compact telemetry strip */}
                      <div className="flex items-center gap-2.5 pt-1">
                        <span className="font-mono text-[10.5px] font-bold text-foreground tabular-nums bg-secondary px-1.5 py-0.5 rounded-md">
                          {formatSpeed(m.speedKmh, speedUnit)}
                        </span>
                        <span className="inline-flex items-center gap-0.5 font-mono text-[10.5px] text-muted-foreground tabular-nums">
                          <Crosshair className="h-3 w-3 text-primary" />
                          {formatAccuracy(m.accuracyM)}
                        </span>
                        <BatteryPill level={m.batteryLevel} isCharging={m.isCharging} compact />
                        <span className="ml-auto">
                          <NetworkBadge networkType={m.networkType} />
                        </span>
                      </div>
                    </div>

                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/50" />
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Selected Member iPhone Maps / Find My Inspector */}
      {!collapsed && selectedMember && stats && (
        <div className="hud-scroll flex-1 overflow-y-auto px-3.5 py-3 space-y-3">
          {/* Primary iOS Action Buttons */}
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant={followMemberId === selectedMember.id ? "default" : "secondary"}
              className="flex-1 h-9 rounded-full text-[12.5px] font-bold"
              onClick={() => onToggleFollow(selectedMember.id)}
            >
              <Navigation
                className={cn(
                  "h-3.5 w-3.5",
                  followMemberId === selectedMember.id && "animate-pulse"
                )}
              />
              {followMemberId === selectedMember.id ? "Following Live" : "Follow Live"}
            </Button>
            <Button
              size="iconSm"
              variant="secondary"
              className="h-9 w-9 rounded-full"
              onClick={() => onFocusMember(selectedMember.id)}
              title="Center on pin"
            >
              <Crosshair className="h-4 w-4" />
            </Button>
            <Button
              size="iconSm"
              variant="secondary"
              className="h-9 w-9 rounded-full text-rose-500 hover:bg-rose-500/12"
              onClick={() => onClearTrail(selectedMember.id)}
              title="Clear trail"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>

          {/* Dedicated Distance & ETA Hero Card */}
          <div className="rounded-[20px] bg-card/90 p-3.5 ring-1 ring-border/50 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-primary">
                <Ruler className="h-3.5 w-3.5" />
                Live Distance
              </span>
              {referenceMember && stats.refDistM !== null && (
                <span className="text-[11px] font-medium text-muted-foreground">
                  From {referenceMember.name}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-2xl bg-secondary/75 p-2.5">
                <div className="text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Apart
                </div>
                <div className="font-mono text-[16px] font-extrabold tabular-nums mt-0.5">
                  {stats.refDistM !== null ? formatDistance(stats.refDistM) : "0 m"}
                </div>
                <div className="text-[10.5px] font-semibold text-primary">
                  {stats.refEta ?? "Origin"}
                </div>
              </div>

              <div className="rounded-2xl bg-secondary/75 p-2.5">
                <div className="text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Trail Traveled
                </div>
                <div className="font-mono text-[16px] font-extrabold tabular-nums mt-0.5">
                  {formatDistance(stats.trailDistM)}
                </div>
                <div className="text-[10.5px] text-muted-foreground">
                  {selectedMember.trail.length} waypoints
                </div>
              </div>
            </div>
          </div>

          {/* Speed & Sparkline Card */}
          <div className="rounded-[20px] bg-card/90 p-3.5 ring-1 ring-border/50 space-y-2">
            <div className="flex items-end justify-between">
              <div>
                <div className="text-[11px] font-semibold text-muted-foreground">Live Speed</div>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="font-mono text-3xl font-extrabold leading-none tracking-tight tabular-nums">
                    {convertSpeedValue(selectedMember.speedKmh, speedUnit)}
                  </span>
                  <span className="text-xs font-semibold text-muted-foreground">
                    {speedUnit === "mph" ? "mph" : "km/h"}
                  </span>
                </div>
              </div>
              <div className="text-right space-y-0.5">
                <div className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums">
                  <Compass
                    className="h-3 w-3 text-primary"
                    style={{ transform: `rotate(${selectedMember.heading ?? 0}deg)` }}
                  />
                  {compassLabel(selectedMember.heading)}
                </div>
                <div className="font-mono text-[10px] text-muted-foreground tabular-nums">
                  {formatRelativeTime(selectedMember.updatedAt, now)}
                </div>
              </div>
            </div>

            <SpeedSparkline trail={selectedMember.trail} color={selectedMember.color} />

            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-border/60 text-center">
              <div>
                <span className="text-[9.5px] uppercase tracking-wider text-muted-foreground">
                  Max{" "}
                </span>
                <span className="font-mono text-xs font-bold tabular-nums">
                  {formatSpeed(stats.maxSpeed, speedUnit)}
                </span>
              </div>
              <div>
                <span className="text-[9.5px] uppercase tracking-wider text-muted-foreground">
                  Avg{" "}
                </span>
                <span className="font-mono text-xs font-bold tabular-nums">
                  {formatSpeed(stats.avgSpeed, speedUnit)}
                </span>
              </div>
            </div>
          </div>

          {/* Accuracy & Power Grouped Grid */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-[20px] bg-card/90 p-3 ring-1 ring-border/50 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-semibold text-muted-foreground">Accuracy</span>
                <Badge variant={stats.accuracyQuality.variant} className="text-[9px] px-1.5 py-0">
                  {stats.accuracyQuality.label}
                </Badge>
              </div>
              <div className="font-mono text-lg font-extrabold tabular-nums">
                {formatAccuracy(selectedMember.accuracyM)}
              </div>
              <div className="text-[10px] text-muted-foreground">
                {selectedMember.altitudeM !== null
                  ? `Alt ${Math.round(selectedMember.altitudeM)} m`
                  : "WGS84 GPS"}
              </div>
            </div>

            <div className="rounded-[20px] bg-card/90 p-3 ring-1 ring-border/50 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-semibold text-muted-foreground">Battery</span>
                {selectedMember.isCharging && (
                  <Badge variant="live" className="text-[9px] px-1.5 py-0">
                    <Zap className="h-2.5 w-2.5 fill-current" />
                    CHG
                  </Badge>
                )}
              </div>
              <BatteryPill
                level={selectedMember.batteryLevel}
                isCharging={selectedMember.isCharging}
                compact
              />
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-500",
                    selectedMember.isCharging
                      ? "bg-emerald-500"
                      : (selectedMember.batteryLevel ?? 0) <= 20
                      ? "bg-rose-500"
                      : (selectedMember.batteryLevel ?? 0) <= 35
                      ? "bg-amber-500"
                      : "bg-primary"
                  )}
                  style={{ width: `${selectedMember.batteryLevel ?? 0}%` }}
                />
              </div>
            </div>
          </div>

          {/* Compact Connection Row */}
          {selectedMember.networkType !== "Unknown" && (
            <div className="flex items-center justify-between rounded-[20px] bg-card/90 px-3.5 py-2.5 ring-1 ring-border/50 text-xs">
              <span className="flex items-center gap-2 font-semibold text-muted-foreground">
                <Signal className="h-3.5 w-3.5 text-primary" />
                Connection
              </span>
              <span className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                <NetworkBadge networkType={selectedMember.networkType} />
                {selectedMember.downlinkMbps !== null && (
                  <span className="text-muted-foreground">
                    {selectedMember.downlinkMbps.toFixed(1)} Mbps
                  </span>
                )}
                {selectedMember.rttMs !== null && (
                  <span className="text-muted-foreground">
                    {Math.round(selectedMember.rttMs)} ms
                  </span>
                )}
              </span>
            </div>
          )}

          {/* Distances to All Other Family Members */}
          {allMembers.length > 1 && (
            <div className="space-y-1.5">
              <div className="px-1 text-[11px] font-semibold text-muted-foreground">
                Distances to Family
              </div>
              <div className="rounded-[20px] bg-card/90 overflow-hidden divide-y divide-border/60 ring-1 ring-border/50">
                {allMembers
                  .filter((o) => o.id !== selectedMember.id)
                  .map((other) => {
                    const d = haversineDistanceM(
                      selectedMember.lat,
                      selectedMember.lng,
                      other.lat,
                      other.lng
                    );
                    const bearing = computeBearingDeg(
                      selectedMember.lat,
                      selectedMember.lng,
                      other.lat,
                      other.lng
                    );
                    const eta = formatEta(d, Math.max(selectedMember.speedKmh, other.speedKmh));
                    return (
                      <button
                        key={other.id}
                        type="button"
                        onClick={() => onFocusMember(other.id)}
                        className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs hover:bg-accent/55 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 font-semibold">
                          <span
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: other.color }}
                          />
                          <span>{other.name}</span>
                          <span className="text-[10px] font-normal text-muted-foreground">
                            {cardinalDir(bearing)}
                          </span>
                        </span>
                        <span className="flex items-center gap-1.5 font-mono tabular-nums">
                          <span className="font-bold text-foreground">{formatDistance(d)}</span>
                          <span className="text-[10px] font-semibold text-primary">{eta}</span>
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Copyable Coordinates */}
          <div className="flex items-center justify-between rounded-[20px] bg-card/90 px-3.5 py-2.5 ring-1 ring-border/50">
            <div>
              <div className="text-[10px] font-semibold text-muted-foreground">Coordinates</div>
              <div className="font-mono text-xs font-semibold tabular-nums">
                {formatCoords(selectedMember.lat, selectedMember.lng)}
              </div>
            </div>
            <Button
              size="sm"
              variant="secondary"
              className="rounded-full h-8"
              onClick={() => copyCoords(selectedMember)}
            >
              {copiedCoords ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedCoords ? "Copied" : "Copy"}
            </Button>
          </div>
        </div>
      )}
    </aside>
  );
}
