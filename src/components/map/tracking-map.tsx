"use client";

import React, { useEffect, useImperativeHandle, useRef } from "react";
import L from "leaflet";
import type { MapLayerSettings, MemberLocation } from "@/lib/types";
import {
  formatAccuracy,
  formatDistance,
  formatEta,
  formatRelativeTime,
  formatSpeed,
  getMemberPresence,
  haversineDistanceM,
} from "@/lib/geo";
import { MAP_OVERLAY_LAYERS, MAP_TILE_PROVIDERS } from "@/components/map/map-tiles";

export interface TrackingMapHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  fitAll: () => void;
  flyToLocation: (lat: number, lng: number, zoom?: number) => void;
  flyToMember: (memberId: string, zoom?: number) => void;
  invalidateSize: () => void;
}

interface TrackingMapProps {
  members: MemberLocation[];
  selectedMemberId: string | null;
  referenceMemberId: string | null;
  followMemberId: string | null;
  layers: MapLayerSettings;
  defaultCenter: [number, number];
  onSelectMember: (memberId: string | null) => void;
  onUserPan: () => void;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildMemberIcon(
  member: MemberLocation,
  isSelected: boolean,
  layers: MapLayerSettings,
  distanceFromRefM: number | null
): L.DivIcon {
  const speedText = formatSpeed(member.speedKmh, layers.speedUnit);
  const presence = getMemberPresence(member.updatedAt);
  const isMoving = member.speedKmh >= 3;
  const headingDeg = member.heading ?? 0;
  const batteryPct = member.batteryLevel !== null ? Math.round(member.batteryLevel) : null;
  const isLowBatt = batteryPct !== null && batteryPct <= 20 && !member.isCharging;
  const ringSize = isSelected ? 52 : 42;
  const safeName = escapeHtml(member.name);
  const safeInitials = escapeHtml(member.avatarInitials);

  const boltSvg = `<svg viewBox="0 0 24 24" width="11" height="11" fill="#ffffff" stroke="none"><path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z"/></svg>`;

  const speedPillHtml = layers.showSpeedTags
    ? `<div style="
        position:absolute;
        bottom:calc(100% + 6px);
        left:50%;
        transform:translateX(-50%);
        white-space:nowrap;
        display:inline-flex;
        align-items:center;
        gap:4px;
        padding:2px 7px;
        border-radius:999px;
        background:${isSelected ? "#111114" : "rgba(255,255,255,0.95)"};
        color:${isSelected ? "#f5f5f7" : "#111114"};
        border:0.5px solid ${isSelected ? member.color : "rgba(0,0,0,0.14)"};
        box-shadow:0 6px 16px -4px rgba(0,0,0,0.26);
        font-family:var(--font-jetbrains-mono),ui-monospace,monospace;
        font-size:10.5px;
        font-weight:700;
        line-height:1.2;
        letter-spacing:-0.02em;
      ">
        <span style="width:6px;height:6px;border-radius:999px;background:${
          isMoving ? member.color : "#8e8e93"
        };display:inline-block;"></span>
        <span>${speedText}</span>
      </div>`
    : "";

  const headingConeHtml =
    isMoving && member.heading !== null
      ? `<div style="
          position:absolute;
          inset:0;
          transform:rotate(${headingDeg}deg);
          pointer-events:none;
        ">
          <div style="
            position:absolute;
            top:-9px;
            left:50%;
            transform:translateX(-50%);
            width:0;height:0;
            border-left:7px solid transparent;
            border-right:7px solid transparent;
            border-bottom:11px solid ${member.color};
            filter:drop-shadow(0 1px 2px rgba(0,0,0,0.28));
          "></div>
        </div>`
      : "";

  const statusBadgeHtml = member.isCharging
    ? `<div title="Charging" style="
        position:absolute;
        right:-3px;
        bottom:-3px;
        width:18px;height:18px;
        border-radius:999px;
        background:#34c759;
        border:2px solid #ffffff;
        display:flex;align-items:center;justify-content:center;
        box-shadow:0 2px 6px rgba(52,199,89,0.5);
      ">${boltSvg}</div>`
    : isLowBatt
    ? `<div title="Low battery" style="
        position:absolute;
        right:-3px;
        bottom:-3px;
        width:16px;height:16px;
        border-radius:999px;
        background:#ff3b30;
        border:2px solid #ffffff;
        display:flex;align-items:center;justify-content:center;
        color:#fff;font-size:10px;font-weight:800;line-height:1;
      ">!</div>`
    : `<div style="
        position:absolute;
        right:-1px;
        bottom:-1px;
        width:13px;height:13px;
        border-radius:999px;
        background:${presence === "live" ? "#34c759" : presence === "idle" ? "#ff9f0a" : "#8e8e93"};
        border:2px solid #ffffff;
      "></div>`;

  const footerChipHtml = `<div style="
      position:absolute;
      top:calc(100% + 4px);
      left:50%;
      transform:translateX(-50%);
      white-space:nowrap;
      display:inline-flex;
      align-items:center;
      gap:4px;
      padding:2px 8px;
      border-radius:999px;
      background:rgba(17,17,20,0.88);
      color:#f5f5f7;
      font-size:10px;
      font-weight:600;
      line-height:1.25;
      box-shadow:0 4px 12px rgba(0,0,0,0.28);
      backdrop-filter:blur(8px);
    ">
      <span>${safeName}</span>
      ${
        batteryPct !== null
          ? `<span style="opacity:.45">·</span><span style="font-family:var(--font-jetbrains-mono),ui-monospace,monospace;color:${
              member.isCharging ? "#6ee7b7" : isLowBatt ? "#fda4af" : "#e5e5ea"
            }">${batteryPct}%${member.isCharging ? "⚡" : ""}</span>`
          : ""
      }
      ${
        distanceFromRefM !== null
          ? `<span style="opacity:.45">·</span><span style="font-family:var(--font-jetbrains-mono),ui-monospace,monospace;color:#7dd3fc;font-weight:700">${formatDistance(
              distanceFromRefM
            )}</span>`
          : ""
      }
    </div>`;

  const html = `
    <div style="position:relative;width:${ringSize}px;height:${ringSize}px;display:flex;align-items:center;justify-content:center;">
      ${
        presence === "live"
          ? `<div class="gps-pulse-ring" style="position:absolute;inset:0;border-radius:999px;background:${member.color};opacity:0.3;"></div>`
          : ""
      }
      ${headingConeHtml}
      ${speedPillHtml}
      <div style="
        position:relative;
        width:${isSelected ? 40 : 34}px;
        height:${isSelected ? 40 : 34}px;
        border-radius:999px;
        background:${member.color};
        border:${isSelected ? "3.5px" : "3px"} solid #ffffff;
        box-shadow:0 8px 20px -4px rgba(0,0,0,0.42), 0 0 0 ${isSelected ? "3px" : "1px"} ${
    isSelected ? member.color : "rgba(0,0,0,0.12)"
  };
        color:#ffffff;
        font-weight:800;
        font-size:${isSelected ? "13px" : "11.5px"};
        letter-spacing:-0.02em;
        display:flex;align-items:center;justify-content:center;
      ">
        ${safeInitials}
        ${statusBadgeHtml}
      </div>
      ${footerChipHtml}
    </div>
  `;

  return L.divIcon({
    html,
    className: "kinmap-smooth-marker",
    iconSize: [ringSize, ringSize],
    iconAnchor: [ringSize / 2, ringSize / 2],
  });
}

export const TrackingMap = React.forwardRef<TrackingMapHandle, TrackingMapProps>(
  function TrackingMap(
    {
      members,
      selectedMemberId,
      referenceMemberId,
      followMemberId,
      layers,
      defaultCenter,
      onSelectMember,
      onUserPan,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<L.Map | null>(null);
    const tileLayerRef = useRef<L.TileLayer | null>(null);
    const tileOverlayGroupRef = useRef<L.LayerGroup | null>(null);
    const hasInitialFitRef = useRef(false);

    const distanceGroupRef = useRef<L.LayerGroup | null>(null);
    const trailsGroupRef = useRef<L.LayerGroup | null>(null);
    const accuracyGroupRef = useRef<L.LayerGroup | null>(null);

    const memberMarkersRef = useRef<Map<string, L.Marker>>(new Map());
    const membersRef = useRef<MemberLocation[]>(members);
    const onSelectRef = useRef(onSelectMember);
    const onUserPanRef = useRef(onUserPan);

    useEffect(() => {
      membersRef.current = members;
      onSelectRef.current = onSelectMember;
      onUserPanRef.current = onUserPan;
    }, [members, onSelectMember, onUserPan]);

    // Initialize Leaflet map once
    useEffect(() => {
      if (!containerRef.current || mapRef.current) return;

      const map = L.map(containerRef.current, {
        center: defaultCenter,
        zoom: 13,
        zoomControl: false,
        attributionControl: true,
        preferCanvas: true,
      });

      const initialTile = MAP_TILE_PROVIDERS[layers.mapStyle] ?? MAP_TILE_PROVIDERS.voyager;
      const tileLayer = L.tileLayer(initialTile.url, {
        attribution: initialTile.attribution,
        maxZoom: initialTile.maxZoom,
        ...(initialTile.subdomains ? { subdomains: initialTile.subdomains } : {}),
      }).addTo(map);

      tileLayerRef.current = tileLayer;
      tileOverlayGroupRef.current = L.layerGroup().addTo(map);
      accuracyGroupRef.current = L.layerGroup().addTo(map);
      trailsGroupRef.current = L.layerGroup().addTo(map);
      distanceGroupRef.current = L.layerGroup().addTo(map);

      map.on("dragstart", () => {
        onUserPanRef.current();
      });

      map.on("click", () => {
        onSelectRef.current(null);
      });

      L.control.scale({ position: "bottomleft", imperial: layers.speedUnit === "mph" }).addTo(map);

      mapRef.current = map;

      const observer = new ResizeObserver(() => {
        map.invalidateSize();
      });
      observer.observe(containerRef.current);

      const markersMap = memberMarkersRef.current;
      return () => {
        observer.disconnect();
        map.remove();
        mapRef.current = null;
        markersMap.clear();
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Switch base map tile provider + reference overlays dynamically
    useEffect(() => {
      const map = mapRef.current;
      const overlayGroup = tileOverlayGroupRef.current;
      if (!map || !overlayGroup) return;

      const def = MAP_TILE_PROVIDERS[layers.mapStyle] ?? MAP_TILE_PROVIDERS.voyager;
      if (tileLayerRef.current) {
        map.removeLayer(tileLayerRef.current);
      }
      tileLayerRef.current = L.tileLayer(def.url, {
        attribution: def.attribution,
        maxZoom: def.maxZoom,
        ...(def.subdomains ? { subdomains: def.subdomains } : {}),
      }).addTo(map);
      tileLayerRef.current.bringToBack();

      overlayGroup.clearLayers();

      const addOverlay = (ov: {
        url: string;
        subdomains?: string[];
        maxZoom?: number;
        opacity?: number;
        attribution?: string;
      }) => {
        L.tileLayer(ov.url, {
          maxZoom: ov.maxZoom ?? 19,
          opacity: ov.opacity ?? 0.9,
          ...(ov.subdomains ? { subdomains: ov.subdomains } : {}),
          ...(ov.attribution ? { attribution: ov.attribution } : {}),
        }).addTo(overlayGroup);
      };

      if (layers.showHillshade && layers.mapStyle !== "terrain") {
        addOverlay(MAP_OVERLAY_LAYERS.hillshade);
      }

      const hasBuiltInLabels = Boolean(def.overlays && def.overlays.length > 0);
      if (def.overlays) {
        for (const ov of def.overlays) {
          addOverlay(ov);
        }
      }

      if (!hasBuiltInLabels && layers.showSatelliteLabels && layers.mapStyle === "satellite") {
        addOverlay(MAP_OVERLAY_LAYERS.transportation);
        addOverlay(MAP_OVERLAY_LAYERS.boundariesAndPlaces);
      }

      if (layers.showRailTransit) {
        addOverlay(MAP_OVERLAY_LAYERS.railTransit);
      }
    }, [layers.mapStyle, layers.showSatelliteLabels, layers.showHillshade, layers.showRailTransit]);

    // Fit map cleanly on first loaded snapshot
    useEffect(() => {
      const map = mapRef.current;
      if (!map || hasInitialFitRef.current || members.length === 0) return;
      hasInitialFitRef.current = true;
      const bounds = L.latLngBounds(members.map((m) => [m.lat, m.lng] as [number, number]));
      if (bounds.isValid()) {
        map.fitBounds(bounds.pad(0.28), { maxZoom: 14, animate: false });
      }
    }, [members]);

    // Follow active member smoothly
    useEffect(() => {
      const map = mapRef.current;
      if (!map || !followMemberId) return;
      const target = members.find((m) => m.id === followMemberId);
      if (!target) return;
      map.panTo([target.lat, target.lng], { animate: true, duration: 0.6 });
    }, [followMemberId, members]);

    // Update all overlays & markers reactively
    useEffect(() => {
      const map = mapRef.current;
      const accuracyGroup = accuracyGroupRef.current;
      const trailsGroup = trailsGroupRef.current;
      const distanceGroup = distanceGroupRef.current;

      if (!map || !accuracyGroup || !trailsGroup || !distanceGroup) return;

      accuracyGroup.clearLayers();
      trailsGroup.clearLayers();
      distanceGroup.clearLayers();

      const refMember =
        (referenceMemberId ? members.find((m) => m.id === referenceMemberId) : null) ??
        (selectedMemberId ? members.find((m) => m.id === selectedMemberId) : null) ??
        members[0] ??
        null;

      // Live Distance Lines + frosted iOS midpoint pills
      if (layers.showDistanceLines && refMember && members.length >= 2) {
        const darkBase = MAP_TILE_PROVIDERS[layers.mapStyle]?.isDark ?? false;
        for (const other of members) {
          if (other.id === refMember.id) continue;
          const distM = haversineDistanceM(refMember.lat, refMember.lng, other.lat, other.lng);
          const avgSpeed = Math.max(refMember.speedKmh, other.speedKmh);
          const eta = formatEta(distM, avgSpeed);
          const isFocusedPair =
            selectedMemberId === refMember.id || selectedMemberId === other.id;

          L.polyline(
            [
              [refMember.lat, refMember.lng],
              [other.lat, other.lng],
            ],
            {
              color: darkBase ? "#000000" : "#ffffff",
              weight: isFocusedPair ? 5 : 3.5,
              opacity: isFocusedPair ? 0.65 : 0.4,
              interactive: false,
            }
          ).addTo(distanceGroup);

          L.polyline(
            [
              [refMember.lat, refMember.lng],
              [other.lat, other.lng],
            ],
            {
              color: "#007aff",
              weight: isFocusedPair ? 2.4 : 1.7,
              opacity: isFocusedPair ? 0.92 : 0.58,
              dashArray: "7 6",
              interactive: false,
            }
          ).addTo(distanceGroup);

          const midLat = (refMember.lat + other.lat) / 2;
          const midLng = (refMember.lng + other.lng) / 2;
          L.marker([midLat, midLng], {
            interactive: false,
            zIndexOffset: 420,
            icon: L.divIcon({
              className: "",
              iconSize: [0, 0],
              html: `<div style="
                transform:translate(-50%,-50%);
                white-space:nowrap;
                display:inline-flex;
                align-items:center;
                gap:5px;
                padding:3px 9px;
                border-radius:999px;
                background:rgba(255,255,255,0.92);
                color:#111114;
                border:0.5px solid rgba(0,122,255,0.35);
                box-shadow:0 6px 18px -4px rgba(0,0,0,0.22);
                backdrop-filter:blur(12px);
                -webkit-backdrop-filter:blur(12px);
                font-family:var(--font-jetbrains-mono),ui-monospace,monospace;
                font-size:10px;
                font-weight:700;
                line-height:1.2;
              ">
                <span style="width:6px;height:6px;border-radius:999px;background:#007aff;display:inline-block;"></span>
                <span>${formatDistance(distM)}</span>
                <span style="opacity:.45">·</span>
                <span style="color:#007aff">${eta}</span>
              </div>`,
            }),
          }).addTo(distanceGroup);
        }
      }

      const activeIds = new Set<string>();
      const darkBase = MAP_TILE_PROVIDERS[layers.mapStyle]?.isDark ?? false;

      for (const member of members) {
        activeIds.add(member.id);
        const isSelected = selectedMemberId === member.id;

        if (layers.showAccuracy && member.accuracyM > 0) {
          L.circle([member.lat, member.lng], {
            radius: Math.max(8, member.accuracyM),
            color: member.color,
            weight: isSelected ? 1.8 : 1.2,
            opacity: isSelected ? 0.72 : 0.45,
            dashArray: "4 4",
            fillColor: member.color,
            fillOpacity: isSelected ? 0.18 : 0.11,
            interactive: false,
          }).addTo(accuracyGroup);
        }

        if (layers.showTrails && member.trail.length >= 2) {
          const latLngs: [number, number][] = member.trail.map((pt) => [pt.lat, pt.lng]);

          L.polyline(latLngs, {
            color: darkBase ? "#000000" : "#ffffff",
            weight: isSelected ? 8.5 : 6.5,
            opacity: isSelected ? 0.88 : 0.65,
            lineCap: "round",
            lineJoin: "round",
            interactive: false,
          }).addTo(trailsGroup);

          L.polyline(latLngs, {
            color: member.color,
            weight: isSelected ? 5 : 3.5,
            opacity: isSelected ? 0.96 : 0.76,
            lineCap: "round",
            lineJoin: "round",
            interactive: false,
          }).addTo(trailsGroup);

          if (layers.showTrailDots) {
            const step = isSelected ? 1 : 3;
            for (let i = 0; i < member.trail.length - 1; i += step) {
              const pt = member.trail[i];
              const dot = L.circleMarker([pt.lat, pt.lng], {
                radius: isSelected ? 4 : 2.8,
                color: "#ffffff",
                weight: 1.4,
                fillColor: member.color,
                fillOpacity: 0.9,
              });
              dot.bindTooltip(
                `<div style="font-family:var(--font-jetbrains-mono),ui-monospace,monospace;font-size:10.5px;line-height:1.35;">
                  <strong>${escapeHtml(member.name)}</strong><br/>
                  ${formatSpeed(pt.speedKmh, layers.speedUnit)} · ${formatAccuracy(pt.accuracyM)}<br/>
                  ${formatRelativeTime(pt.timestamp)}
                </div>`,
                { direction: "top", offset: [0, -4] }
              );
              dot.addTo(trailsGroup);
            }
          }
        }

        const existing = memberMarkersRef.current.get(member.id);
        const distanceFromRefM =
          refMember && refMember.id !== member.id
            ? haversineDistanceM(refMember.lat, refMember.lng, member.lat, member.lng)
            : null;
        const icon = buildMemberIcon(member, isSelected, layers, distanceFromRefM);

        if (existing) {
          existing.setLatLng([member.lat, member.lng]);
          existing.setIcon(icon);
          existing.setZIndexOffset(isSelected ? 1000 : 600);
        } else {
          const marker = L.marker([member.lat, member.lng], {
            icon,
            zIndexOffset: isSelected ? 1000 : 600,
          }).addTo(map);
          marker.on("click", (e) => {
            L.DomEvent.stopPropagation(e);
            onSelectRef.current(member.id);
          });
          memberMarkersRef.current.set(member.id, marker);
        }
      }

      for (const [id, marker] of memberMarkersRef.current.entries()) {
        if (!activeIds.has(id)) {
          map.removeLayer(marker);
          memberMarkersRef.current.delete(id);
        }
      }
    }, [members, selectedMemberId, referenceMemberId, layers]);

    useImperativeHandle(ref, () => ({
      zoomIn: () => mapRef.current?.zoomIn(),
      zoomOut: () => mapRef.current?.zoomOut(),
      fitAll: () => {
        const map = mapRef.current;
        const list = membersRef.current;
        if (!map || list.length === 0) return;
        const bounds = L.latLngBounds(list.map((m) => [m.lat, m.lng] as [number, number]));
        if (bounds.isValid()) {
          map.fitBounds(bounds.pad(0.26), { maxZoom: 15, animate: true, duration: 0.55 });
        }
      },
      flyToLocation: (lat: number, lng: number, zoom = 15) => {
        mapRef.current?.flyTo([lat, lng], zoom, { animate: true, duration: 0.65 });
      },
      flyToMember: (memberId: string, zoom = 15) => {
        const target = membersRef.current.find((m) => m.id === memberId);
        if (target && mapRef.current) {
          mapRef.current.flyTo([target.lat, target.lng], Math.max(mapRef.current.getZoom(), zoom), {
            animate: true,
            duration: 0.6,
          });
        }
      },
      invalidateSize: () => mapRef.current?.invalidateSize(),
    }));

    return (
      <div
        ref={containerRef}
        className="h-full w-full select-none outline-none"
        aria-label="Live family tracking map"
      />
    );
  }
);
