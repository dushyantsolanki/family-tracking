# KinMap — Live Family Tracking PWA

A production-ready, **iPhone Maps-style** live family tracking **Progressive Web Application** built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS v4**, **shadcn/ui (Radix primitives)**, and **Leaflet** using open-source map tiles.

## Key Features

- **iPhone Maps Liquid Glass UI** — Frosted translucent bottom sheet (mobile) / floating card (desktop), iOS segmented controls, smooth spring modals, and light/dark mode.
- **Multi-user live map tracking** — Real-time sync between 2 or more browsers/devices via **Server-Sent Events (SSE)** (`GET /api/stream`).
- **Live Distance & ETA** — Dashed distance lines with frosted midpoint distance/ETA pills on the map, distance-away badges on pins and member rows, and a dedicated Distance inspector card.
- **Breadcrumb trailing** — Double-layered route polylines with interactive timestamped waypoint dots showing historical speed, accuracy, and position.
- **GPS accuracy radius** — Live meter-scaled accuracy circle around each member pin.
- **Live speed display** — Floating speed pills on each map pin (`km/h` or `mph`), rotating directional heading cone, speedometer readout, max/avg speed, and SVG speed sparkline.
- **Battery & charging status** — Live `navigator.getBattery()` readings on supported browsers with emerald charging bolt badges and progress bars.
- **8 Open-Source Map Views** — Switchable via the live thumbnail **Choose Map** sheet:
  - **Default** (Esri World Topo Map / optional CARTO Voyager)
  - **Satellite** (Esri World Imagery)
  - **Hybrid** (Satellite + roads & place labels)
  - **Terrain** (OpenTopoMap topographic contours)
  - **Street** (Esri World Street Map)
  - **OSM** (OpenStreetMap Standard)
  - **Clean Light** (Esri Light Gray Canvas / optional CARTO Positron)
  - **Dark Mode** (Esri Dark Gray Canvas / optional CARTO Dark Matter)
  - **Map Details**: toggleable **Labels**, **Relief** hillshade, and **Transit** rail/metro lines.
- **Progressive Web App (PWA)** — Web manifest, install prompt, and service worker (`public/sw.js`) with offline map tile caching.
- **Family Circles & Invite Codes** — Create private circles, share invite links (`/?circle=<id>`), and join via code.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. The app launches directly into your **Solanki Family** (`KIN-HOME`) MongoDB-backed circle — tap the **GPS arrow** (or **Share My GPS**) to broadcast your real location, and share the invite link with family members to track together live.

## REST API Ingestion

Push live GPS updates from any device or companion script to `POST /api/locations`:

```bash
curl -X POST http://localhost:3000/api/locations \
  -H "Content-Type: application/json" \
  -d '{
    "circleId": "family-home",
    "memberId": "dad-phone",
    "name": "Dad Mobile",
    "lat": 23.0355,
    "lng": 72.5485,
    "accuracyM": 8,
    "speedKmh": 44,
    "heading": 128,
    "batteryLevel": 82,
    "isCharging": true,
    "networkType": "5G"
  }'
```

## API Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness/health probe |
| `GET` | `/api/locations?circleId=...` | Fetch circle members & trails |
| `POST` | `/api/locations` | Ingest live telemetry (validated with Zod) |
| `DELETE` | `/api/locations/trail` | Clear trails for a circle or specific member |
| `GET` | `/api/stream?circleId=...` | Real-time Server-Sent Events (SSE) stream |
| `GET` | `/api/circles` | List active family circles |
| `POST` | `/api/circles` | Create a new private circle with invite code |
| `POST` | `/api/circles/join` | Lookup & join circle by invite code |

## Production Build & Run

```bash
npm run build
npm start
```

Environment variables (see `.env.example`):
- `MONGODB_URI` — MongoDB connection string (Atlas or self-hosted).
- `MONGODB_DB_NAME` — Optional database name override (defaults to `familytracking`).
- `TRACKER_API_KEY` — Optional secret key required on external `POST /api/locations` requests (`x-api-key` or `Authorization: Bearer <key>`).
- `NEXT_PUBLIC_CARTO_BASEMAPS_KEY` — Optional dedicated CARTO Basemaps key from https://carto.com/basemaps/apikey.

## HTTPS & Geolocation

Modern browsers require **HTTPS** (or `http://localhost`) for Geolocation, Battery API, and PWA Service Worker installation.
