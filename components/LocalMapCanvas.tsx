"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import {
  Bike,
  Box,
  Compass,
  Footprints,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Route,
  Search,
  Waves,
  X,
} from "lucide-react";
import {
  CreatorAccountType,
  LilleAddressSuggestion,
  LilleRoute,
  MapFocusTarget,
  Quest,
  ScaleLevel,
} from "@/lib/types";

interface LocalMapCanvasProps {
  quests: Quest[];
  selectedQuestId: string | null;
  focusTarget?: MapFocusTarget | null;
  rightPanelOpen?: boolean;
  scale: ScaleLevel;
  deuleTransformed: boolean;
  deulePontonCount: number;
  activeRoute?: LilleRoute | null;
  onRouteChange?: (route: LilleRoute | null) => void;
  onFollowRouteIn3D?: () => void;
  onSelectQuest: (quest: Quest) => void;
}

const LILLE_ORIGIN_PRESETS = [
  { id: "grand-place" as const, label: "Grand'Place", lat: 50.6369, lng: 3.0635 },
  { id: "euratech" as const, label: "EuraTech", lat: 50.6333, lng: 3.0205 },
];

function formatRouteDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

type SponsorFilter = "all" | CreatorAccountType;

const SPONSOR_COLORS: Record<CreatorAccountType, string> = {
  entreprise: "#a78bfa",
  mairie: "#2dd4bf",
  association: "#6ee7b7",
  institution: "#60a5fa",
};

const SPONSOR_LABELS: Record<CreatorAccountType, string> = {
  entreprise: "Entreprise",
  mairie: "Mairie",
  association: "Association",
  institution: "Institution",
};

// Geometric trace of the Haute-Deûle through Lille
const DEULE_GEOJSON: GeoJSON.Feature<GeoJSON.LineString> = {
  type: "Feature",
  properties: { name: "Canal de la Deûle" },
  geometry: {
    type: "LineString",
    coordinates: [
      [3.0055, 50.6195],
      [3.0128, 50.6258],
      [3.0205, 50.6315],
      [3.0252, 50.6338],
      [3.0308, 50.632],
      [3.0352, 50.6305],
      [3.0356, 50.6352],
      [3.0385, 50.6396],
      [3.0432, 50.6435],
      [3.0492, 50.6468],
      [3.0558, 50.6494],
      [3.0615, 50.6524],
    ],
  },
};

const LILLE_CENTER: [number, number] = [3.045, 50.637];
const FRANCE_CENTER: [number, number] = [2.35, 48.8];
const FRANCE_ZOOM = 5.4;
const EUROPE_CENTER: [number, number] = [4.6, 48.2];
const EUROPE_ZOOM = 4.35;

function safeSetPaint(
  map: maplibregl.Map,
  layerId: string,
  prop: Parameters<maplibregl.Map["setPaintProperty"]>[1],
  value: Parameters<maplibregl.Map["setPaintProperty"]>[2]
) {
  if (map.getLayer(layerId)) {
    map.setPaintProperty(layerId, prop, value);
  }
}

function safeSetLayout(
  map: maplibregl.Map,
  layerId: string,
  prop: Parameters<maplibregl.Map["setLayoutProperty"]>[1],
  value: Parameters<maplibregl.Map["setLayoutProperty"]>[2]
) {
  if (map.getLayer(layerId)) {
    map.setLayoutProperty(layerId, prop, value);
  }
}

/**
 * Restyle OpenFreeMap Positron to a deep night-slate map inspired by the Seattle reference:
 * midnight blue water, crisp slate street grid, warm amber highways, sand-gold city labels.
 */
function applyOdysseyDarkMapStyle(map: maplibregl.Map) {
  safeSetPaint(map, "background", "background-color", "#1b2430");
  safeSetPaint(map, "landuse_residential", "fill-color", "#1f2936");
  safeSetPaint(map, "park", "fill-color", "#182e29");
  safeSetPaint(map, "landcover_wood", "fill-color", "#1c352f");
  safeSetPaint(map, "landcover_grass", "fill-color", "#192f2a");
  ["landcover_ice", "glacier"].forEach((id) =>
    safeSetPaint(map, id, "fill-color", "#243242")
  );
  safeSetPaint(map, "water", "fill-color", "#0c1727");
  safeSetPaint(map, "waterway", "line-color", "#10223a");
  safeSetPaint(map, "building", "fill-color", "#233040");
  safeSetPaint(map, "building", "fill-outline-color", "#2b3a4c");

  // Warm amber highways & dark casings
  [
    "highway_motorway_subtle",
    "highway_motorway_inner",
    "highway_motorway_bridge_inner",
    "tunnel_motorway_inner",
  ].forEach((id) => safeSetPaint(map, id, "line-color", "#8c7a56"));

  [
    "highway_motorway_casing",
    "highway_motorway_bridge_casing",
    "tunnel_motorway_casing",
  ].forEach((id) => safeSetPaint(map, id, "line-color", "#141d28"));

  ["highway_major_subtle", "highway_major_inner"].forEach((id) =>
    safeSetPaint(map, id, "line-color", "#5d5a4f")
  );
  safeSetPaint(map, "highway_major_casing", "line-color", "#18222e");

  // Crisp slate urban street grid
  safeSetPaint(map, "highway_minor", "line-color", [
    "interpolate",
    ["linear"],
    ["zoom"],
    8,
    "#253342",
    12,
    "#314254",
    15,
    "#3b4f64",
  ]);
  safeSetPaint(map, "highway_path", "line-color", "#24313f");

  ["railway", "railway_transit", "railway_service"].forEach((id) =>
    safeSetPaint(map, id, "line-color", "#253240")
  );

  safeSetPaint(map, "boundary_2", "line-color", "#3e526b");
  safeSetPaint(map, "boundary_3", "line-color", "#2a3a4e");

  [
    "highway-shield-non-us",
    "highway-shield-us-interstate",
    "road_shield_us",
  ].forEach((id) => safeSetLayout(map, id, "visibility", "none"));

  // Primary sand-gold labels
  [
    "label_city_capital",
    "label_city",
    "label_country_1",
    "label_country_2",
  ].forEach((id) => {
    safeSetPaint(map, id, "text-color", "#d6a86e");
    safeSetPaint(map, id, "text-halo-color", "#0e1722");
    safeSetPaint(map, id, "text-halo-width", 1.8);
  });

  // Secondary muted slate-sand labels
  [
    "label_country_3",
    "label_state",
    "label_town",
    "label_village",
    "label_other",
  ].forEach((id) => {
    safeSetPaint(map, id, "text-color", "#8e9ba8");
    safeSetPaint(map, id, "text-halo-color", "#111a26");
    safeSetPaint(map, id, "text-halo-width", 1.5);
  });

  [
    "highway-name-path",
    "highway-name-minor",
    "highway-name-major",
  ].forEach((id) => {
    safeSetPaint(map, id, "text-color", "#7f90a1");
    safeSetPaint(map, id, "text-halo-color", "#131c28");
    safeSetPaint(map, id, "text-halo-width", 1.4);
  });

  [
    "waterway_line_label",
    "water_name_point_label",
    "water_name_line_label",
  ].forEach((id) => {
    safeSetPaint(map, id, "text-color", "#4d729c");
    safeSetPaint(map, id, "text-halo-color", "#0c1727");
    safeSetPaint(map, id, "text-halo-width", 1.4);
  });
}

