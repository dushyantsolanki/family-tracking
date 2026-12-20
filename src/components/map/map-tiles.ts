import type { MapStyleId } from "@/lib/types";

export interface OverlayTileDef {
  url: string;
  subdomains?: string[];
  attribution?: string;
  maxZoom?: number;
  opacity?: number;
}

export interface MapTileDefinition {
  id: MapStyleId;
  label: string;
  shortLabel: string;
  category: "standard" | "aerial" | "topo";
  description: string;
  url: string;
  subdomains?: string[];
  attribution: string;
  maxZoom: number;
  isDark: boolean;
  previewGradient: string;
  /** Optional extra layers rendered right above the base map (e.g. labels for Hybrid/Light/Dark) */
  overlays?: OverlayTileDef[];
}

export const MAP_OVERLAY_LAYERS = {
  boundariesAndPlaces: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
    maxZoom: 19,
    opacity: 0.95,
  },
  transportation: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}",
    maxZoom: 19,
    opacity: 0.88,
  },
  lightGrayReference: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
    maxZoom: 16,
    opacity: 0.95,
  },
  darkGrayReference: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
    maxZoom: 16,
    opacity: 0.95,
  },
  hillshade: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}",
    maxZoom: 16,
    opacity: 0.34,
  },
  railTransit: {
    url: "https://{s}.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png",
    subdomains: ["a", "b", "c"],
    maxZoom: 19,
    opacity: 0.82,
    attribution:
      '&copy; <a href="https://www.openrailwaymap.org" target="_blank" rel="noreferrer">OpenRailwayMap</a>',
  },
} satisfies Record<string, OverlayTileDef>;

/**
 * Optional dedicated CARTO Basemaps API key (from https://carto.com/basemaps/apikey).
 * Note: CARTO workspace JWT access tokens do NOT authenticate basemaps.cartocdn.com raster tiles,
 * so we default all views to zero-key Esri / OpenStreetMap / OpenTopoMap tiles unless a valid
 * basemaps key is provided via NEXT_PUBLIC_CARTO_BASEMAPS_KEY.
 */
const CARTO_BASEMAPS_KEY = process.env.NEXT_PUBLIC_CARTO_BASEMAPS_KEY?.trim() ?? "";

function cartoUrl(path: string): string {
  return `https://{s}.basemaps.cartocdn.com/${path}/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(
    CARTO_BASEMAPS_KEY
  )}`;
}

