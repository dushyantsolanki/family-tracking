"use client";

import React from "react";
import { Battery, BatteryCharging, BatteryLow, BatteryWarning, Signal, Wifi } from "lucide-react";
import { cn } from "@/lib/utils";
import type { NetworkGeneration, TrailPoint } from "@/lib/types";

export function NetworkBadge({
  networkType,
  className,
}: {
  networkType?: NetworkGeneration;
  className?: string;
}) {
  if (!networkType || networkType === "Unknown") return null;

  if (networkType === "Wi-Fi") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-md bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300",
          className
        )}
      >
        <Wifi className="h-3 w-3" />
        Wi-Fi
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md bg-secondary px-1.5 py-0.5 text-[10px] font-bold text-foreground/80",
        className
      )}
    >
      <Signal className="h-3 w-3 text-primary" />
      {networkType}
    </span>
  );
}

export function BatteryPill({
  level,
  isCharging,
  compact = false,
}: {
  level: number | null;
  isCharging: boolean;
  compact?: boolean;
}) {
  if (level === null || level === undefined) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground tabular-nums">
        <Battery className="h-3.5 w-3.5" />
        <span>—</span>
      </span>
    );
  }

  const pct = Math.max(0, Math.min(100, Math.round(level)));
  const isLow = pct <= 20;
  const isWarn = pct > 20 && pct <= 35;

  const tone = isCharging
    ? "text-emerald-600 dark:text-emerald-400"
    : isLow
    ? "text-rose-600 dark:text-rose-400"
    : isWarn
    ? "text-amber-600 dark:text-amber-400"
    : "text-foreground";

  const Icon = isCharging
    ? BatteryCharging
    : isLow
    ? BatteryWarning
    : isWarn
    ? BatteryLow
    : Battery;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 font-mono text-[11px] font-semibold tabular-nums",
        tone
      )}
      title={isCharging ? `Charging · ${pct}%` : `Battery · ${pct}%`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{pct}%</span>
      {!compact && isCharging && (
        <span className="rounded bg-emerald-500/15 px-1 py-0.2 text-[9px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
          CHG
        </span>
      )}
    </span>
  );
}

export function SpeedSparkline({
  trail,
  color,
  className,
}: {
  trail: TrailPoint[];
  color: string;
  className?: string;
}) {
  const points = trail.slice(-24);
  if (points.length < 2) {
    return (
      <div
        className={cn(
          "flex h-12 items-center justify-center text-[11px] text-muted-foreground",
          className
        )}
      >
        Waiting for movement data…
      </div>
    );
  }

  const width = 260;
  const height = 52;
  const padX = 4;
  const padY = 6;
  const speeds = points.map((p) => p.speedKmh);
  const maxSpeed = Math.max(10, ...speeds);

  const coords = speeds.map((s, idx) => {
    const x = padX + (idx / (speeds.length - 1)) * (width - padX * 2);
    const y = height - padY - (s / maxSpeed) * (height - padY * 2);
    return { x, y };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");

  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${height} L ${coords[0].x.toFixed(1)} ${height} Z`;
  const last = coords[coords.length - 1];
  const gradId = `spark-${color.replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={cn("h-12 w-full overflow-visible", className)}
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last.x} cy={last.y} r="3.5" fill={color} stroke="#ffffff" strokeWidth="1.5" />
    </svg>
  );
}
