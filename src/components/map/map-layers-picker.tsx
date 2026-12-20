"use client";

import React from "react";
import { Check, Crosshair, Gauge, Mountain, Route, Ruler, Tag, TrainFront, X } from "lucide-react";
import {
  buildPreviewTileUrl,
  MAP_STYLE_LIST,
  MAP_TILE_PROVIDERS,
} from "@/components/map/map-tiles";
import type { MapLayerSettings, MapStyleId } from "@/lib/types";
import { cn } from "@/lib/utils";

interface MapLayersPickerProps {
  open: boolean;
  onClose: () => void;
  layers: MapLayerSettings;
  previewLat: number;
  previewLng: number;
  onSelectStyle: (styleId: MapStyleId) => void;
  onToggleLayer: (
    key:
      | "showTrails"
      | "showAccuracy"
      | "showSpeedTags"
      | "showTrailDots"
      | "showSatelliteLabels"
      | "showRailTransit"
      | "showHillshade"
      | "showDistanceLines"
  ) => void;
}

export function MapLayersPicker({
  open,
  onClose,
  layers,
  previewLat,
  previewLng,
  onSelectStyle,
  onToggleLayer,
}: MapLayersPickerProps) {
  if (!open) return null;

  const detailToggles: Array<{
    key: "showSatelliteLabels" | "showHillshade" | "showRailTransit";
    label: string;
    icon: React.ReactNode;
    hint?: string;
  }> = [
    {
      key: "showSatelliteLabels",
      label: "Labels",
      icon: <Tag className="h-3.5 w-3.5" />,
      hint: "Roads & places on Satellite",
    },
    {
      key: "showHillshade",
      label: "Relief",
      icon: <Mountain className="h-3.5 w-3.5" />,
      hint: "Terrain hillshade",
    },
    {
      key: "showRailTransit",
      label: "Transit",
      icon: <TrainFront className="h-3.5 w-3.5" />,
      hint: "Rail & metro lines",
    },
  ];

  const trackingToggles: Array<{
    key: "showDistanceLines" | "showTrails" | "showAccuracy" | "showSpeedTags" | "showTrailDots";
    label: string;
    icon?: React.ReactNode;
  }> = [
    { key: "showDistanceLines", label: "Distances", icon: <Ruler className="h-3.5 w-3.5" /> },
    { key: "showTrails", label: "Trails", icon: <Route className="h-3.5 w-3.5" /> },
    { key: "showAccuracy", label: "Accuracy", icon: <Crosshair className="h-3.5 w-3.5" /> },
    { key: "showSpeedTags", label: "Speed", icon: <Gauge className="h-3.5 w-3.5" /> },
    { key: "showTrailDots", label: "Waypoints" },
  ];

  return (
    <div className="ios-glass-strong w-[312px] sm:w-[350px] max-h-[74dvh] overflow-y-auto hud-scroll rounded-[26px] p-4 animate-hud-in">
      <div className="flex items-center justify-between pb-3">
        <div>
          <div className="text-[15px] font-bold tracking-tight text-foreground">Choose Map</div>
          <div className="text-[11px] text-muted-foreground">
            OpenStreetMap, Esri &amp; OpenTopoMap
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-7 w-7 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-colors hover:text-foreground cursor-pointer"
          aria-label="Close map picker"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-4 gap-2.5">
        {MAP_STYLE_LIST.map((style) => {
          const active = layers.mapStyle === style.id;
          const thumbUrl = buildPreviewTileUrl(style, previewLat, previewLng, 11);
          return (
            <button
              key={style.id}
              type="button"
              onClick={() => onSelectStyle(style.id)}
              className="group flex flex-col items-center gap-1.5 focus:outline-none cursor-pointer"
              title={style.description}
            >
              <div
                className={cn(
                  "relative h-[58px] w-full overflow-hidden rounded-[15px] border-2 transition-all duration-150",
                  active
                    ? "border-primary ring-3 ring-primary/20 scale-[1.03] shadow-md"
                    : "border-white/50 dark:border-white/10 group-hover:border-primary/50"
                )}
                style={{ background: style.previewGradient }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={thumbUrl}
                  alt={`${style.label} preview`}
                  loading="lazy"
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                />
                {style.id === "hybrid" && (
                  <div className="pointer-events-none absolute inset-0 flex items-end justify-center pb-0.5">
                    <span className="rounded-full bg-black/60 px-1.5 py-[1px] text-[7px] font-bold text-white tracking-wider">
                      +LABELS
                    </span>
                  </div>
                )}
                {active && (
                  <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
                    <Check className="h-2.5 w-2.5 stroke-[3]" />
                  </span>
                )}
              </div>
              <span
                className={cn(
                  "text-[10.5px] leading-tight text-center",
                  active ? "text-primary font-bold" : "text-foreground/85 font-medium"
                )}
              >
                {style.shortLabel}
              </span>
            </button>
          );
        })}
      </div>

      <div className="pt-3.5 mt-3.5 border-t border-border/70">
        <div className="text-[11px] font-semibold text-muted-foreground mb-2 px-0.5">
          Map Details
        </div>
        <div className="grid grid-cols-3 gap-2">
          {detailToggles.map((item) => {
            const active = layers[item.key];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onToggleLayer(item.key)}
                title={item.hint}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-2xl border px-2 py-2.5 text-[11px] font-semibold transition-all cursor-pointer",
                  active
                    ? "border-primary/40 bg-primary/14 text-primary"
                    : "border-transparent bg-secondary text-foreground/80 hover:bg-accent"
                )}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="pt-3.5 mt-3.5 border-t border-border/70">
        <div className="text-[11px] font-semibold text-muted-foreground mb-2 px-0.5">
          Live Tracking
        </div>
        <div className="flex flex-wrap gap-1.5">
          {trackingToggles.map((item) => {
            const active = layers[item.key];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onToggleLayer(item.key)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition-all cursor-pointer",
                  active
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "bg-secondary text-foreground/80 hover:bg-accent"
                )}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Compact iOS floating map-style thumbnail trigger */
export function MapStyleQuickButton({
  currentStyle,
  previewLat,
  previewLng,
  onClick,
}: {
  currentStyle: MapStyleId;
  previewLat: number;
  previewLng: number;
  onClick: () => void;
}) {
  const isAerial = currentStyle === "satellite" || currentStyle === "hybrid";
  const teaserStyle = isAerial ? MAP_TILE_PROVIDERS.voyager : MAP_TILE_PROVIDERS.hybrid;
  const thumbUrl = buildPreviewTileUrl(teaserStyle, previewLat, previewLng, 11);

  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative h-[58px] w-[58px] overflow-hidden rounded-[18px] border-2 border-white/90 dark:border-white/20 shadow-xl transition-transform hover:scale-105 cursor-pointer"
      style={{ background: teaserStyle.previewGradient }}
      aria-label="Choose map style"
      title="Switch Satellite, Hybrid, Terrain, Street & more"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={thumbUrl}
        alt="Switch map view"
        className="h-full w-full object-cover"
        onError={(e) => {
          e.currentTarget.style.display = "none";
        }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
      <div className="absolute inset-x-0 bottom-1 text-center text-[9.5px] font-bold text-white drop-shadow-sm">
        Maps
      </div>
    </button>
  );
}
