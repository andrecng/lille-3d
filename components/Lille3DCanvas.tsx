"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three/webgpu";
import { MapPin, Route, Search, X } from "lucide-react";
import { OdysseySplashScreen } from "@/components/OdysseySplashScreen";
import {
  LilleAddressSuggestion,
  LilleRoute,
  MapFocusTarget,
  Quest,
} from "@/lib/types";
import {
  chunkKey,
  latLonToXZ,
  worldToChunk,
  xzToLatLon,
} from "@/lib/lille3d/coords";
import { createCityMaterials } from "@/lib/lille3d/textures";
import { fetchChunkOsm } from "@/lib/lille3d/osm";
import {
  buildChunkMesh,
  disposeChunkGroup,
  roofsReady,
} from "@/lib/lille3d/chunkBuilder";
import { createCarMesh, createCharacterMesh } from "@/lib/lille3d/entities";
import {
  resolveBuildingCollisions,
  resolveCameraWallCollision,
} from "@/lib/lille3d/collision";
import { drawMapCanvas, findNearestStreetName } from "@/lib/lille3d/minimap";
import { createFlight } from "@/lib/lille3d/flight";
import { TrafficManager } from "@/lib/lille3d/traffic";
import { createRenderer } from "@/lib/lille3d/lib/renderer";
import { createAtmosphere } from "@/lib/lille3d/lib/atmosphere";
import { createLighting } from "@/lib/lille3d/lib/lighting";
import { createTimeOfDay } from "@/lib/lille3d/lib/timeofday";
import { createNoiseTextures } from "@/lib/lille3d/lib/noise-textures";
import { LILLE_KEYS, TIME_STOPS, createLillePost } from "@/lib/lille3d/look";
import { pickQuality, createDynamicResolution } from "@/lib/lille3d/quality";

interface Lille3DCanvasProps {
  quests: Quest[];
  selectedQuestId: string | null;
  focusTarget?: MapFocusTarget | null;
  deuleTransformed: boolean;
  hideRightHud?: boolean;
  activeRoute?: LilleRoute | null;
  onRouteChange?: (route: LilleRoute | null) => void;
  onSelectQuest: (quest: Quest) => void;
}

const CAMERA_MODES = [
  { id: "third", label: "3e pers." },
  { id: "shoulder", label: "Épaule" },
  { id: "first", label: "1re pers." },
  { id: "drone", label: "Drone" },
];
const NEARBY_QUEST_RADIUS = 150;