export const MAP_TILE_PROVIDERS: Record<MapStyleId, MapTileDefinition> = {
  voyager: {
    id: "voyager",
    label: "Default",
    shortLabel: "Default",
    category: "standard",
    description: CARTO_BASEMAPS_KEY
      ? "CARTO Voyager road map"
      : "Clean Google Maps-style Esri Topo road view",
    url: CARTO_BASEMAPS_KEY
      ? cartoUrl("rastertiles/voyager")
      : "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
    ...(CARTO_BASEMAPS_KEY ? { subdomains: ["a", "b", "c", "d"] } : {}),
    attribution: CARTO_BASEMAPS_KEY
      ? '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions" target="_blank" rel="noreferrer">CARTO</a>'
      : "Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ, TomTom, Intermap, USGS",
    maxZoom: 19,
    isDark: false,
    previewGradient: "linear-gradient(135deg, #dbeafe 0%, #f1f5f9 45%, #dcfce7 100%)",
  },
  satellite: {
    id: "satellite",
    label: "Satellite",
    shortLabel: "Satellite",
    category: "aerial",
    description: "High-resolution aerial imagery",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri &mdash; Maxar, Earthstar Geographics, GIS User Community",
    maxZoom: 19,
    isDark: true,
    previewGradient: "linear-gradient(135deg, #0f2e1f 0%, #1d4ed8 45%, #14532d 100%)",
  },
  hybrid: {
    id: "hybrid",
    label: "Hybrid",
    shortLabel: "Hybrid",
    category: "aerial",
    description: "Satellite imagery with roads & place labels",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri &mdash; Imagery, Roads &amp; Labels",
    maxZoom: 19,
    isDark: true,
    previewGradient: "linear-gradient(135deg, #102a1d 0%, #1e3a5f 55%, #334155 100%)",
    overlays: [MAP_OVERLAY_LAYERS.transportation, MAP_OVERLAY_LAYERS.boundariesAndPlaces],
  },
  terrain: {
    id: "terrain",
    label: "Terrain",
    shortLabel: "Terrain",
    category: "topo",
    description: "Topographic contours, hills & elevation",
    url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    subdomains: ["a", "b", "c"],
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> &copy; <a href="https://opentopomap.org" target="_blank" rel="noreferrer">OpenTopoMap</a>',
    maxZoom: 17,
    isDark: false,
    previewGradient: "linear-gradient(135deg, #dcfce7 0%, #fef3c7 52%, #d6d3d1 100%)",
  },
  street: {
    id: "street",
    label: "Street",
    shortLabel: "Street",
    category: "standard",
    description: "Detailed Esri road & landmark map",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri &mdash; World Street Map",
    maxZoom: 19,
    isDark: false,
    previewGradient: "linear-gradient(135deg, #f8fafc 0%, #fde68a 50%, #bfdbfe 100%)",
  },
  osm: {
    id: "osm",
    label: "OSM",
    shortLabel: "OSM",
    category: "standard",
    description: "OpenStreetMap with buildings & POIs",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
    maxZoom: 19,
    isDark: false,
    previewGradient: "linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 50%, #bbf7d0 100%)",
  },
  light: {
    id: "light",
    label: "Clean Light",
    shortLabel: "Light",
    category: "standard",
    description: CARTO_BASEMAPS_KEY
      ? "CARTO Positron pale canvas"
      : "Esri Light Gray canvas for trails & pins",
    url: CARTO_BASEMAPS_KEY
      ? cartoUrl("light_all")
      : "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    ...(CARTO_BASEMAPS_KEY
      ? { subdomains: ["a", "b", "c", "d"] }
      : { overlays: [MAP_OVERLAY_LAYERS.lightGrayReference] }),
    attribution: CARTO_BASEMAPS_KEY
      ? '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions" target="_blank" rel="noreferrer">CARTO</a>'
      : "Tiles &copy; Esri &mdash; Light Gray Canvas",
    maxZoom: CARTO_BASEMAPS_KEY ? 20 : 16,
    isDark: false,
    previewGradient: "linear-gradient(135deg, #ffffff 0%, #f1f5f9 60%, #e2e8f0 100%)",
  },
  dark: {
    id: "dark",
    label: "Dark Mode",
    shortLabel: "Dark",
    category: "standard",
    description: CARTO_BASEMAPS_KEY
      ? "CARTO Dark Matter night theme"
      : "Esri Dark Gray night navigation map",
    url: CARTO_BASEMAPS_KEY
      ? cartoUrl("dark_all")
      : "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    ...(CARTO_BASEMAPS_KEY
      ? { subdomains: ["a", "b", "c", "d"] }
      : { overlays: [MAP_OVERLAY_LAYERS.darkGrayReference] }),
    attribution: CARTO_BASEMAPS_KEY
      ? '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions" target="_blank" rel="noreferrer">CARTO</a>'
      : "Tiles &copy; Esri &mdash; Dark Gray Canvas",
    maxZoom: CARTO_BASEMAPS_KEY ? 20 : 16,
    isDark: true,
    previewGradient: "linear-gradient(135deg, #020617 0%, #0f172a 55%, #1e293b 100%)",
  },
};

export const MAP_STYLE_LIST: MapTileDefinition[] = [
  MAP_TILE_PROVIDERS.voyager,
  MAP_TILE_PROVIDERS.satellite,
  MAP_TILE_PROVIDERS.hybrid,
  MAP_TILE_PROVIDERS.terrain,
  MAP_TILE_PROVIDERS.street,
  MAP_TILE_PROVIDERS.osm,
  MAP_TILE_PROVIDERS.light,
  MAP_TILE_PROVIDERS.dark,
];

/** Compute a real slippy-map tile URL centered on lat/lng for live thumbnail previews */
export function buildPreviewTileUrl(style: MapTileDefinition, lat: number, lng: number, zoom = 11): string {
  const n = 2 ** zoom;
  const x = Math.floor(((lng + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
  const sub = style.subdomains?.[0] ?? "a";
  return style.url
    .replace("{s}", sub)
    .replace("{z}", String(zoom))
    .replace("{x}", String(x))
    .replace("{y}", String(y))
    .replace("{r}", "");
}