function getQuestPinGlyph(quest: Quest): string {
  if (quest.id.includes("deule")) {
    return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#0c1727" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/></svg>`;
  }
  if (quest.sponsorType === "entreprise") {
    return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#0c1727" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="7" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>`;
  }
  return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#0c1727" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z"/><circle cx="12" cy="10" r="2.5"/></svg>`;
}

function questsToGeoJson(quests: Quest[]): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: "FeatureCollection",
    features: quests.map((q) => ({
      type: "Feature",
      properties: {
        id: q.id,
        title: q.title,
        scale: q.scale,
        sponsorType: q.sponsorType ?? "association",
        progress: q.progress,
        shortPlace: q.locationLabel.split("·")[1]?.trim() || q.locationLabel,
      },
      geometry: {
        type: "Point",
        coordinates: [q.coordinates.lng, q.coordinates.lat],
      },
    })),
  };
}

export function LocalMapCanvas({
  quests,
  selectedQuestId,
  focusTarget = null,
  rightPanelOpen = false,
  scale,
  deuleTransformed,
  deulePontonCount,
  activeRoute = null,
  onRouteChange,
  onFollowRouteIn3D,
  onSelectQuest,
}: LocalMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const selectedMarkerRef = useRef<maplibregl.Marker | null>(null);
  const routeMarkersRef = useRef<maplibregl.Marker[]>([]);
  const pontonMarkerRef = useRef<maplibregl.Marker | null>(null);
  const styleLoadedRef = useRef(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [addressResults, setAddressResults] = useState<LilleAddressSuggestion[]>([]);
  const [addressSearching, setAddressSearching] = useState(false);
  const [routeLoading, setRouteLoading] = useState(false);
  const [travelMode, setTravelMode] = useState<"foot" | "bike">(
    activeRoute?.travelMode ?? "foot"
  );
  const [originPresetId, setOriginPresetId] = useState<"grand-place" | "euratech">(
    "grand-place"
  );
  const [isTilted, setIsTilted] = useState(scale === "QUARTIER");
  const [sponsorFilter, setSponsorFilter] = useState<SponsorFilter>("all");
  const [activePreset, setActivePreset] = useState<"europe" | "france" | "lille">(
    scale === "QUARTIER" ? "lille" : "france"
  );

  const activeRouteRef = useRef<LilleRoute | null>(activeRoute);
  activeRouteRef.current = activeRoute;

  const earthQuests = useMemo(
    () => quests.filter((q) => q.planet === "earth"),
    [quests]
  );

  const questsRef = useRef(earthQuests);
  questsRef.current = earthQuests;
  const focusTargetRef = useRef(focusTarget);
  focusTargetRef.current = focusTarget;
  const onSelectQuestRef = useRef(onSelectQuest);
  onSelectQuestRef.current = onSelectQuest;

  const filteredEarthQuests = useMemo(() => {
    if (sponsorFilter === "all") return earthQuests;
    return earthQuests.filter(
      (q) => (q.sponsorType ?? "association") === sponsorFilter
    );
  }, [earthQuests, sponsorFilter]);

  const sponsorCounts = useMemo(() => {
    const counts = {
      all: earthQuests.length,
      entreprise: 0,
      mairie: 0,
      association: 0,
      institution: 0,
    };
    for (const q of earthQuests) {
      const t = q.sponsorType ?? "association";
      counts[t] += 1;
    }
    return counts;
  }, [earthQuests]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = filteredEarthQuests;
    if (!q) return base.slice(0, 8);
    return base
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.locationLabel.toLowerCase().includes(q) ||
          item.sponsor.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [filteredEarthQuests, searchQuery]);

  // Initialize MapLibre once with dark Seattle-inspired style & ground-anchored clustered points
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    maplibregl.setWorkerUrl("/maplibre-gl-worker.js");

    const initialIsQuarter = scale === "QUARTIER";
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: "https://tiles.openfreemap.org/styles/positron",
      center: initialIsQuarter ? LILLE_CENTER : FRANCE_CENTER,
      zoom: initialIsQuarter ? 13.4 : FRANCE_ZOOM,
      pitch: initialIsQuarter ? 24 : 6,
      bearing: initialIsQuarter ? -8 : 0,
      attributionControl: false,
    });

    map.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      "bottom-left"
    );

    map.on("load", () => {
      styleLoadedRef.current = true;
      applyOdysseyDarkMapStyle(map);

      // Deûle highlight source + glow & water layers
      map.addSource("deule-river", {
        type: "geojson",
        data: DEULE_GEOJSON,
      });

      map.addLayer({
        id: "deule-river-glow",
        type: "line",
        source: "deule-river",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#4f8dd4",
          "line-width": 12,
          "line-opacity": 0,
          "line-blur": 6,
        },
      });

      map.addLayer({
        id: "deule-river-core",
        type: "line",
        source: "deule-river",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#3b78b8",
          "line-width": 4.5,
          "line-opacity": 0,
        },
      });

      // Lille address routing path source & layers
      map.addSource("odyssey-route", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addLayer({
        id: "odyssey-route-glow",
        type: "line",
        source: "odyssey-route",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#4ea891",
          "line-width": 7,
          "line-blur": 3,
          "line-opacity": 0.08,
        },
      });

      map.addLayer({
        id: "odyssey-route-casing",
        type: "line",
        source: "odyssey-route",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#0a1520",
          "line-width": 5.2,
          "line-opacity": 0.82,
        },
      });

      map.addLayer({
        id: "odyssey-route-line",
        type: "line",
        source: "odyssey-route",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#4ea891",
          "line-width": 3.1,
          "line-opacity": 0.88,
          "line-dasharray": [1.6, 1.3],
        },
      });

      // Native WebGL clustered GeoJSON source
      map.addSource("odyssey-quests", {
        type: "geojson",
        data: questsToGeoJson(questsRef.current),
        cluster: true,
        clusterMaxZoom: 9.5,
        clusterRadius: 38,
      });

      // Soft ground-anchored cluster glow
      map.addLayer({
        id: "quest-clusters-glow",
        type: "circle",
        source: "odyssey-quests",
        filter: ["has", "point_count"],
        paint: {
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            4,
            ["step", ["get", "point_count"], 16, 6, 19, 16, 23],
            10,
            ["step", ["get", "point_count"], 20, 6, 24, 16, 28],
          ],
          "circle-color": "#6ee7b7",
          "circle-blur": 0.75,
          "circle-opacity": 0.24,
          "circle-pitch-alignment": "map",
        },
      });

      // Compact dark cluster pills ringed with mint/aqua/periwinkle
      map.addLayer({
        id: "quest-clusters",
        type: "circle",
        source: "odyssey-quests",
        filter: ["has", "point_count"],
        paint: {
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            4,
            ["step", ["get", "point_count"], 10.5, 6, 13, 16, 15.5],
            10,
            ["step", ["get", "point_count"], 13, 6, 16, 16, 18.5],
          ],
          "circle-color": "#11212c",
          "circle-stroke-width": 1.8,
          "circle-stroke-color": [
            "step",
            ["get", "point_count"],
            "#6ee7b7",
            6,
            "#78e4e0",
            16,
            "#8ba6f7",
          ],
          "circle-opacity": 0.95,
          "circle-pitch-alignment": "map",
        },
      });

      map.addLayer({
        id: "quest-cluster-count",
        type: "symbol",
        source: "odyssey-quests",
        filter: ["has", "point_count"],
        layout: {
          "text-field": "{point_count_abbreviated}",
          "text-size": 11,
        },
        paint: {
          "text-color": "#ecf7f1",
        },
      });

      // Tight soft glow anchored under each unclustered point
      map.addLayer({
        id: "quest-points-halo",
        type: "circle",
        source: "odyssey-quests",
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            4,
            8,
            8,
            12,
            13,
            16,
          ],
          "circle-blur": 0.7,
          "circle-opacity": 0.42,
          "circle-color": [
            "match",
            ["get", "sponsorType"],
            "entreprise",
            "#a78bfa",
            "mairie",
            "#2dd4bf",
            "institution",
            "#60a5fa",
            "#6ee7b7",
          ],
          "circle-pitch-alignment": "map",
        },
      });

      // Zoom-proportioned crisp point pinned directly to the map plane
      map.addLayer({
        id: "quest-points",
        type: "circle",
        source: "odyssey-quests",
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            4,
            3.8,
            7,
            5.2,
            10,
            6.5,
            13,
            8,
          ],
          "circle-color": [
            "match",
            ["get", "sponsorType"],
            "entreprise",
            "#a78bfa",
            "mairie",
            "#2dd4bf",
            "institution",
            "#60a5fa",
            "#6ee7b7",
          ],
          "circle-stroke-width": [
            "interpolate",
            ["linear"],
            ["zoom"],
            4,
            1.2,
            10,
            1.8,
          ],
          "circle-stroke-color": "#0d1722",
          "circle-pitch-alignment": "map",
        },
      });

      // Subtle place labels at city/street zoom
      map.addLayer({
        id: "quest-points-label",
        type: "symbol",
        source: "odyssey-quests",
        filter: ["!", ["has", "point_count"]],
        minzoom: 9.5,
        layout: {
          "text-field": "{shortPlace}",
          "text-size": 10.5,
          "text-offset": [0, 1.05],
          "text-anchor": "top",
          "text-optional": true,
        },
        paint: {
          "text-color": "#e2eee9",
          "text-halo-color": "#0e1722",
          "text-halo-width": 1.6,
        },
      });

      // Click cluster -> expand cleanly
      map.on("click", "quest-clusters", async (e) => {
        const features = map.queryRenderedFeatures(e.point, {
          layers: ["quest-clusters"],
        });
        const cluster = features[0];
        if (!cluster || cluster.geometry.type !== "Point") return;
        const clusterId = cluster.properties?.cluster_id;
        if (typeof clusterId !== "number") return;
        const src = map.getSource("odyssey-quests") as
          | maplibregl.GeoJSONSource
          | undefined;
        if (!src) return;
        try {
          const zoom = await src.getClusterExpansionZoom(clusterId);
          map.easeTo({
            center: cluster.geometry.coordinates as [number, number],
            zoom: Math.min(14, zoom + 0.4),
            duration: 600,
          });
        } catch {
          // Ignore transient cluster errors
        }
      });

      // Click unclustered quest dot -> select & zoom
      map.on("click", "quest-points", (e) => {
        const feature = e.features?.[0];
        const id = feature?.properties?.id;
        if (typeof id !== "string") return;
        const match = questsRef.current.find((q) => q.id === id);
        if (!match) return;
        onSelectQuestRef.current(match);
        map.flyTo({
          center: [match.coordinates.lng, match.coordinates.lat],
          zoom: Math.max(map.getZoom(), match.scale === "QUARTIER" ? 13.6 : 9.2),
          pitch: match.scale === "QUARTIER" ? 26 : 12,
          duration: 800,
          essential: true,
        });
      });

      ["quest-clusters", "quest-points"].forEach((layer) => {
        map.on("mouseenter", layer, () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", layer, () => {
          map.getCanvas().style.cursor = "";
        });
      });
    });

    mapRef.current = map;

    return () => {
      selectedMarkerRef.current?.remove();
      selectedMarkerRef.current = null;
      pontonMarkerRef.current?.remove();
      pontonMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
      styleLoadedRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update clustered GeoJSON source whenever quests or sponsorFilter changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const updateSource = () => {
      const src = map.getSource("odyssey-quests") as
        | maplibregl.GeoJSONSource
        | undefined;
      if (src) {
        src.setData(questsToGeoJson(filteredEarthQuests));
      }
    };

    if (styleLoadedRef.current) {
      updateSource();
    } else {
      map.once("load", updateSource);
    }
  }, [filteredEarthQuests]);

  // Update Deûle river color & floating ponton marker when decision/object is recorded
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const applyDeuleState = () => {
      safeSetPaint(
        map,
        "deule-river-core",
        "line-color",
        deuleTransformed ? "#34d399" : "#3b78b8"
      );
      safeSetPaint(
        map,
        "deule-river-core",
        "line-width",
        deuleTransformed ? 7 : 4.5
      );
      safeSetPaint(
        map,
        "deule-river-core",
        "line-opacity",
        deuleTransformed ? 0.92 : 0
      );

      safeSetPaint(
        map,
        "deule-river-glow",
        "line-color",
        deuleTransformed ? "#6ee7b7" : "#4f8dd4"
      );
      safeSetPaint(
        map,
        "deule-river-glow",
        "line-width",
        deuleTransformed ? 20 : 12
      );
      safeSetPaint(
        map,
        "deule-river-glow",
        "line-opacity",
        deuleTransformed ? 0.42 : 0
      );

      pontonMarkerRef.current?.remove();
      pontonMarkerRef.current = null;

      if (deuleTransformed || deulePontonCount > 0) {
        const el = document.createElement("div");
        el.className = "pointer-events-none select-none";
        el.innerHTML = `
          <div style="
            display:flex;align-items:center;gap:6px;
            background:#0d1822;
            border:1px solid rgba(110,231,183,0.55);
            color:#ecf7f1;
            padding:4px 10px;
            border-radius:999px;
            font-size:11px;
            font-weight:600;
            box-shadow:0 6px 18px rgba(0,0,0,0.45);
            white-space:nowrap;
          ">
            <span style="width:7px;height:7px;border-radius:999px;background:#6ee7b7;display:inline-block;"></span>
            <span>Ponton · Deûle baignable ✓</span>
          </div>
        `;
        pontonMarkerRef.current = new maplibregl.Marker({
          element: el,
          anchor: "bottom",
        })
          .setLngLat([3.0442, 50.6416])
          .addTo(map);
      }
    };

    if (styleLoadedRef.current) {
      applyDeuleState();
    } else {
      map.once("load", applyDeuleState);
    }
  }, [deuleTransformed, deulePontonCount]);

  // Smooth flyTo on scale change (skip if AI focusTarget is already guiding the camera)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || focusTargetRef.current) return;

    if (scale === "QUARTIER") {
      setActivePreset("lille");
      setIsTilted(true);
      map.flyTo({
        center: LILLE_CENTER,
        zoom: 13.4,
        pitch: 24,
        bearing: -8,
        duration: 1000,
        essential: true,
      });
    } else if (scale === "PAYS") {
      setActivePreset("france");
      setIsTilted(false);
      map.flyTo({
        center: FRANCE_CENTER,
        zoom: FRANCE_ZOOM,
        pitch: 6,
        bearing: 0,
        duration: 1000,
        essential: true,
      });
    }
  }, [scale]);

  // Smooth animated flyTo when AI proposes or locates a quest
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusTarget || focusTarget.planet !== "earth") return;

    const runFly = () => {
      if (focusTarget.scale === "QUARTIER") {
        setActivePreset("lille");
        setIsTilted(true);
      } else {
        setActivePreset("france");
      }
      map.flyTo({
        center: [focusTarget.coordinates.lng, focusTarget.coordinates.lat],
        zoom: focusTarget.scale === "QUARTIER" ? 13.2 : 9.4,
        pitch: 22,
        bearing: 0,
        padding: {
          right: rightPanelOpen ? 410 : 0,
          top: 88,
          bottom: 96,
          left: 24,
        },
        duration: 1350,
        essential: true,
      });
    };

    if (styleLoadedRef.current) {
      runFly();
    } else {
      map.once("load", runFly);
    }
  }, [focusTarget, rightPanelOpen]);

  // Ground-anchored Seattle-style teardrop pin for selected quest OR active AI focusTarget
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    selectedMarkerRef.current?.remove();
    selectedMarkerRef.current = null;

    const selectedQuest = selectedQuestId
      ? filteredEarthQuests.find((q) => q.id === selectedQuestId)
      : undefined;

    const activeFocus =
      !selectedQuest && focusTarget && focusTarget.planet === "earth"
        ? focusTarget
        : null;

    if (!selectedQuest && !activeFocus) return;

    const targetQuest =
      selectedQuest ??
      (activeFocus?.questId
        ? filteredEarthQuests.find((q) => q.id === activeFocus.questId)
        : undefined);

    const accent = selectedQuest
      ? SPONSOR_COLORS[selectedQuest.sponsorType ?? "association"]
      : "#b0edc4";
    const placeRaw = selectedQuest
      ? selectedQuest.locationLabel
      : activeFocus!.locationLabel;
    const placeShort = placeRaw.split("·").pop()?.trim() || placeRaw;
    const titleLabel = selectedQuest ? selectedQuest.title : activeFocus!.title;
    const lngLat: [number, number] = selectedQuest
      ? [selectedQuest.coordinates.lng, selectedQuest.coordinates.lat]
      : [activeFocus!.coordinates.lng, activeFocus!.coordinates.lat];
    const glyph = targetQuest
      ? getQuestPinGlyph(targetQuest)
      : `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#0c1727" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z"/><circle cx="12" cy="10" r="2.5"/></svg>`;

    const wrapper = document.createElement("button");
    wrapper.type = "button";
    wrapper.setAttribute("aria-label", titleLabel);
    wrapper.style.cursor = targetQuest ? "pointer" : "default";
    wrapper.style.background = "transparent";
    wrapper.style.border = "none";
    wrapper.style.padding = "0";
    wrapper.style.display = "flex";
    wrapper.style.flexDirection = "column";
    wrapper.style.alignItems = "center";
    wrapper.style.zIndex = "20";

    wrapper.innerHTML = `
      <div style="position:relative;display:flex;align-items:center;justify-content:center;">
        ${
          activeFocus
            ? `<span class="ody-focus-pulse" style="
                position:absolute;width:44px;height:44px;border-radius:999px;
                border:2px solid #b0edc4;background:rgba(176,237,196,0.18);
                pointer-events:none;
              "></span>`
            : ""
        }
        <div style="
          position:relative;
          width:28px;
          height:28px;
          border-radius:999px 999px 999px 0;
          transform:rotate(-45deg);
          background:${accent};
          border:2px solid #0c1727;
          box-shadow:0 0 18px ${accent}99;
          display:flex;
          align-items:center;
          justify-content:center;
        ">
          <span style="transform:rotate(45deg);display:flex;align-items:center;justify-content:center;">
            ${glyph}
          </span>
        </div>
      </div>
      <div style="
        margin-top:4px;
        padding:2px 8px;
        border-radius:6px;
        background:${accent};
        color:#0c1727;
        font-size:10.5px;
        font-weight:700;
        letter-spacing:-0.01em;
        white-space:nowrap;
        max-width:170px;
        overflow:hidden;
        text-overflow:ellipsis;
        box-shadow:0 4px 12px rgba(0,0,0,0.45);
      ">
        ${placeShort}
      </div>
    `;

    const pulseEl = wrapper.querySelector(".ody-focus-pulse");
    if (pulseEl) {
      pulseEl.animate(
        [
          { transform: "scale(0.75)", opacity: 0.85 },
          { transform: "scale(1.85)", opacity: 0 },
        ],
        { duration: 1700, iterations: Infinity, easing: "ease-out" }
      );
    }

    if (targetQuest) {
      wrapper.addEventListener("click", (e) => {
        e.stopPropagation();
        onSelectQuestRef.current(targetQuest);
      });
    }

    selectedMarkerRef.current = new maplibregl.Marker({
      element: wrapper,
      anchor: "bottom",
    })
      .setLngLat(lngLat)
      .addTo(map);
  }, [filteredEarthQuests, selectedQuestId, focusTarget]);

  // Autocomplete Lille addresses via BAN API + local Lille landmarks
  useEffect(() => {
    if (!searchOpen) return;
    let cancelled = false;
    const trimmed = searchQuery.trim();
    const delay = trimmed.length === 0 ? 0 : 240;

    setAddressSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/lille-route?mode=search&q=${encodeURIComponent(trimmed)}`
        );
        if (!res.ok) throw new Error("Search failed");
        const data = (await res.json()) as {
          suggestions?: LilleAddressSuggestion[];
        };
        if (!cancelled) {
          setAddressResults(data.suggestions ?? []);
        }
      } catch {
        if (!cancelled) setAddressResults([]);
      } finally {
        if (!cancelled) setAddressSearching(false);
      }
    }, delay);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, searchOpen]);

  // Draw active Lille route polyline + origin/arrival pins + fitBounds
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const applyRouteToMap = () => {
      for (const marker of routeMarkersRef.current) {
        marker.remove();
      }
      routeMarkersRef.current = [];

      const route = activeRouteRef.current;
      const src = map.getSource("odyssey-route") as
        | maplibregl.GeoJSONSource
        | undefined;
      if (!src) return;

      if (!route || route.coordinates.length < 2) {
        src.setData({ type: "FeatureCollection", features: [] });
        return;
      }

      const accent = route.travelMode === "bike" ? "#4b98b8" : "#4ea891";
      src.setData({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: { id: route.id },
            geometry: {
              type: "LineString",
              coordinates: route.coordinates,
            },
          },
        ],
      });

      map.setPaintProperty("odyssey-route-line", "line-color", accent);
      map.setPaintProperty("odyssey-route-glow", "line-color", accent);
      map.setPaintProperty(
        "odyssey-route-line",
        "line-dasharray",
        route.travelMode === "bike" ? [1, 0] : [1.6, 1.3]
      );

      const startEl = document.createElement("div");
      startEl.style.cssText = "display:flex;flex-direction:column;align-items:center;pointer-events:none;";
      startEl.innerHTML = `
        <div style="width:12px;height:12px;border-radius:999px;background:#dceae6;border:2.5px solid #0a1520;box-shadow:0 3px 10px rgba(0,0,0,0.45);"></div>
        <div style="margin-top:4px;padding:1px 7px;border-radius:999px;background:rgba(13,24,34,0.9);border:1px solid rgba(236,247,241,0.16);color:#dceae6;font-size:10px;font-weight:600;white-space:nowrap;">${route.originLabel}</div>
      `;

      const destShort =
        route.destinationLabel.length > 24
          ? `${route.destinationLabel.slice(0, 22)}…`
          : route.destinationLabel;
      const endEl = document.createElement("div");
      endEl.style.cssText = "display:flex;flex-direction:column;align-items:center;pointer-events:none;";
      endEl.innerHTML = `
        <div style="width:22px;height:22px;border-radius:999px 999px 999px 0;transform:rotate(-45deg);background:${accent};border:2px solid #0a1520;box-shadow:0 3px 10px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;">
          <div style="width:6.5px;height:6.5px;border-radius:999px;background:#0a1520;transform:rotate(45deg);"></div>
        </div>
        <div style="margin-top:4px;padding:2px 8px;border-radius:6px;background:rgba(13,24,34,0.92);border:1px solid ${accent}66;color:#ecf7f1;font-size:10.5px;font-weight:600;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,0.45);">${destShort}</div>
      `;

      const originMarker = new maplibregl.Marker({
        element: startEl,
        anchor: "top",
      })
        .setLngLat([route.originCoordinates.lng, route.originCoordinates.lat])
        .addTo(map);

      const destMarker = new maplibregl.Marker({
        element: endEl,
        anchor: "bottom",
      })
        .setLngLat([
          route.destinationCoordinates.lng,
          route.destinationCoordinates.lat,
        ])
        .addTo(map);

      routeMarkersRef.current = [originMarker, destMarker];

      const bounds = new maplibregl.LngLatBounds(
        route.coordinates[0],
        route.coordinates[0]
      );
      for (const coord of route.coordinates) {
        bounds.extend(coord);
      }

      setActivePreset("lille");
      setIsTilted(true);
      map.fitBounds(bounds, {
        padding: {
          top: 138,
          bottom: 146,
          left: 64,
          right: rightPanelOpen || Boolean(selectedQuestId) ? 430 : 72,
        },
        pitch: 28,
        duration: 1050,
        maxZoom: 15.8,
      });
    };

    if (styleLoadedRef.current) {
      applyRouteToMap();
    } else {
      map.once("load", applyRouteToMap);
    }

    return () => {
      for (const marker of routeMarkersRef.current) {
        marker.remove();
      }
      routeMarkersRef.current = [];
    };
  }, [activeRoute, rightPanelOpen, selectedQuestId]);

  const computeRouteTo = async (
    destination: { lat: number; lng: number; label: string },
    modeOverride?: "foot" | "bike",
    originOverride?: { lat: number; lng: number; label: string }
  ) => {
    const originPreset =
      LILLE_ORIGIN_PRESETS.find((p) => p.id === originPresetId) ??
      LILLE_ORIGIN_PRESETS[0];
    const origin = originOverride ?? originPreset;
    const mode = modeOverride ?? travelMode;

    setRouteLoading(true);
    try {
      const params = new URLSearchParams({
        mode: "route",
        fromLat: String(origin.lat),
        fromLng: String(origin.lng),
        toLat: String(destination.lat),
        toLng: String(destination.lng),
        travel: mode,
        originLabel: origin.label,
        destinationLabel: destination.label,
      });
      const res = await fetch(`/api/lille-route?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as { route?: LilleRoute };
      if (data.route) {
        setTravelMode(data.route.travelMode);
        onRouteChange?.(data.route);
      }
    } finally {
      setRouteLoading(false);
    }
  };

  const handleSelectAddressSuggestion = (suggestion: LilleAddressSuggestion) => {
    setSearchOpen(false);
    setSearchQuery(suggestion.street || suggestion.label);
    void computeRouteTo({
      lat: suggestion.lat,
      lng: suggestion.lng,
      label: suggestion.street || suggestion.label,
    });
  };

  const flyToPreset = (preset: "europe" | "france" | "lille") => {
    const map = mapRef.current;
    if (!map) return;
    setActivePreset(preset);

    if (preset === "europe") {
      setIsTilted(false);
      map.flyTo({
        center: EUROPE_CENTER,
        zoom: EUROPE_ZOOM,
        pitch: 6,
        bearing: 0,
        duration: 950,
        essential: true,
      });
    } else if (preset === "france") {
      setIsTilted(false);
      map.flyTo({
        center: FRANCE_CENTER,
        zoom: FRANCE_ZOOM,
        pitch: 6,
        bearing: 0,
        duration: 950,
        essential: true,
      });
    } else if (preset === "lille") {
      setIsTilted(true);
      map.flyTo({
        center: LILLE_CENTER,
        zoom: 12.8,
        pitch: 24,
        bearing: -8,
        duration: 1050,
        essential: true,
      });
    }
  };

  const handleToggleTilt = () => {
    const map = mapRef.current;
    if (!map) return;
    const next = !isTilted;
    setIsTilted(next);
    map.easeTo({
      pitch: next ? 38 : 0,
      duration: 500,
    });
  };

  const handleSelectSearchQuest = (quest: Quest) => {
    setSearchOpen(false);
    setSearchQuery("");
    onSelectQuest(quest);
    mapRef.current?.flyTo({
      center: [quest.coordinates.lng, quest.coordinates.lat],
      zoom: quest.scale === "QUARTIER" ? 13.8 : quest.scale === "PAYS" ? 9.5 : 5.5,
      pitch: quest.scale === "QUARTIER" ? 26 : 12,
      duration: 950,
      essential: true,
    });
  };

  return (
    <div className="relative h-full w-full bg-[#0c1727]">
      <div ref={containerRef} className="h-full w-full" />

      {/* Top-Center Dark-Glass Search, Territory Presets & Sponsor Filters */}
      <div
        className={`pointer-events-none absolute top-4 right-0 left-0 z-20 flex flex-col items-center gap-2 px-4 transition-all duration-300 ${
          selectedQuestId || rightPanelOpen ? "md:pr-[28rem]" : ""
        }`}
      >
        <div className="pointer-events-auto relative w-full max-w-sm">
          <div className="flex items-center gap-2 rounded-full border border-[#ecf7f1]/12 bg-[#0d1822]/84 px-3.5 py-2 shadow-[0_10px_28px_rgba(0,0,0,0.45)] backdrop-blur-xl">
            <Search className="h-3.5 w-3.5 shrink-0 text-[#8ca8a3]" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Rechercher une quête ou une adresse à Lille…"
              className="w-full bg-transparent text-xs font-medium text-[#ecf7f1] placeholder:text-[#7f9a95] focus:outline-none"
            />
            {routeLoading && (
              <span className="shrink-0 font-mono text-[10px] text-[#b0edc4]">
                Calcul…
              </span>
            )}
            {(searchQuery || searchOpen) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSearchOpen(false);
                }}
                aria-label="Fermer la recherche"
                className="rounded-full p-0.5 text-[#7f9a95] transition hover:bg-[#ecf7f1]/10 hover:text-[#ecf7f1]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {searchOpen && (
            <div className="mt-2 max-h-72 overflow-y-auto rounded-2xl border border-[#ecf7f1]/12 bg-[#0d1822]/96 p-1.5 shadow-[0_18px_45px_rgba(0,0,0,0.65)] backdrop-blur-xl">
              <div className="px-3 pt-1.5 pb-1 font-mono text-[10px] tracking-wider text-[#b0edc4] uppercase">
                Adresses à Lille · Itinéraire
              </div>
              {addressSearching && addressResults.length === 0 ? (
                <div className="px-3 py-2 text-xs text-[#7f9a95]">
                  Recherche d’adresse à Lille…
                </div>
              ) : addressResults.length === 0 ? (
                <div className="px-3 py-2 text-xs text-[#7f9a95]">
                  Aucune adresse trouvée dans Lille.
                </div>
              ) : (
                addressResults.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectAddressSuggestion(item)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-[#ecf7f1]/[0.06]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#b0edc4]" />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-[#ecf7f1]">
                          {item.street}
                        </div>
                        <div className="truncate font-mono text-[10px] text-[#7f9a95]">
                          {item.context}
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#b0edc4]/30 bg-[#b0edc4]/14 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#b0edc4]">
                      <Route className="h-2.5 w-2.5" />
                      Tracer
                    </span>
                  </button>
                ))
              )}

              <div className="mt-1.5 border-t border-[#ecf7f1]/10 px-3 pt-2 pb-1 font-mono text-[10px] tracking-wider text-[#8ca8a3] uppercase">
                Quêtes ({searchResults.length})
              </div>
              {searchResults.length === 0 ? (
                <div className="px-3 py-2 text-xs text-[#7f9a95]">
                  Aucune quête trouvée.
                </div>
              ) : (
                searchResults.map((q) => {
                  const sType = q.sponsorType ?? "association";
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => handleSelectSearchQuest(q)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-[#ecf7f1]/[0.06]"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-[#ecf7f1]">
                          {q.title}
                        </div>
                        <div className="truncate font-mono text-[10px] text-[#7f9a95]">
                          {q.locationLabel}
                        </div>
                      </div>
                      <span
                        className="shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold text-[#0c1727]"
                        style={{ backgroundColor: SPONSOR_COLORS[sType] }}
                      >
                        {SPONSOR_LABELS[sType]}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Single compact combined row: territory presets + sponsor filters */}
        <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-0.5 rounded-full border border-[#ecf7f1]/12 bg-[#0d1822]/84 p-1 shadow-[0_8px_24px_rgba(0,0,0,0.4)] backdrop-blur-xl">
          {[
            { id: "europe" as const, label: "Europe" },
            { id: "france" as const, label: "France" },
            { id: "lille" as const, label: "Lille" },
          ].map((item) => {
            const active = activePreset === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => flyToPreset(item.id)}
                className={`rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition ${
                  active
                    ? "bg-[#ecf7f1]/14 text-[#b0edc4]"
                    : "text-[#8ca8a3] hover:text-[#ecf7f1]"
                }`}
              >
                {item.label}
              </button>
            );
          })}

          <span
            className="mx-1 h-3.5 w-px bg-[#ecf7f1]/12"
            aria-hidden="true"
          />

          {(
            [
              { id: "all", label: `Toutes (${sponsorCounts.all})`, dot: "#ecf7f1" },
              {
                id: "entreprise",
                label: "Entreprises",
                dot: SPONSOR_COLORS.entreprise,
              },
              {
                id: "mairie",
                label: "Mairies",
                dot: SPONSOR_COLORS.mairie,
              },
              {
                id: "association",
                label: "Assos",
                dot: SPONSOR_COLORS.association,
              },
              {
                id: "institution",
                label: "Institutions",
                dot: SPONSOR_COLORS.institution,
              },
            ] as const
          ).map((f) => {
            const active = sponsorFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setSponsorFilter(f.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-medium transition ${
                  active
                    ? "bg-[#b0edc4]/18 text-[#ecf7f1]"
                    : "text-[#8ca8a3] hover:text-[#ecf7f1]"
                }`}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: active && f.id === "all" ? "#b0edc4" : f.dot,
                  }}
                />
                <span>{f.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right-Edge Dark-Glass Floating Control Pill */}
      <div
        className={`pointer-events-auto absolute bottom-24 z-20 hidden flex-col overflow-hidden rounded-2xl border border-[#ecf7f1]/12 bg-[#0d1822]/84 shadow-[0_12px_32px_rgba(0,0,0,0.45)] backdrop-blur-xl transition-all duration-300 sm:flex ${
          selectedQuestId || rightPanelOpen ? "right-[27rem]" : "right-5"
        }`}
      >
        <button
          type="button"
          onClick={() => flyToPreset("france")}
          title="Recentrer sur la vue Pays"
          className="flex h-9 w-9 items-center justify-center border-b border-[#ecf7f1]/10 text-[#d6e7e1] transition hover:bg-[#ecf7f1]/10 hover:text-[#ecf7f1]"
        >
          <Navigation className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => flyToPreset("lille")}
          title="Zoomer sur Lille & la Deûle"
          className="flex h-9 w-9 items-center justify-center border-b border-[#ecf7f1]/10 text-[#d6e7e1] transition hover:bg-[#ecf7f1]/10 hover:text-[#ecf7f1]"
        >
          {activePreset === "lille" ? (
            <Waves className="h-3.5 w-3.5 text-[#6ee7b7]" />
          ) : (
            <Compass className="h-3.5 w-3.5" />
          )}
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomIn({ duration: 300 })}
          title="Zoomer"
          className="flex h-9 w-9 items-center justify-center border-b border-[#ecf7f1]/10 text-[#d6e7e1] transition hover:bg-[#ecf7f1]/10 hover:text-[#ecf7f1]"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut({ duration: 300 })}
          title="Dézoomer"
          className="flex h-9 w-9 items-center justify-center border-b border-[#ecf7f1]/10 text-[#d6e7e1] transition hover:bg-[#ecf7f1]/10 hover:text-[#ecf7f1]"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={handleToggleTilt}
          title={isTilted ? "Passer en vue à plat 2D" : "Incliner en 2.5D"}
          className={`flex h-9 w-9 items-center justify-center transition ${
            isTilted
              ? "bg-[#b0edc4]/18 text-[#b0edc4]"
              : "text-[#d6e7e1] hover:bg-[#ecf7f1]/10 hover:text-[#ecf7f1]"
          }`}
        >
          <Box className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Minimalist dark-glass Lille Route summary pill (above bottom scale dock) */}
      {activeRoute && (
        <div
          className={`pointer-events-none absolute inset-x-0 bottom-[82px] z-20 flex justify-center px-4 transition-all duration-300 ${
            selectedQuestId || rightPanelOpen ? "md:pr-[28rem]" : ""
          }`}
        >
          <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2 rounded-full border border-[#ecf7f1]/14 bg-[#0d1822]/92 px-3.5 py-1.5 shadow-[0_14px_38px_rgba(0,0,0,0.65)] backdrop-blur-xl">
          <button
            type="button"
            onClick={() => {
              const nextId =
                originPresetId === "grand-place" ? "euratech" : "grand-place";
              setOriginPresetId(nextId);
              const nextPreset =
                LILLE_ORIGIN_PRESETS.find((p) => p.id === nextId) ??
                LILLE_ORIGIN_PRESETS[0];
              void computeRouteTo(
                {
                  lat: activeRoute.destinationCoordinates.lat,
                  lng: activeRoute.destinationCoordinates.lng,
                  label: activeRoute.destinationLabel,
                },
                activeRoute.travelMode,
                nextPreset
              );
            }}
            title="Changer le point de départ à Lille"
            className="inline-flex items-center gap-1 rounded-full border border-[#ecf7f1]/14 bg-[#ecf7f1]/[0.06] px-2.5 py-1 text-[11px] font-semibold text-[#ecf7f1] transition hover:bg-[#ecf7f1]/12"
          >
            <span>{activeRoute.originLabel}</span>
            <span className="text-[#8ca8a3]">⇄</span>
          </button>

          <div className="flex min-w-0 items-center gap-1.5 text-xs">
            <span className="truncate max-w-[170px] font-semibold text-[#ecf7f1]">
              {activeRoute.destinationLabel}
            </span>
            <span className="font-mono text-[11px] text-[#b0edc4]">
              {formatRouteDistance(activeRoute.distanceMeters)} ·{" "}
              {activeRoute.durationMinutes} min
            </span>
          </div>

          <div className="flex items-center rounded-full border border-[#ecf7f1]/12 bg-[#ecf7f1]/[0.04] p-0.5">
            <button
              type="button"
              onClick={() => {
                setTravelMode("foot");
                void computeRouteTo(
                  {
                    lat: activeRoute.destinationCoordinates.lat,
                    lng: activeRoute.destinationCoordinates.lng,
                    label: activeRoute.destinationLabel,
                  },
                  "foot",
                  {
                    lat: activeRoute.originCoordinates.lat,
                    lng: activeRoute.originCoordinates.lng,
                    label: activeRoute.originLabel,
                  }
                );
              }}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold transition ${
                activeRoute.travelMode === "foot"
                  ? "bg-[#b0edc4] text-[#0c1727]"
                  : "text-[#8ca8a3] hover:text-[#ecf7f1]"
              }`}
            >
              <Footprints className="h-3 w-3" />
              À pied
            </button>
            <button
              type="button"
              onClick={() => {
                setTravelMode("bike");
                void computeRouteTo(
                  {
                    lat: activeRoute.destinationCoordinates.lat,
                    lng: activeRoute.destinationCoordinates.lng,
                    label: activeRoute.destinationLabel,
                  },
                  "bike",
                  {
                    lat: activeRoute.originCoordinates.lat,
                    lng: activeRoute.originCoordinates.lng,
                    label: activeRoute.originLabel,
                  }
                );
              }}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold transition ${
                activeRoute.travelMode === "bike"
                  ? "bg-[#78e4e0] text-[#0c1727]"
                  : "text-[#8ca8a3] hover:text-[#ecf7f1]"
              }`}
            >
              <Bike className="h-3 w-3" />
              À vélo
            </button>
          </div>

          {onFollowRouteIn3D && (
            <button
              type="button"
              onClick={onFollowRouteIn3D}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#b0edc4] px-3 py-1 text-[11px] font-bold text-[#0c1727] transition hover:bg-[#9de5b5]"
            >
              <Route className="h-3 w-3" />
              Suivre en 3D
            </button>
          )}

          <button
            type="button"
            onClick={() => onRouteChange?.(null)}
            aria-label="Effacer l'itinéraire"
            className="rounded-full p-1 text-[#8ca8a3] transition hover:bg-[#ecf7f1]/10 hover:text-[#ecf7f1]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
          </div>
        </div>
      )}
    </div>
  );
}