export function Lille3DCanvas({
  quests,
  selectedQuestId,
  focusTarget = null,
  deuleTransformed,
  hideRightHud = false,
  activeRoute = null,
  onRouteChange,
  onSelectQuest,
}: Lille3DCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const fullmapRef = useRef<HTMLCanvasElement | null>(null);

  const [fps, setFps] = useState(60);
  const [streetName, setStreetName] = useState("Place du Général de Gaulle");
  const [, setCoordsText] = useState("50.6369, 3.0635");
  const [, setStreamText] = useState("Initialisation Lille 3D…");
  const [, setCamLabel] = useState("3e pers.");
  const [, setTimeLabel] = useState("Après-midi");
  const [loadProgress, setLoadProgress] = useState(35);
  const [loadStatus, setLoadStatus] = useState("Initialisation du moteur 3D…");
  const [sceneReady, setSceneReady] = useState(false);
  const [nearbyQuest, setNearbyQuest] = useState<{ quest: Quest; distance: number } | null>(null);
  const [inCar, setInCar] = useState(false);
  const [speedKmh, setSpeedKmh] = useState(0);
  const [nearCar, setNearCar] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [sprintToggle, setSprintToggle] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [turboMode, setTurboMode] = useState(false);
  const [modalAddressQuery, setModalAddressQuery] = useState("");
  const [modalAddresses, setModalAddresses] = useState<LilleAddressSuggestion[]>([]);
  const [modalRouteLoading, setModalRouteLoading] = useState(false);

  const mapOpenRef = useRef(false);
  mapOpenRef.current = mapOpen;
  const sprintToggleRef = useRef(false);
  sprintToggleRef.current = sprintToggle;
  const turboModeRef = useRef(false);
  turboModeRef.current = turboMode;

  const lilleQuestPointsRef = useRef<Array<{ x: number; z: number; quest: Quest }>>([]);
  lilleQuestPointsRef.current = quests
    .filter((q) => q.scale === "QUARTIER" && q.planet === "earth")
    .map((quest) => ({ ...latLonToXZ(quest.coordinates.lat, quest.coordinates.lng), quest }));
  const nearbyQuestRef = useRef<string | null>(null);

  const routePointsRef = useRef<Array<{ x: number; z: number }>>([]);
  routePointsRef.current = activeRoute
    ? activeRoute.coordinates.map(([lng, lat]) => latLonToXZ(lat, lng))
    : [];

  const onSelectQuestRef = useRef(onSelectQuest);
  onSelectQuestRef.current = onSelectQuest;
  const focusTargetRef = useRef(focusTarget);
  focusTargetRef.current = focusTarget;
  const activeRouteRef = useRef<LilleRoute | null>(activeRoute);
  activeRouteRef.current = activeRoute;

  const beaconsGroupRef = useRef<THREE.Group | null>(null);
  const routeGroupRef = useRef<THREE.Group | null>(null);
  const lastTeleportedRouteIdRef = useRef<string | null>(null);
  const beaconClickablesRef = useRef<THREE.Object3D[]>([]);
  const beaconCrystalsRef = useRef<THREE.Mesh[]>([]);

  const actionsRef = useRef<{
    cycleCamera: () => void;
    cycleTime: () => void;
    summonCar: () => void;
    focusQuest: (target: MapFocusTarget) => void;
    teleportLatLon: (lat: number, lon: number) => void;
    teleportXZ: (x: number, z: number) => void;
    getPlayerXZ: () => { x: number; z: number };
  } | null>(null);

  // Rebuild 3D Odyssée Quest Beacons independently without tearing down the WebGPU renderer
  const syncBeacons = (
    beaconRoot: THREE.Group,
    questList: Quest[],
    transformed: boolean,
    highlightId?: string | null
  ) => {
    while (beaconRoot.children.length > 0) {
      const child = beaconRoot.children[0];
      beaconRoot.remove(child);
      child.traverse((obj: THREE.Object3D) => {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose?.();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose?.());
        } else {
          m.material?.dispose?.();
        }
      });
    }

    const clickables: THREE.Object3D[] = [];
    const crystals: THREE.Mesh[] = [];
    const quartierQuests = questList.filter((q) => q.scale === "QUARTIER");

    for (const q of quartierQuests) {
      const pos = latLonToXZ(q.coordinates.lat, q.coordinates.lng);
      const isDeule = q.id === "deule-baignable";
      const isHighlighted = Boolean(highlightId && q.id === highlightId);
      const colorHex =
        isHighlighted || (isDeule && transformed)
          ? 0xb0edc4
          : q.sponsorType === "entreprise"
          ? 0x8ba6f7
          : q.sponsorType === "mairie"
          ? 0x78e4e0
          : 0x34d399;

      const beaconGroup = new THREE.Group();
      beaconGroup.position.set(pos.x, 0, pos.z);

      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 1.05, 46, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: isHighlighted ? 0.42 : isDeule ? 0.28 : 0.18,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      beam.position.y = 23;
      beaconGroup.add(beam);

      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(
          isHighlighted ? 2.8 : isDeule ? 2.4 : 1.85,
          0
        ),
        new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: colorHex,
          emissiveIntensity: isHighlighted ? 2.8 : isDeule ? 2.2 : 1.5,
          roughness: 0.18,
          metalness: 0.55,
        })
      );
      crystal.position.y = 14;
      crystal.userData = { quest: q };
      beaconGroup.add(crystal);
      clickables.push(crystal);
      crystals.push(crystal);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(2.2, 3.1, 28),
        new THREE.MeshBasicMaterial({
          color: colorHex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.72,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.25;
      beaconGroup.add(ring);

      beaconRoot.add(beaconGroup);
    }

    beaconClickablesRef.current = clickables;
    beaconCrystalsRef.current = crystals;
  };

  useEffect(() => {
    if (beaconsGroupRef.current) {
      syncBeacons(
        beaconsGroupRef.current,
        quests,
        deuleTransformed,
        selectedQuestId ?? focusTarget?.questId ?? null
      );
    }
  }, [quests, deuleTransformed, selectedQuestId, focusTarget?.questId]);

  // Helper: build flat mitered street ribbon directly on OSRM vertices (no spline cutting corners)
  const buildFlatRibbonGeometry = (
    pts: Array<{ x: number; z: number }>,
    halfWidth: number,
    y: number
  ): THREE.BufferGeometry => {
    const count = pts.length;
    const positions = new Float32Array(count * 2 * 3);
    const normals = new Float32Array(count * 2 * 3);
    const indices: number[] = [];

    const segNormals: Array<{ nx: number; nz: number }> = [];
    for (let i = 0; i < count - 1; i++) {
      const dx = pts[i + 1].x - pts[i].x;
      const dz = pts[i + 1].z - pts[i].z;
      const len = Math.hypot(dx, dz) || 1;
      segNormals.push({ nx: -dz / len, nz: dx / len });
    }

    for (let i = 0; i < count; i++) {
      let mx: number;
      let mz: number;
      if (i === 0) {
        mx = segNormals[0].nx;
        mz = segNormals[0].nz;
      } else if (i === count - 1) {
        mx = segNormals[segNormals.length - 1].nx;
        mz = segNormals[segNormals.length - 1].nz;
      } else {
        const n1 = segNormals[i - 1];
        const n2 = segNormals[i];
        const ax = n1.nx + n2.nx;
        const az = n1.nz + n2.nz;
        const aLen = Math.hypot(ax, az);
        if (aLen < 1e-4) {
          mx = n1.nx;
          mz = n1.nz;
        } else {
          const ux = ax / aLen;
          const uz = az / aLen;
          const dot = Math.max(0.45, ux * n1.nx + uz * n1.nz);
          const scale = Math.min(1.55, 1 / dot);
          mx = ux * scale;
          mz = uz * scale;
        }
      }

      const lx = pts[i].x - mx * halfWidth;
      const lz = pts[i].z - mz * halfWidth;
      const rx = pts[i].x + mx * halfWidth;
      const rz = pts[i].z + mz * halfWidth;

      const base = i * 6;
      positions[base] = lx;
      positions[base + 1] = y;
      positions[base + 2] = lz;
      positions[base + 3] = rx;
      positions[base + 4] = y;
      positions[base + 5] = rz;

      normals[base] = 0;
      normals[base + 1] = 1;
      normals[base + 2] = 0;
      normals[base + 3] = 0;
      normals[base + 4] = 1;
      normals[base + 5] = 0;

      if (i < count - 1) {
        const v0 = i * 2;
        const v1 = v0 + 1;
        const v2 = v0 + 2;
        const v3 = v0 + 3;
        indices.push(v0, v2, v1, v1, v2, v3);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    geo.setIndex(indices);
    return geo;
  };

  // Rebuild sober ground-painted GTA / Google Maps style street route inside Lille 3D
  const syncRoute3D = (
    routeRoot: THREE.Group,
    route: LilleRoute | null
  ) => {
    while (routeRoot.children.length > 0) {
      const child = routeRoot.children[0];
      routeRoot.remove(child);
      child.traverse((obj: THREE.Object3D) => {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose?.();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose?.());
        } else {
          m.material?.dispose?.();
        }
      });
    }

    if (!route || route.coordinates.length < 2) return;

    const pts: Array<{ x: number; z: number }> = [];
    for (const [lng, lat] of route.coordinates) {
      const xz = latLonToXZ(lat, lng);
      const prev = pts[pts.length - 1];
      if (!prev || Math.hypot(xz.x - prev.x, xz.z - prev.z) > 0.45) {
        pts.push({ x: xz.x, z: xz.z });
      }
    }
    if (pts.length < 2) return;

    const accentHex = route.travelMode === "bike" ? 0x3b829c : 0x3d8f7d;

    // 1. Subtle dark casing on pavement for crisp street contrast
    const casingGeo = buildFlatRibbonGeometry(pts, 0.72, 0.06);
    const casingMat = new THREE.MeshBasicMaterial({
      color: 0x0b1a1d,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    routeRoot.add(new THREE.Mesh(casingGeo, casingMat));

    // 2. Matte translucent street guide strip (no HDR bloom)
    const ribbonGeo = buildFlatRibbonGeometry(pts, 0.48, 0.08);
    const ribbonMat = new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    routeRoot.add(new THREE.Mesh(ribbonGeo, ribbonMat));

    // 3. Discreet ground directional chevrons every ~18 m along segments
    const chevronGeo = new THREE.BufferGeometry();
    const chevronVerts = new Float32Array([
      0, 0, -0.3,
      -0.28, 0, 0.18,
      0.28, 0, 0.18,
    ]);
    chevronGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(chevronVerts, 3)
    );
    chevronGeo.computeVertexNormals();
    const chevronMat = new THREE.MeshBasicMaterial({
      color: 0xc2e6da,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6,
    });

    let distSinceLast = 10;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const segDx = b.x - a.x;
      const segDz = b.z - a.z;
      const segLen = Math.hypot(segDx, segDz);
      if (segLen < 0.1) continue;

      const ux = segDx / segLen;
      const uz = segDz / segLen;
      const yaw = Math.atan2(-ux, -uz);

      let walked = 0;
      while (walked + (18 - distSinceLast) <= segLen) {
        walked += 18 - distSinceLast;
        distSinceLast = 0;
        const chev = new THREE.Mesh(chevronGeo, chevronMat);
        chev.position.set(a.x + ux * walked, 0.095, a.z + uz * walked);
        chev.rotation.y = yaw;
        routeRoot.add(chev);
      }
      distSinceLast += segLen - walked;
    }

    // 4. Sober arrival marker: ground ring + small matte waypoint pin
    const destPos = pts[pts.length - 1];
    const destGroup = new THREE.Group();
    destGroup.position.set(destPos.x, 0, destPos.z);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.55, 32),
      new THREE.MeshBasicMaterial({
        color: accentHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.09;
    destGroup.add(ring);

    const pin = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.7, 0),
      new THREE.MeshStandardMaterial({
        color: accentHex,
        roughness: 0.48,
        metalness: 0.1,
      })
    );
    pin.position.y = 3.0;
    destGroup.add(pin);

    routeRoot.add(destGroup);
  };

  useEffect(() => {
    if (routeGroupRef.current) {
      syncRoute3D(routeGroupRef.current, activeRoute ?? null);
    }
    if (
      activeRoute &&
      actionsRef.current &&
      activeRoute.originLabel !== "Position Lille 3D" &&
      lastTeleportedRouteIdRef.current !== activeRoute.id
    ) {
      lastTeleportedRouteIdRef.current = activeRoute.id;
      actionsRef.current.teleportLatLon(
        activeRoute.originCoordinates.lat,
        activeRoute.originCoordinates.lng
      );
    }
  }, [activeRoute]);

  // Modal M address search autocomplete
  useEffect(() => {
    if (!mapOpen) return;
    let cancelled = false;
    const trimmed = modalAddressQuery.trim();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/lille-route?mode=search&q=${encodeURIComponent(trimmed)}`
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          suggestions?: LilleAddressSuggestion[];
        };
        if (!cancelled) setModalAddresses(data.suggestions ?? []);
      } catch {
        if (!cancelled) setModalAddresses([]);
      }
    }, trimmed ? 220 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mapOpen, modalAddressQuery]);

  // Teleport smoothly when user clicks a QUARTIER quest OR AI focuses on a Lille spot
  useEffect(() => {
    if (!selectedQuestId || !actionsRef.current) return;
    const q = quests.find((item) => item.id === selectedQuestId);
    if (q && q.scale === "QUARTIER") {
      actionsRef.current.teleportLatLon(q.coordinates.lat, q.coordinates.lng);
    }
  }, [selectedQuestId, quests]);

  useEffect(() => {
    if (!focusTarget || focusTarget.planet !== "earth" || !actionsRef.current) {
      return;
    }
    actionsRef.current.focusQuest(focusTarget);
  }, [focusTarget]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let disposed = false;
    let renderer: THREE.WebGPURenderer | null = null;
    let streamInterval = 0;
    let readyTimeout = 0;
    let maxWaitTimeout = 0;
    let readyRevealed = false;
    let cleanupListeners: (() => void) | null = null;
    const mountedAt = performance.now();
    const MIN_SPLASH_MS = 2200;

    const revealScene = () => {
      if (disposed || readyRevealed) return;
      readyRevealed = true;
      setLoadProgress(100);
      setLoadStatus("Prêt");
      const remaining = Math.max(450, MIN_SPLASH_MS - (performance.now() - mountedAt));
      readyTimeout = window.setTimeout(() => {
        if (!disposed) setSceneReady(true);
      }, remaining);
    };

    maxWaitTimeout = window.setTimeout(revealScene, 5500);

    const loadedChunks = new Map<
      string,
      {
        cx: number;
        cz: number;
        group: THREE.Group;
        claimedIds?: string[];
        [key: string]: unknown;
      }
    >();
    const claimedBuildingIds = new Set<string>();

    const init = async () => {
      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;
      const quality = pickQuality();

      const r = await (createRenderer as (opts: Record<string, unknown>) => Promise<THREE.WebGPURenderer>)({ canvas });
      if (disposed) {
        r.dispose();
        return;
      }
      renderer = r;
      renderer.setSize(width, height);
      setLoadProgress(55);
      setLoadStatus("Génération des façades & toits…");

      const dynRes = createDynamicResolution({
        quality,
        apply: (pr: number) => {
          if (!renderer || disposed) return;
          const w = container.clientWidth || window.innerWidth;
          const h = container.clientHeight || window.innerHeight;
          renderer.setPixelRatio(pr);
          renderer.setSize(w, h);
        },
      });

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(
        60,
        width / height,
        0.25,
        quality.far
      );

      // Unified world-taste atmosphere, cascaded shadows, GTAO + HDR bloom + ACES
      const noiseTextures = createNoiseTextures();
      const SUN_AZIMUTH = -0.55;
      const atmosphere = createAtmosphere({
        renderer,
        scene,
        textures: noiseTextures,
        sunAzimuth: SUN_AZIMUTH,
        haze: 60,
      });
      const lighting = createLighting({
        scene,
        camera,
        renderer,
        atmosphere,
        splits: quality.shadowSplits,
        mapSize: quality.shadowMap,
        margin: quality.shadowMargin,
      });
      const startT = 0.22; // Après-midi
      const tod = createTimeOfDay({ keys: LILLE_KEYS, start: startT });
      const post = createLillePost({
        renderer,
        scene,
        camera,
        ao: quality.ao,
        bloom: quality.bloom,
      });

      const materials = (createCityMaterials as (opts: Record<string, unknown>) => ReturnType<typeof createCityMaterials>)({
        noiseTexture: noiseTextures.noise,
        interiors: quality.interiors,
      });
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(18000, 18000),
        materials.groundMat
      );
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      scene.add(ground);

      let timeStop = TIME_STOPS.reduce(
        (best, s, i) =>
          Math.abs(s.t - startT) < Math.abs(TIME_STOPS[best].t - startT)
            ? i
            : best,
        0
      );

      const character = createCharacterMesh();
      scene.add(character.root);

      const car = createCarMesh();
      scene.add(car.root);

      const traffic = new TrafficManager(scene, 4);

      const beaconsGroup = new THREE.Group();
      scene.add(beaconsGroup);
      beaconsGroupRef.current = beaconsGroup;
      syncBeacons(
        beaconsGroup,
        quests,
        deuleTransformed,
        selectedQuestId ?? focusTargetRef.current?.questId ?? null
      );

      const routeGroup = new THREE.Group();
      scene.add(routeGroup);
      routeGroupRef.current = routeGroup;
      syncRoute3D(routeGroup, activeRouteRef.current ?? null);

      // Start on Grand'Place, south of the fountain (never inside it)
      const player = {
        x: -6,
        y: 0,
        z: 24,
        vy: 0,
        yaw: 0,
        walkPhase: 0,
        runBlend: 0,
        inCar: false,
      };

      const carState = {
        x: 0,
        z: 27,
        yaw: Math.PI * 0.15,
        speed: 0,
        steer: 0,
      };

      const applyTime = () => {
        const p = tod.params as Record<string, number>;
        atmosphere.apply(p);
        lighting.apply(p);
        if (renderer) renderer.toneMappingExposure = p.exposure;
        materials.setNightEmissive(p.lamps * 1.65);
        car.setHeadlights(p.lamps * 7.5);
      };

      const setTimeStop = (idx: number) => {
        timeStop = (idx + TIME_STOPS.length) % TIME_STOPS.length;
        tod.set(TIME_STOPS[timeStop].t);
        applyTime();
        atmosphere.update(0, tod.params, true);
        setTimeLabel(TIME_STOPS[timeStop].name);
      };

      applyTime();
      atmosphere.update(0, tod.params, true);
      setTimeLabel(TIME_STOPS[timeStop].name);

      await roofsReady;
      if (disposed) {
        renderer.dispose();
        return;
      }
      setLoadProgress(75);
      setLoadStatus("Chargement de Grand'Place…");

      // --- Chunk Streaming Manager ---
      const pendingChunks = new Set<string>();
      const failedChunks = new Map<string, number>();
      const STREAM_RADIUS = 1;
      const UNLOAD_RADIUS = 2;
      const MAX_CONCURRENT_FETCHES = 2;
      let activeFetches = 0;
      let currentChunkKey = "";

      const updateStreamStatus = () => {
        const loaded = loadedChunks.size;
        const pending = pendingChunks.size;
        if (pending > 0) {
          setStreamText(`${loaded} zones · streaming ${pending} OSM…`);
        } else {
          setStreamText(`${loaded} zones OSM actives`);
        }
      };

      const requestChunk = (cx: number, cz: number) => {
        const key = chunkKey(cx, cz);
        if (loadedChunks.has(key) || pendingChunks.has(key)) return;
        const retryAt = failedChunks.get(key);
        if (retryAt && performance.now() < retryAt) return;
        if (activeFetches >= MAX_CONCURRENT_FETCHES) return;

        pendingChunks.add(key);
        activeFetches++;
        updateStreamStatus();

        fetchChunkOsm(cx, cz)
          .then(async (osmData: unknown) => {
            if (disposed) return;
            const built = await (
              buildChunkMesh as unknown as (
                osm: unknown,
                mats: unknown,
                claimed: Set<string>,
                budget: number
              ) => Promise<{
                group: THREE.Group;
                claimedIds?: string[];
                [key: string]: unknown;
              }>
            )(osmData, materials, claimedBuildingIds, quality.buildBudgetMs);
            if (disposed) {
              disposeChunkGroup(built.group);
              return;
            }
            scene.add(built.group);
            loadedChunks.set(key, { ...built, cx, cz });
            failedChunks.delete(key);
            if (!readyRevealed && loadedChunks.size >= 1) {
              revealScene();
            }
          })
          .catch(() => {
            failedChunks.set(key, performance.now() + 6000);
          })
          .finally(() => {
            pendingChunks.delete(key);
            activeFetches--;
            if (!disposed) {
              updateStreamStatus();
              pumpChunkStreaming(true);
            }
          });
      };

      const pumpChunkStreaming = (force = false) => {
        if (disposed) return;
        const { cx, cz } = worldToChunk(player.x, player.z);
        const key = chunkKey(cx, cz);
        if (!force && key === currentChunkKey && activeFetches === 0) {
          let missing = false;
          for (let dx = -STREAM_RADIUS; dx <= STREAM_RADIUS; dx++) {
            for (let dz = -STREAM_RADIUS; dz <= STREAM_RADIUS; dz++) {
              if (!loadedChunks.has(chunkKey(cx + dx, cz + dz))) missing = true;
            }
          }
          if (!missing) return;
        }
        currentChunkKey = key;

        for (const [k, chunk] of loadedChunks.entries()) {
          if (
            Math.abs(chunk.cx - cx) > UNLOAD_RADIUS ||
            Math.abs(chunk.cz - cz) > UNLOAD_RADIUS
          ) {
            scene.remove(chunk.group);
            disposeChunkGroup(chunk.group);
            for (const id of chunk.claimedIds || []) {
              claimedBuildingIds.delete(id);
            }
            loadedChunks.delete(k);
          }
        }

        const wanted: { cx: number; cz: number; dist: number }[] = [];
        for (let dx = -STREAM_RADIUS; dx <= STREAM_RADIUS; dx++) {
          for (let dz = -STREAM_RADIUS; dz <= STREAM_RADIUS; dz++) {
            wanted.push({ cx: cx + dx, cz: cz + dz, dist: dx * dx + dz * dz });
          }
        }
        wanted.sort((a, b) => a.dist - b.dist);
        for (const w of wanted) {
          if (activeFetches >= MAX_CONCURRENT_FETCHES) break;
          requestChunk(w.cx, w.cz);
        }
      };

      // --- Camera & Input ---
      let camModeIndex = 0;
      const camState = {
        yaw: 0,
        pitch: 0.28,
        dist: 7.2,
        dragging: false,
        dragMoved: false,
        lastX: 0,
        lastY: 0,
        smoothPos: new THREE.Vector3(0, 4, 8),
        smoothLook: new THREE.Vector3(0, 1.5, 0),
      };

      const cycleCameraMode = () => {
        camModeIndex = (camModeIndex + 1) % CAMERA_MODES.length;
        setCamLabel(CAMERA_MODES[camModeIndex].label);
      };

      const keys = new Set<string>();
      const flight = createFlight();
      const toggleCar = () => {
        if (player.inCar) {
          player.inCar = false;
          player.x = carState.x - Math.cos(carState.yaw) * 2.3;
          player.z = carState.z + Math.sin(carState.yaw) * 2.3;
          player.y = 0;
          player.vy = 0;
          character.root.visible = true;
          setInCar(false);
        } else if (Math.hypot(player.x - carState.x, player.z - carState.z) < 4.8) {
          player.inCar = true;
          character.root.visible = false;
          setInCar(true);
        }
      };

      const summonCar = () => {
        if (player.inCar) return;
        carState.x = player.x - Math.sin(camState.yaw) * 3.6;
        carState.z = player.z - Math.cos(camState.yaw) * 3.6;
        carState.yaw = player.yaw;
        carState.speed = 0;
      };

      const teleportToXZ = (x: number, z: number, label?: string) => {
        flight.stop();
        player.x = x;
        player.z = z;
        player.y = 0;
        player.vy = 0;
        carState.x = x + 5;
        carState.z = z - 4;
        carState.speed = 0;
        if (label) setStreetName(label);
        pumpChunkStreaming(true);
      };

      actionsRef.current = {
        cycleCamera: cycleCameraMode,
        cycleTime: () => setTimeStop(timeStop + 1),
        summonCar,
        focusQuest: (target: MapFocusTarget) => {
          const to = latLonToXZ(target.coordinates.lat, target.coordinates.lng);
          const distance = Math.hypot(to.x - player.x, to.z - player.z);
          if (!target.flight || distance < 25 || matchMedia("(prefers-reduced-motion: reduce)").matches) {
            teleportToXZ(to.x, to.z);
            return;
          }
          if (player.inCar) toggleCar();
          keys.clear();
          flight.start({ x: player.x, z: player.z }, to, {
            duration: THREE.MathUtils.clamp(distance / 175, 3, 9),
            onArrive: () => teleportToXZ(to.x, to.z),
          });
        },
        teleportLatLon: (lat: number, lon: number) => {
          const p = latLonToXZ(lat, lon);
          teleportToXZ(p.x, p.z);
        },
        teleportXZ: (x: number, z: number) => {
          teleportToXZ(x, z, "Lille · Position sélectionnée");
        },
        getPlayerXZ: () => ({ x: player.x, z: player.z }),
      };

      if (
        activeRouteRef.current &&
        activeRouteRef.current.originLabel !== "Position Lille 3D" &&
        lastTeleportedRouteIdRef.current !== activeRouteRef.current.id
      ) {
        lastTeleportedRouteIdRef.current = activeRouteRef.current.id;
        actionsRef.current.teleportLatLon(
          activeRouteRef.current.originCoordinates.lat,
          activeRouteRef.current.originCoordinates.lng
        );
      } else if (
        focusTargetRef.current &&
        focusTargetRef.current.planet === "earth"
      ) {
        actionsRef.current.focusQuest(focusTargetRef.current);
      }

      const raycaster = new THREE.Raycaster();
      const pointerNDC = new THREE.Vector2();

      const onKeyDown = (e: KeyboardEvent) => {
        if (flight.active) return;
        const tag = (e.target as HTMLElement | null)?.tagName;
        if ((e.target as HTMLElement | null)?.closest?.("dialog[open]") || tag === "SELECT" || tag === "INPUT" || tag === "TEXTAREA") return;
        if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key?.toLowerCase() === "m") {
          e.preventDefault();
          setMapOpen((prev) => !prev);
          return;
        }
        if (mapOpenRef.current) {
          if (e.code === "Escape") setMapOpen(false);
          return;
        }
        keys.add(e.code);
        if (e.code === "KeyF" || e.code === "KeyE") toggleCar();
        else if (e.code === "KeyT") setTimeStop(timeStop + 1);
        else if (e.code === "KeyR") summonCar();
        else if (e.code === "KeyV") cycleCameraMode();
        else if (e.code === "KeyC") setSprintToggle((prev) => !prev);
      };

      const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);

      const onMouseDown = (e: MouseEvent) => {
        if (mapOpenRef.current) return;
        camState.dragging = true;
        camState.dragMoved = false;
        camState.lastX = e.clientX;
        camState.lastY = e.clientY;
      };

      const onMouseUp = (e: MouseEvent) => {
        const wasClick = camState.dragging && !camState.dragMoved;
        camState.dragging = false;
        if (wasClick && beaconClickablesRef.current.length > 0) {
          const rect = canvas.getBoundingClientRect();
          pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(pointerNDC, camera);
          const hits = raycaster.intersectObjects(
            beaconClickablesRef.current,
            false
          );
          if (hits.length > 0) {
            const q = hits[0].object.userData?.quest as Quest | undefined;
            if (q) onSelectQuestRef.current(q);
          }
        }
      };

      const onMouseMove = (e: MouseEvent) => {
        if (mapOpenRef.current) return;
        if (document.pointerLockElement === canvas) {
          camState.yaw -= e.movementX * 0.0026;
          camState.pitch = THREE.MathUtils.clamp(
            camState.pitch + e.movementY * 0.0022,
            -0.35,
            1.25
          );
        } else if (camState.dragging) {
          const dx = e.clientX - camState.lastX;
          const dy = e.clientY - camState.lastY;
          if (Math.abs(dx) + Math.abs(dy) > 3) camState.dragMoved = true;
          camState.lastX = e.clientX;
          camState.lastY = e.clientY;
          camState.yaw -= dx * 0.0048;
          camState.pitch = THREE.MathUtils.clamp(
            camState.pitch + dy * 0.0038,
            -0.35,
            1.25
          );
        }
      };

      const onWheel = (e: WheelEvent) => {
        if (mapOpenRef.current) return;
        camState.dist = THREE.MathUtils.clamp(
          camState.dist + e.deltaY * 0.008,
          3.2,
          26
        );
      };

      const onResize = () => {
        if (!container || disposed) return;
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        dynRes.reset();
        lighting.cameraChanged();
      };

      window.addEventListener("keydown", onKeyDown);
      window.addEventListener("keyup", onKeyUp);
      canvas.addEventListener("mousedown", onMouseDown);
      window.addEventListener("mouseup", onMouseUp);
      window.addEventListener("mousemove", onMouseMove);
      canvas.addEventListener("wheel", onWheel, { passive: true });
      window.addEventListener("resize", onResize);

      cleanupListeners = () => {
        window.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("keyup", onKeyUp);
        canvas.removeEventListener("mousedown", onMouseDown);
        window.removeEventListener("mouseup", onMouseUp);
        window.removeEventListener("mousemove", onMouseMove);
        canvas.removeEventListener("wheel", onWheel);
        window.removeEventListener("resize", onResize);
      };

      pumpChunkStreaming(true);
      streamInterval = window.setInterval(() => pumpChunkStreaming(false), 1200);

      let lastTime = performance.now();
      let lastFov = camera.fov;
      let lastFrameAt = performance.now();
      let fpsFrames = 0;
      let fpsAccum = 0;
      let streetTimer = 0;
      let hudTimer = 0;
      let minimapTimer = 1;
      let wasRunning = false;
      let lastAppliedTurbo = false;
      const desiredCamPos = new THREE.Vector3();
      const desiredLookAt = new THREE.Vector3();

      const axisY = () =>
        (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) -
        (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
      const axisX = () =>
        (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) -
        (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0);

      const tick = (now?: number) => {
        if (disposed) return;
        const tNow = now ?? performance.now();
        const dt = Math.min(0.05, (tNow - lastTime) / 1000);
        lastTime = tNow;

        if (!turboModeRef.current) {
          dynRes.tick((tNow - lastFrameAt) / 1000);
        }
        lastFrameAt = tNow;

        if (turboModeRef.current !== lastAppliedTurbo) {
          lastAppliedTurbo = turboModeRef.current;
          if (lastAppliedTurbo) {
            if (post.aoStrength) post.aoStrength.value = 0;
            if (post.bloom) post.bloom.strength.value = 0;
            const w = container.clientWidth || window.innerWidth;
            const h = container.clientHeight || window.innerHeight;
            renderer?.setPixelRatio(Math.min(1, window.devicePixelRatio || 1));
            renderer?.setSize(w, h);
          } else {
            if (post.aoStrength) post.aoStrength.value = 0.9;
            if (post.bloom) post.bloom.strength.value = 0.18;
            dynRes.reset();
          }
        }

        fpsFrames++;
        fpsAccum += dt;
        if (fpsAccum >= 0.5) {
          setFps(Math.round(fpsFrames / fpsAccum));
          fpsFrames = 0;
          fpsAccum = 0;
        }

        for (let i = 0; i < beaconCrystalsRef.current.length; i++) {
          const c = beaconCrystalsRef.current[i];
          c.rotation.y += dt * 1.1;
          c.position.y = 14 + Math.sin(tNow * 0.002 + i) * 1.1;
        }

        traffic.update(dt, loadedChunks, player.x, player.z);

        const isForward = axisY() > 0.25;
        const isBackward = axisY() < -0.25;
        const sprint =
          keys.has("ShiftLeft") ||
          keys.has("ShiftRight") ||
          sprintToggleRef.current;
        const jump = keys.has("Space");

        if (player.inCar) {
          const accel = 25;
          const brake = 36;
          if (isForward)
            carState.speed += (carState.speed < 0 ? brake : accel) * dt;
          else if (isBackward)
            carState.speed -= (carState.speed > 0 ? brake : accel * 0.7) * dt;
          else {
            carState.speed *= Math.pow(0.32, dt);
            if (Math.abs(carState.speed) < 0.15) carState.speed = 0;
          }
          if (jump) carState.speed *= Math.pow(0.08, dt);
          carState.speed = THREE.MathUtils.clamp(carState.speed, -11, 36);

          const steerInput = -axisX();
          carState.steer = THREE.MathUtils.lerp(
            carState.steer,
            steerInput,
            Math.min(1, dt * 10)
          );
          const speedFactor = Math.min(1, Math.abs(carState.speed) / 4.5);
          const dirSign = carState.speed >= 0 ? 1 : -1;
          carState.yaw +=
            carState.steer * 2.15 * speedFactor * dirSign * dt;

          const nextX = carState.x + Math.sin(carState.yaw) * carState.speed * dt;
          const nextZ = carState.z + Math.cos(carState.yaw) * carState.speed * dt;
          const res = resolveBuildingCollisions(nextX, nextZ, 1.35, loadedChunks);
          carState.x = res.x;
          carState.z = res.z;
          if (res.hit) carState.speed *= 0.45;

          player.x = carState.x;
          player.z = carState.z;
          player.yaw = carState.yaw;

          if (!camState.dragging && document.pointerLockElement !== canvas) {
            const targetCamYaw = carState.yaw + Math.PI;
            const diff =
              ((targetCamYaw - camState.yaw + Math.PI * 3) % (Math.PI * 2)) -
              Math.PI;
            camState.yaw += diff * Math.min(1, dt * 3.5);
          }
        } else {
          const moveFwd = axisY();
          const moveRight = axisX();
          const push = Math.min(1, Math.hypot(moveFwd, moveRight));

          const targetRun = sprint && push > 0.05 ? 1 : 0;
          player.runBlend = THREE.MathUtils.lerp(
            player.runBlend,
            targetRun,
            Math.min(1, dt * 7.5)
          );
          const moveSpeed =
            THREE.MathUtils.lerp(5.4, 12.6, player.runBlend) *
            Math.max(push, 0.35);

          let speedRatio = 0;
          if (push > 0.05) {
            const len = Math.hypot(moveFwd, moveRight);
            const nf = moveFwd / len;
            const nr = moveRight / len;
            const fx = -Math.sin(camState.yaw);
            const fz = -Math.cos(camState.yaw);
            const rx = Math.cos(camState.yaw);
            const rz = -Math.sin(camState.yaw);
            const vx = (fx * nf + rx * nr) * moveSpeed;
            const vz = (fz * nf + rz * nr) * moveSpeed;

            const res = resolveBuildingCollisions(
              player.x + vx * dt,
              player.z + vz * dt,
              0.55,
              loadedChunks
            );
            player.x = res.x;
            player.z = res.z;

            const targetYaw = Math.atan2(vx, vz);
            const diff =
              ((targetYaw - player.yaw + Math.PI * 3) % (Math.PI * 2)) -
              Math.PI;
            player.yaw += diff * Math.min(1, dt * 12);
            speedRatio =
              (0.85 + player.runBlend * 0.95) * Math.max(push, 0.35);
          }

          if (jump && player.y <= 0.001) player.vy = 6.8;
          player.vy -= 19.5 * dt;
          player.y = Math.max(0, player.y + player.vy * dt);
          if (player.y === 0) player.vy = 0;

          character.root.position.set(player.x, player.y, player.z);
          character.root.rotation.y = player.yaw;
          character.animate(speedRatio, dt, player);

          const nextRunning = sprint && push > 0.05;
          if (nextRunning !== wasRunning) {
            wasRunning = nextRunning;
            setIsRunning(nextRunning);
          }

          carState.speed *= Math.pow(0.15, dt);
          if (Math.abs(carState.speed) > 0.05) {
            const res = resolveBuildingCollisions(
              carState.x + Math.sin(carState.yaw) * carState.speed * dt,
              carState.z + Math.cos(carState.yaw) * carState.speed * dt,
              1.35,
              loadedChunks
            );
            carState.x = res.x;
            carState.z = res.z;
          }
        }

        car.root.position.set(carState.x, 0, carState.z);
        car.root.rotation.y = carState.yaw;
        car.updateVisuals(carState.steer, carState.speed, dt);

        atmosphere.update(dt, tod.params);

        const mode = CAMERA_MODES[camModeIndex].id;
        character.root.visible = !player.inCar && mode !== "first";

        if (mode === "first") {
          const eyeY = player.inCar ? 1.28 : player.y + 1.68;
          const fwdX = player.inCar
            ? Math.sin(carState.yaw)
            : -Math.sin(camState.yaw);
          const fwdZ = player.inCar
            ? Math.cos(carState.yaw)
            : -Math.cos(camState.yaw);
          const hoodOff = player.inCar ? 0.45 : 0.15;
          desiredCamPos.set(
            player.x + fwdX * hoodOff,
            eyeY,
            player.z + fwdZ * hoodOff
          );
          const lookPitch = player.inCar ? -0.05 : -camState.pitch;
          desiredLookAt.set(
            desiredCamPos.x + fwdX * 18,
            eyeY + Math.sin(lookPitch) * 18,
            desiredCamPos.z + fwdZ * 18
          );
          camera.position.copy(desiredCamPos);
          camera.lookAt(desiredLookAt);
        } else if (mode === "drone") {
          const droneDist = 52;
          const pitch = 0.85;
          desiredLookAt.set(player.x, 2, player.z);
          desiredCamPos.set(
            player.x + Math.sin(camState.yaw) * Math.cos(pitch) * droneDist,
            Math.sin(pitch) * droneDist,
            player.z + Math.cos(camState.yaw) * Math.cos(pitch) * droneDist
          );
          camState.smoothPos.lerp(desiredCamPos, Math.min(1, dt * 6));
          camState.smoothLook.lerp(desiredLookAt, Math.min(1, dt * 8));
          camera.position.copy(camState.smoothPos);
          camera.lookAt(camState.smoothLook);
        } else {
          const isShoulder = mode === "shoulder";
          const rb = player.inCar ? 0 : player.runBlend;

          if (
            rb > 0.25 &&
            !camState.dragging &&
            document.pointerLockElement !== canvas
          ) {
            const targetCamYaw = player.yaw + Math.PI;
            const diff =
              ((targetCamYaw - camState.yaw + Math.PI * 3) % (Math.PI * 2)) -
              Math.PI;
            camState.yaw += diff * Math.min(1, dt * 2.2 * rb);
          }

          const basePitch = THREE.MathUtils.clamp(camState.pitch, 0.05, 1.15);
          const pitch = THREE.MathUtils.lerp(
            basePitch,
            Math.max(basePitch, 0.28),
            rb * 0.65
          );
          const baseDist = isShoulder
            ? player.inCar
              ? 5.8
              : 3.6
            : player.inCar
            ? Math.max(camState.dist, 8.2)
            : camState.dist;
          const dist = baseDist + rb * (isShoulder ? 1.4 : 2.3);
          const targetH =
            (player.inCar ? 1.65 : isShoulder ? 1.62 : 1.55) + rb * 0.45;
          const sideOff = isShoulder && !player.inCar ? 0.65 : 0;
          const rightX = Math.cos(camState.yaw) * sideOff;
          const rightZ = -Math.sin(camState.yaw) * sideOff;

          const anchorX = player.x + rightX;
          const anchorZ = player.z + rightZ;
          const lookAhead = rb * 3.8;

          desiredLookAt.set(
            anchorX + Math.sin(player.yaw) * lookAhead,
            player.y + targetH,
            anchorZ + Math.cos(player.yaw) * lookAhead
          );

          const horiz = Math.cos(pitch) * dist;
          const vert = Math.sin(pitch) * dist;
          const rawX = anchorX + Math.sin(camState.yaw) * horiz;
          const rawZ = anchorZ + Math.cos(camState.yaw) * horiz;

          const safe = resolveCameraWallCollision(
            anchorX,
            anchorZ,
            rawX,
            rawZ,
            loadedChunks
          );
          desiredCamPos.set(
            safe.x,
            Math.max(0.85, player.y + targetH + vert),
            safe.z
          );

          camState.smoothPos.lerp(desiredCamPos, Math.min(1, dt * 11));
          camState.smoothLook.lerp(desiredLookAt, Math.min(1, dt * 14));
          camera.position.copy(camState.smoothPos);
          camera.lookAt(camState.smoothLook);
        }

        const flightGround = flight.update(dt, camera);
        if (flightGround) {
          player.x = flightGround.x;
          player.z = flightGround.z;
          camState.smoothPos.copy(camera.position);
          camera.getWorldDirection(camState.smoothLook).multiplyScalar(15).add(camera.position);
        }

        hudTimer += dt;
        if (hudTimer >= 0.25) {
          hudTimer = 0;
          const ll = xzToLatLon(player.x, player.z);
          setCoordsText(`${ll.lat.toFixed(4)}, ${ll.lon.toFixed(4)}`);
          setSpeedKmh(Math.round(Math.abs(carState.speed) * 3.6));
          setNearCar(
            !player.inCar &&
              Math.hypot(player.x - carState.x, player.z - carState.z) < 4.8
          );
          let closest: Quest | undefined;
          let distance = NEARBY_QUEST_RADIUS;
          for (const point of lilleQuestPointsRef.current) {
            if (flight.active) break;
            const metres = Math.hypot(player.x - point.x, player.z - point.z);
            if (metres >= distance) continue;
            closest = point.quest;
            distance = metres;
          }
          nearbyQuestRef.current = closest?.id ?? null;
          const rounded = Math.round(distance / 5) * 5;
          setNearbyQuest((previous) => {
            if (!closest) return null;
            if (previous?.quest === closest && previous.distance === rounded) return previous;
            return { quest: closest, distance: rounded };
          });
        }

        streetTimer += dt;
        if (streetTimer >= 0.45) {
          streetTimer = 0;
          const nearest = findNearestStreetName(
            player.x,
            player.z,
            loadedChunks
          );
          if (nearest) setStreetName(nearest);
        }

        minimapTimer += dt;
        if (minimapTimer >= 0.065) {
          minimapTimer = 0;
          const mm = minimapRef.current;
          if (mm) {
            const ctx = mm.getContext("2d");
            if (ctx) {
              (
                drawMapCanvas as (
                  ...args: unknown[]
                ) => void
              )(ctx, mm.width, mm.height, player, player, player.yaw, carState, loadedChunks, {
                scale: 0.48,
                showAllLabels: false,
                dpr: 2,
                questPoints: lilleQuestPointsRef.current,
                highlightQuestId: focusTargetRef.current?.questId ?? nearbyQuestRef.current,
                routePoints: routePointsRef.current,
              });
            }
          }

          if (mapOpenRef.current && fullmapRef.current) {
            const fm = fullmapRef.current;
            const ctx = fm.getContext("2d");
            if (ctx) {
              (
                drawMapCanvas as (
                  ...args: unknown[]
                ) => void
              )(ctx, fm.width, fm.height, player, player, player.yaw, carState, loadedChunks, {
                scale: 0.85,
                showAllLabels: true,
                dpr: 1,
                questPoints: lilleQuestPointsRef.current,
                highlightQuestId: focusTargetRef.current?.questId ?? nearbyQuestRef.current,
                routePoints: routePointsRef.current,
              });
            }
          }
        }

        const targetFov =
          !player.inCar && (mode === "third" || mode === "shoulder")
            ? 60 + player.runBlend * 6
            : 60;
        const nextFov = THREE.MathUtils.lerp(
          camera.fov,
          targetFov,
          Math.min(1, dt * 7)
        );
        if (Math.abs(nextFov - camera.fov) > 0.08) {
          camera.fov = nextFov;
          camera.updateProjectionMatrix();
        } else if (camera.fov !== targetFov) {
          camera.fov = targetFov;
          camera.updateProjectionMatrix();
        }

        atmosphere.dome.position.copy(camera.position);
        if (Math.abs(camera.fov - lastFov) > 2.5) {
          lastFov = camera.fov;
          lighting.cameraChanged();
        }

        lighting.beforeRender();
        post.render();
      };

      renderer.setAnimationLoop(tick);
    };

    void init();

    return () => {
      disposed = true;
      actionsRef.current = null;
      beaconsGroupRef.current = null;
      routeGroupRef.current = null;
      window.clearInterval(streamInterval);
      window.clearTimeout(readyTimeout);
      window.clearTimeout(maxWaitTimeout);
      cleanupListeners?.();
      for (const chunk of loadedChunks.values()) {
        disposeChunkGroup(chunk.group);
      }
      loadedChunks.clear();
      if (renderer) {
        renderer.setAnimationLoop(null);
        renderer.dispose();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFullmapClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const fm = fullmapRef.current;
    if (!fm || !actionsRef.current) return;
    const rect = fm.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * fm.width;
    const py = ((e.clientY - rect.top) / rect.height) * fm.height;
    const cur = actionsRef.current.getPlayerXZ();
    const scale = 0.85;
    actionsRef.current.teleportXZ(
      cur.x + (px - fm.width / 2) / scale,
      cur.z + (py - fm.height / 2) / scale
    );
    setMapOpen(false);
  };

  const handleRouteFromModal = async (suggestion: LilleAddressSuggestion) => {
    if (!actionsRef.current || !onRouteChange) return;
    const xz = actionsRef.current.getPlayerXZ();
    const ll = xzToLatLon(xz.x, xz.z);
    setModalRouteLoading(true);
    try {
      const params = new URLSearchParams({
        mode: "route",
        fromLat: String(ll.lat),
        fromLng: String(ll.lon),
        toLat: String(suggestion.lat),
        toLng: String(suggestion.lng),
        travel: "foot",
        originLabel: "Position Lille 3D",
        destinationLabel: suggestion.street || suggestion.label,
      });
      const res = await fetch(`/api/lille-route?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as { route?: LilleRoute };
      if (data.route) {
        onRouteChange(data.route);
        setMapOpen(false);
      }
    } finally {
      setModalRouteLoading(false);
    }
  };

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden">
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-grab active:cursor-grabbing"
      />

      <OdysseySplashScreen
        visible={!sceneReady}
        progress={loadProgress}
        statusText={loadStatus}
      />

      {/* Discreet corner FPS (clickable Turbo FPS boost) + Run toggle */}
      <div className="pointer-events-auto absolute top-3.5 left-4 z-10 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setTurboMode((prev) => !prev)}
          title="Cliquer pour activer/désactiver le mode Turbo FPS"
          className={`rounded-full border px-2 py-0.5 font-mono text-[10px] tracking-wider tabular-nums backdrop-blur-sm transition ${
            turboMode
              ? "border-[#b0edc4]/45 bg-[#011412]/65 text-[#b0edc4]"
              : "border-transparent bg-[#011412]/40 text-[#ecf7f1]/55 hover:text-[#ecf7f1]"
          }`}
        >
          {fps} FPS{turboMode ? " ⚡" : ""}
        </button>
        {!inCar && (
          <button
            type="button"
            onClick={() => setSprintToggle((prev) => !prev)}
            title="Maintenir Shift ou cliquer / appuyer sur C pour courir"
            className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] tracking-wider backdrop-blur-sm transition ${
              sprintToggle || isRunning
                ? "border-[#b0edc4]/45 bg-[#011412]/65 text-[#b0edc4]"
                : "border-[#ecf7f1]/10 bg-[#011412]/40 text-[#ecf7f1]/60 hover:text-[#ecf7f1]"
            }`}
          >
            {sprintToggle || isRunning ? "Course active" : "Courir (Shift)"}
          </button>
        )}
      </div>

      {/* Discreet, semi-transparent keyboard shortcuts hint (left side) */}
      <ul
        aria-label="Raccourcis clavier"
        className="pointer-events-none absolute top-1/2 left-4 z-10 hidden -translate-y-1/2 flex-col gap-1.5 rounded-2xl border border-[#ecf7f1]/10 bg-[#011412]/45 px-3 py-2.5 opacity-80 shadow-[0_8px_24px_rgba(0,0,0,0.25)] backdrop-blur-md transition-opacity duration-300 select-none hover:opacity-100 md:flex"
      >
        <li className="mb-0.5 font-mono text-[9.5px] font-semibold tracking-widest text-[#b0edc4]/80 uppercase">
          Commandes
        </li>
        {(
          [
            [["Z", "Q", "S", "D"], "Se déplacer"],
            [["Shift"], "Courir"],
            [["C"], "Courir (bascule)"],
            [["Espace"], "Sauter"],
            [["E"], inCar ? "Sortir de la voiture" : "Monter en voiture"],
            [["R"], "Appeler la voiture"],
            [["V"], "Changer de caméra"],
            [["T"], "Heure du jour"],
            [["M"], "Grande carte"],
          ] as [string[], string][]
        ).map(([combo, label]) => (
          <li
            key={label}
            className="flex items-center gap-2 text-[11px] text-[#ecf7f1]"
          >
            <span className="flex gap-0.5">
              {combo.map((k) => (
                <kbd
                  key={k}
                  className="min-w-[22px] rounded-md border border-[#b0edc4]/45 bg-[#011412]/70 px-1.5 py-0.5 text-center font-mono text-[10px] font-bold text-[#b0edc4] shadow-[0_2px_0_rgba(176,237,196,0.18)]"
                >
                  {k}
                </kbd>
              ))}
            </span>
            <span className="font-medium text-[#ecf7f1]/90">{label}</span>
          </li>
        ))}
      </ul>

      {/* Top-right Minimap integrated in Odyssée V4 style (hidden when right drawer occupies right edge) */}
      {!selectedQuestId && !hideRightHud && (
        <div className="pointer-events-auto absolute top-4 right-4 z-10">
          <button
            type="button"
            onClick={() => setMapOpen(true)}
            title="Cliquer ou appuyer sur M pour agrandir"
            className="group w-[168px] overflow-hidden rounded-[22px] border border-[#ecf7f1]/12 bg-[#011412]/78 p-1.5 text-left shadow-[0_16px_40px_-12px_rgba(0,0,0,0.65)] backdrop-blur-xl transition hover:border-[#b0edc4]/35"
          >
            <div className="relative h-[146px] w-full overflow-hidden rounded-[16px] bg-[#0b161d]">
              <canvas
                ref={minimapRef}
                width={312}
                height={292}
                className="block h-full w-full"
              />
              <span className="pointer-events-none absolute top-1.5 left-1/2 -translate-x-1/2 font-mono text-[9px] font-semibold tracking-widest text-[#b0edc4]/75">
                N
              </span>
            </div>
            <div className="flex items-center justify-between gap-1.5 px-2 pt-1.5 pb-0.5">
              <span className="truncate text-[10.5px] font-medium text-[#d6e7e1] transition-colors group-hover:text-[#ecf7f1]">
                {streetName}
              </span>
              <span className="shrink-0 rounded border border-[#ecf7f1]/12 px-1 py-0.5 font-mono text-[9px] text-[#7f9a95]">
                M
              </span>
            </div>
          </button>
          {sceneReady && nearbyQuest && (
            <button type="button" onClick={() => onSelectQuest(nearbyQuest.quest)} className="mt-2 block w-[168px] rounded-2xl border border-[#b0edc4]/35 bg-[#011412]/85 px-3 py-2 text-left shadow-lg backdrop-blur-xl hover:border-[#b0edc4]">
              <span className="flex items-center gap-1 font-mono text-[10px] font-semibold tracking-wide text-[#b0edc4] uppercase">
                <MapPin size={12} aria-hidden="true" /> Quête à proximité
              </span>
              <span className="mt-1 block line-clamp-2 text-xs font-semibold leading-tight text-[#ecf7f1]">{nearbyQuest.quest.title}</span>
              <span className="mt-1 block text-[11px] text-[#adc5bf]">{nearbyQuest.distance < 5 ? "Sur place" : `À ${nearbyQuest.distance} m`}</span>
            </button>
          )}
        </div>
      )}

      {/* Driving speedometer / enter car prompt */}
      {nearCar && (
        <div className="pointer-events-none absolute bottom-28 left-1/2 z-20 -translate-x-1/2 rounded-full border border-[#b0edc4]/35 bg-[#011412]/90 px-4 py-1.5 text-xs font-semibold text-[#ecf7f1] shadow-lg">
          Appuie sur{" "}
          <span className="rounded bg-[#b0edc4]/20 px-1.5 py-0.5 font-mono text-[#b0edc4]">
            F
          </span>{" "}
          pour monter dans la voiture
        </div>
      )}

      {inCar && (
        <div className="pointer-events-none absolute right-5 bottom-28 z-10 flex items-baseline gap-1.5 rounded-xl border border-[#78e4e0]/40 bg-[#011412]/85 px-3.5 py-2 text-[#ecf7f1] shadow-lg backdrop-blur">
          <span className="font-mono text-2xl font-extrabold text-[#b0edc4]">
            {speedKmh}
          </span>
          <span className="text-[11px] text-[#78e4e0]">km/h</span>
        </div>
      )}

      {/* Active Lille 3D route guide pill */}
      {activeRoute && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[82px] z-20 flex justify-center px-4">
          <div className="pointer-events-auto flex max-w-full items-center gap-2.5 rounded-full border border-[#b0edc4]/30 bg-[#011412]/88 px-3.5 py-1.5 shadow-[0_14px_38px_rgba(0,0,0,0.62)] backdrop-blur-xl">
            <Route className="h-3.5 w-3.5 shrink-0 text-[#b0edc4]" />
            <div className="flex min-w-0 items-center gap-2 text-xs">
              <span className="max-w-[200px] truncate font-semibold text-[#ecf7f1]">
                {activeRoute.destinationLabel}
              </span>
              <span className="font-mono text-[11px] text-[#b0edc4]">
                {activeRoute.distanceMeters < 1000
                  ? `${Math.round(activeRoute.distanceMeters)} m`
                  : `${(activeRoute.distanceMeters / 1000).toFixed(1)} km`}{" "}
                · {activeRoute.durationMinutes} min
              </span>
            </div>
            {onRouteChange && (
              <button
                type="button"
                onClick={() => onRouteChange(null)}
                aria-label="Effacer le chemin 3D"
                className="rounded-full p-1 text-[#8ca8a3] transition hover:bg-[#ecf7f1]/10 hover:text-[#ecf7f1]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Fullscreen Street Map Modal (M) */}
      {mapOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#011412]/80 p-4 backdrop-blur-md"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMapOpen(false);
          }}
        >
          <div className="max-w-[92vw] rounded-[26px] border border-[#ecf7f1]/12 bg-[#031a17]/96 p-5 shadow-[0_24px_70px_rgba(0,0,0,0.75)] backdrop-blur-2xl">
            <div className="mb-3 flex items-center justify-between gap-4">
              <div>
                <p className="font-display text-sm font-semibold text-[#ecf7f1]">
                  Carte de Lille · OpenStreetMap
                </p>
                <p className="text-xs text-[#7f9a95]">
                  Saisis une adresse à Lille pour tracer le chemin ou clique
                  pour te téléporter
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMapOpen(false)}
                className="rounded-full border border-[#ecf7f1]/12 bg-[#011412]/80 px-3.5 py-1.5 text-xs font-medium text-[#ecf7f1] transition hover:border-[#b0edc4]/50 hover:text-[#b0edc4]"
              >
                Fermer (M)
              </button>
            </div>

            {/* Inline address search inside Lille 3D street map */}
            <div className="relative mb-3">
              <div className="flex items-center gap-2 rounded-full border border-[#ecf7f1]/14 bg-[#011412]/85 px-3.5 py-2">
                <Search className="h-3.5 w-3.5 shrink-0 text-[#8ca8a3]" />
                <input
                  type="text"
                  value={modalAddressQuery}
                  onChange={(e) => setModalAddressQuery(e.target.value)}
                  placeholder="Aller à une adresse à Lille (ex. Gare Lille Flandres, Rue de Béthune)…"
                  className="w-full bg-transparent text-xs font-medium text-[#ecf7f1] placeholder:text-[#7f9a95] focus:outline-none"
                />
                {modalRouteLoading && (
                  <span className="shrink-0 font-mono text-[10px] text-[#b0edc4]">
                    Tracé…
                  </span>
                )}
              </div>
              {modalAddresses.length > 0 && (
                <div className="mt-1.5 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                  {modalAddresses.slice(0, 4).map((addr) => (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => void handleRouteFromModal(addr)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#ecf7f1]/12 bg-[#011412]/80 px-2.5 py-1 text-[11px] font-medium text-[#d6e7e1] transition hover:border-[#b0edc4]/45 hover:text-[#b0edc4]"
                    >
                      <MapPin className="h-3 w-3 text-[#b0edc4]" />
                      <span className="max-w-[200px] truncate">{addr.street}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <canvas
              ref={fullmapRef}
              width={760}
              height={520}
              onClick={handleFullmapClick}
              className="block h-[min(520px,64vh)] w-[min(760px,86vw)] cursor-crosshair rounded-2xl border border-[#ecf7f1]/10"
            />
          </div>
        </div>
      )}
    </div>
  );
}
