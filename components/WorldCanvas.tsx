"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useLoader } from "@react-three/fiber";
import { Html, OrbitControls, Stars } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { MapFocusTarget, Quest, ScaleLevel, Sketch3DObject } from "@/lib/types";
import { SCALE_META } from "@/data/quests";

const EARTH_RADIUS = 2.2;
const MARS_RADIUS = 1.32;
const MOON_RADIUS = 0.68;

const MARS_CENTER = new THREE.Vector3(11.2, 0.9, -4.6);
const MOON_CENTER = new THREE.Vector3(5.3, 1.35, -2.1);

function latLngToVector3(lat: number, lng: number, radius: number): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  const x = -(radius * Math.sin(phi) * Math.cos(theta));
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return new THREE.Vector3(x, y, z);
}

interface QuestPinProps {
  quest: Quest;
  position: THREE.Vector3;
  isSelected: boolean;
  pinScale?: number;
  onSelect: (quest: Quest) => void;
}

function QuestPin({
  quest,
  position,
  isSelected,
  pinScale = 1,
  onSelect,
}: QuestPinProps) {
  const ringRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);
  const color = SCALE_META[quest.scale].color;

  useFrame(({ clock }) => {
    if (ringRef.current) {
      const pulse = 1 + Math.sin(clock.getElapsedTime() * 3.2) * 0.28;
      ringRef.current.scale.setScalar(isSelected ? pulse * 1.35 : pulse);
    }
  });

  const normal = useMemo(() => position.clone().normalize(), [position]);
  const quaternion = useMemo(() => {
    const q = new THREE.Quaternion();
    q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    return q;
  }, [normal]);

  return (
    <group position={position}>
      {/* Core glowing beacon */}
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          onSelect(quest);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "auto";
        }}
      >
        <sphereGeometry
          args={[(isSelected ? 0.095 : 0.07) * pinScale, 16, 16]}
        />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={isSelected || hovered ? 2.6 : 1.7}
        />
      </mesh>

      {/* Pulsing ring tangent to surface */}
      <mesh ref={ringRef} quaternion={quaternion}>
        <ringGeometry args={[0.1 * pinScale, 0.145 * pinScale, 32]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={isSelected ? 0.95 : 0.65}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Label on hover or selection */}
      {(hovered || isSelected) && (
        <Html
          center
          zIndexRange={[5, 0]}
          position={[
            normal.x * 0.25 * pinScale,
            normal.y * 0.25 * pinScale,
            normal.z * 0.25 * pinScale,
          ]}
          style={{ pointerEvents: "none" }}
        >
          <div className="max-w-[230px] rounded-xl border border-[#b0edc4]/40 bg-[#011412]/92 px-3 py-1.5 text-xs shadow-xl backdrop-blur-md">
            <div className="font-mono text-[9.5px] uppercase tracking-widest text-[#b0edc4]">
              {SCALE_META[quest.scale].label} · {quest.locationLabel.split("·").pop()?.trim()}
            </div>
            <div className="truncate font-semibold text-[#ecf7f1]">{quest.title}</div>
          </div>
        </Html>
      )}
    </group>
  );
}

interface EarthSystemProps {
  quests: Quest[];
  selectedQuestId: string | null;
  focusTarget?: MapFocusTarget | null;
  scale: ScaleLevel;
  onSelectQuest: (quest: Quest) => void;
}

function EarthSystem({
  quests,
  selectedQuestId,
  focusTarget = null,
  scale,
  onSelectQuest,
}: EarthSystemProps) {
  const earthGroupRef = useRef<THREE.Group>(null);
  const cloudsRef = useRef<THREE.Mesh>(null);

  const [earthMap, cloudsMap, specularMap] = useLoader(THREE.TextureLoader, [
    "/textures/earth.jpg",
    "/textures/earth_clouds.png",
    "/textures/earth_specular.jpg",
  ]);

  // Keep 3D globe clean (~24 representative pins: PLANETE + flagship hubs + selected/focused quest)
  const earthQuests = useMemo(() => {
    const allEarth = quests.filter((q) => q.planet === "earth");
    const chosen: Quest[] = [];
    const seen = new Set<string>();
    const add = (q: Quest) => {
      if (seen.has(q.id)) return;
      seen.add(q.id);
      chosen.push(q);
    };
    for (const q of allEarth) {
      if (
        q.scale === "PLANETE" ||
        q.id === "deule-baignable" ||
        q.id === selectedQuestId ||
        q.id === focusTarget?.questId
      ) {
        add(q);
      }
    }
    for (const q of allEarth) {
      if (chosen.length >= 24) break;
      if (q.scale === "PAYS") add(q);
    }
    return chosen;
  }, [quests, selectedQuestId, focusTarget?.questId]);

  const transientEarthQuest: Quest | null = useMemo(() => {
    if (!focusTarget || focusTarget.planet !== "earth") return null;
    if (
      focusTarget.questId &&
      earthQuests.some((q) => q.id === focusTarget.questId)
    ) {
      return null;
    }
    return {
      id: focusTarget.key,
      title: focusTarget.title,
      scale: focusTarget.scale,
      locationLabel: focusTarget.locationLabel,
      planet: "earth",
      coordinates: focusTarget.coordinates,
      sponsor: "Odyssée IA",
      isFictionalDemo: true,
      team: [],
      teamName: "",
      progress: 0,
      context: "",
      pastDecisions: [],
      baselineMetrics: {
        qualiteVie: 50,
        environnement: 50,
        budget: 50,
        inegalites: 50,
      },
    };
  }, [focusTarget, earthQuests]);

  useFrame((_, delta) => {
    // Rotate slowly only when not locking onto a focused Earth quest
    if (earthGroupRef.current) {
      const lockingFocus =
        scale === "PLANETE" && focusTarget?.planet === "earth";
      if ((scale === "PLANETE" && !lockingFocus) || scale === "ESPACE") {
        earthGroupRef.current.rotation.y += delta * 0.055;
      } else {
        earthGroupRef.current.rotation.y = THREE.MathUtils.damp(
          earthGroupRef.current.rotation.y,
          0,
          3.2,
          delta
        );
      }
    }
    if (cloudsRef.current) {
      cloudsRef.current.rotation.y += delta * 0.018;
    }
  });

  return (
    <group ref={earthGroupRef}>
      {/* Earth Sphere */}
      <mesh>
        <sphereGeometry args={[EARTH_RADIUS, 64, 64]} />
        <meshPhongMaterial
          map={earthMap}
          specularMap={specularMap}
          specular={new THREE.Color("#2a4a6b")}
          shininess={14}
        />
      </mesh>

      {/* Subtle Clouds */}
      <mesh ref={cloudsRef}>
        <sphereGeometry args={[EARTH_RADIUS + 0.025, 48, 48]} />
        <meshStandardMaterial
          map={cloudsMap}
          transparent
          opacity={0.32}
          depthWrite={false}
        />
      </mesh>

      {/* Atmospheric Rim Glow */}
      <mesh>
        <sphereGeometry args={[EARTH_RADIUS + 0.08, 48, 48]} />
        <meshBasicMaterial
          color="#38d9e8"
          transparent
          opacity={0.11}
          side={THREE.BackSide}
        />
      </mesh>

      {/* Quest Pins on Earth */}
      {earthQuests.map((quest) => {
        const pos = latLngToVector3(
          quest.coordinates.lat,
          quest.coordinates.lng,
          EARTH_RADIUS + 0.04
        );
        return (
          <QuestPin
            key={quest.id}
            quest={quest}
            position={pos}
            isSelected={
              selectedQuestId === quest.id || focusTarget?.questId === quest.id
            }
            onSelect={onSelectQuest}
          />
        );
      })}

      {transientEarthQuest && (
        <QuestPin
          quest={transientEarthQuest}
          position={latLngToVector3(
            transientEarthQuest.coordinates.lat,
            transientEarthQuest.coordinates.lng,
            EARTH_RADIUS + 0.05
          )}
          isSelected
          onSelect={() => {}}
        />
      )}
    </group>
  );
}

interface MarsAndMoonProps {
  quests: Quest[];
  selectedQuestId: string | null;
  focusTarget?: MapFocusTarget | null;
  handmadeObjects: Sketch3DObject[];
  onSelectQuest: (quest: Quest) => void;
}

function MarsAndMoon({
  quests,
  selectedQuestId,
  focusTarget = null,
  handmadeObjects,
  onSelectQuest,
}: MarsAndMoonProps) {
  const moonGroupRef = useRef<THREE.Group>(null);
  const marsGroupRef = useRef<THREE.Group>(null);

  const [moonMap, marsMap] = useLoader(THREE.TextureLoader, [
    "/textures/moon.jpg",
    "/textures/mars.jpg",
  ]);

  const moonQuests = useMemo(
    () => quests.filter((q) => q.planet === "moon"),
    [quests]
  );

  const marsQuests = useMemo(
    () => quests.filter((q) => q.planet === "mars"),
    [quests]
  );

  const marsHandmadeCount = useMemo(
    () => handmadeObjects.filter((o) => o.questId === "serre-mars").length,
    [handmadeObjects]
  );

  useFrame((_, delta) => {
    if (moonGroupRef.current) {
      moonGroupRef.current.rotation.y += delta * 0.05;
    }
    if (marsGroupRef.current) {
      marsGroupRef.current.rotation.y += delta * 0.045;
    }
  });

  return (
    <>
      {/* Subtle orbital trajectory arc from Earth to Mars */}
      <mesh rotation={[Math.PI / 2 - 0.08, 0.2, 0]} position={[4.8, 0.4, -2.0]}>
        <ringGeometry args={[6.9, 6.95, 96]} />
        <meshBasicMaterial
          color="#e8b959"
          transparent
          opacity={0.18}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Moon */}
      <group position={MOON_CENTER}>
        <group ref={moonGroupRef}>
          <mesh>
            <sphereGeometry args={[MOON_RADIUS, 36, 36]} />
            <meshStandardMaterial map={moonMap} roughness={0.92} />
          </mesh>

          {/* Subtle silver-mint atmospheric halo */}
          <mesh>
            <sphereGeometry args={[MOON_RADIUS + 0.045, 32, 32]} />
            <meshBasicMaterial
              color="#b0edc4"
              transparent
              opacity={0.09}
              side={THREE.BackSide}
            />
          </mesh>

          {/* Moon quest pins */}
          {moonQuests.map((quest) => {
            const pos = latLngToVector3(
              quest.coordinates.lat,
              quest.coordinates.lng,
              MOON_RADIUS + 0.03
            );
            return (
              <QuestPin
                key={quest.id}
                quest={quest}
                position={pos}
                pinScale={0.62}
                isSelected={
                  selectedQuestId === quest.id ||
                  focusTarget?.questId === quest.id
                }
                onSelect={onSelectQuest}
              />
            );
          })}
          {focusTarget?.planet === "moon" &&
            (!focusTarget.questId ||
              !moonQuests.some((q) => q.id === focusTarget.questId)) && (
              <QuestPin
                quest={{
                  id: focusTarget.key,
                  title: focusTarget.title,
                  scale: focusTarget.scale,
                  locationLabel: focusTarget.locationLabel,
                  planet: "moon",
                  coordinates: focusTarget.coordinates,
                  sponsor: "Odyssée IA",
                  isFictionalDemo: true,
                  team: [],
                  teamName: "",
                  progress: 0,
                  context: "",
                  pastDecisions: [],
                  baselineMetrics: {
                    qualiteVie: 50,
                    environnement: 50,
                    budget: 50,
                    inegalites: 50,
                  },
                }}
                position={latLngToVector3(
                  focusTarget.coordinates.lat,
                  focusTarget.coordinates.lng,
                  MOON_RADIUS + 0.035
                )}
                pinScale={0.68}
                isSelected
                onSelect={() => {}}
              />
            )}
        </group>

        <Html position={[0, MOON_RADIUS + 0.28, 0]} center style={{ pointerEvents: "none" }}>
          <span className="whitespace-nowrap rounded-full border border-[#b0edc4]/40 bg-[#011412]/88 px-3 py-0.5 font-mono text-[10.5px] font-semibold uppercase tracking-widest text-[#ecf7f1] shadow-lg">
            Lune · {moonQuests.length} quêtes
          </span>
        </Html>
      </group>

      {/* Mars */}
      <group position={MARS_CENTER}>
        <group ref={marsGroupRef}>
          <mesh>
            <sphereGeometry args={[MARS_RADIUS, 48, 48]} />
            <meshStandardMaterial map={marsMap} roughness={0.85} />
          </mesh>

          {/* Subtle dusty orange atmosphere */}
          <mesh>
            <sphereGeometry args={[MARS_RADIUS + 0.06, 32, 32]} />
            <meshBasicMaterial
              color="#f97316"
              transparent
              opacity={0.13}
              side={THREE.BackSide}
            />
          </mesh>

          {/* Mars quest pins */}
          {marsQuests.map((quest) => {
            const pos = latLngToVector3(
              quest.coordinates.lat,
              quest.coordinates.lng,
              MARS_RADIUS + 0.04
            );
            return (
              <QuestPin
                key={quest.id}
                quest={quest}
                position={pos}
                isSelected={
                  selectedQuestId === quest.id ||
                  focusTarget?.questId === quest.id
                }
                onSelect={onSelectQuest}
              />
            );
          })}
          {focusTarget?.planet === "mars" &&
            (!focusTarget.questId ||
              !marsQuests.some((q) => q.id === focusTarget.questId)) && (
              <QuestPin
                quest={{
                  id: focusTarget.key,
                  title: focusTarget.title,
                  scale: focusTarget.scale,
                  locationLabel: focusTarget.locationLabel,
                  planet: "mars",
                  coordinates: focusTarget.coordinates,
                  sponsor: "Odyssée IA",
                  isFictionalDemo: true,
                  team: [],
                  teamName: "",
                  progress: 0,
                  context: "",
                  pastDecisions: [],
                  baselineMetrics: {
                    qualiteVie: 50,
                    environnement: 50,
                    budget: 50,
                    inegalites: 50,
                  },
                }}
                position={latLngToVector3(
                  focusTarget.coordinates.lat,
                  focusTarget.coordinates.lng,
                  MARS_RADIUS + 0.045
                )}
                isSelected
                onSelect={() => {}}
              />
            )}

          {/* Tiny glowing dome indicator if user placed a handmade object on Mars */}
          {marsHandmadeCount > 0 && (
            <mesh position={[0.45, 0.95, 0.85]}>
              <sphereGeometry args={[0.12, 16, 16]} />
              <meshStandardMaterial
                color="#7eeaf4"
                emissive="#38d9e8"
                emissiveIntensity={1.6}
                transparent
                opacity={0.85}
              />
            </mesh>
          )}
        </group>

        <Html position={[0, MARS_RADIUS + 0.35, 0]} center style={{ pointerEvents: "none" }}>
          <div className="rounded-full border border-orange-400/50 bg-[#070e1f]/90 px-3 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-widest text-orange-300 shadow-lg">
            Mars · Jezero
          </div>
        </Html>
      </group>
    </>
  );
}

interface CameraRigProps {
  scale: ScaleLevel;
  spaceFocus: "overview" | "moon" | "mars";
  focusTarget?: MapFocusTarget | null;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}

function CameraRig({
  scale,
  spaceFocus,
  focusTarget = null,
  controlsRef,
}: CameraRigProps) {
  const isUserInteracting = useRef(false);

  const { desiredPos, desiredTarget } = useMemo(() => {
    // Lille position on Earth
    const lilleDir = latLngToVector3(50.6292, 3.0573, 1).normalize();
    if (scale === "QUARTIER") {
      return {
        desiredPos: lilleDir.clone().multiplyScalar(3.35),
        desiredTarget: lilleDir.clone().multiplyScalar(2.05),
      };
    }
    if (scale === "PAYS") {
      return {
        desiredPos: lilleDir.clone().multiplyScalar(4.8),
        desiredTarget: lilleDir.clone().multiplyScalar(0.8),
      };
    }
    if (scale === "PLANETE") {
      if (focusTarget?.planet === "earth") {
        const dir = latLngToVector3(
          focusTarget.coordinates.lat,
          focusTarget.coordinates.lng,
          1
        ).normalize();
        return {
          desiredPos: dir.clone().multiplyScalar(5.8),
          desiredTarget: new THREE.Vector3(0, 0, 0),
        };
      }
      return {
        desiredPos: new THREE.Vector3(-4.2, 2.3, 5.2),
        desiredTarget: new THREE.Vector3(0, 0, 0),
      };
    }
    // ESPACE
    if (spaceFocus === "moon") {
      return {
        desiredPos: new THREE.Vector3(
          MOON_CENTER.x - 0.55,
          MOON_CENTER.y + 0.5,
          MOON_CENTER.z + 2.35
        ),
        desiredTarget: MOON_CENTER.clone(),
      };
    }
    if (spaceFocus === "mars") {
      return {
        desiredPos: new THREE.Vector3(
          MARS_CENTER.x - 1.2,
          MARS_CENTER.y + 1.1,
          MARS_CENTER.z + 4.1
        ),
        desiredTarget: MARS_CENTER.clone(),
      };
    }
    return {
      desiredPos: new THREE.Vector3(5.2, 3.8, 12.8),
      desiredTarget: new THREE.Vector3(5.6, 0.5, -2.1),
    };
  }, [scale, spaceFocus, focusTarget]);

  useEffect(() => {
    isUserInteracting.current = false;
  }, [scale, spaceFocus, focusTarget?.nonce]);

  useFrame((state, delta) => {
    if (isUserInteracting.current) return;

    const cam = state.camera;
    cam.position.set(
      THREE.MathUtils.damp(cam.position.x, desiredPos.x, 3.4, delta),
      THREE.MathUtils.damp(cam.position.y, desiredPos.y, 3.4, delta),
      THREE.MathUtils.damp(cam.position.z, desiredPos.z, 3.4, delta)
    );

    if (controlsRef.current) {
      controlsRef.current.target.set(
        THREE.MathUtils.damp(
          controlsRef.current.target.x,
          desiredTarget.x,
          3.4,
          delta
        ),
        THREE.MathUtils.damp(
          controlsRef.current.target.y,
          desiredTarget.y,
          3.4,
          delta
        ),
        THREE.MathUtils.damp(
          controlsRef.current.target.z,
          desiredTarget.z,
          3.4,
          delta
        )
      );
      controlsRef.current.update();
    }
  });

  const zoomBounds =
    scale === "PLANETE"
      ? { min: 3.1, max: 12 }
      : spaceFocus === "moon"
      ? { min: 1.35, max: 24 }
      : spaceFocus === "mars"
      ? { min: 2.1, max: 24 }
      : { min: 3.0, max: 28 };

  return (
    <OrbitControls
      ref={controlsRef}
      enablePan={false}
      enableZoom={scale === "ESPACE" || scale === "PLANETE"}
      enableDamping
      dampingFactor={0.07}
      zoomSpeed={0.85}
      minDistance={zoomBounds.min}
      maxDistance={zoomBounds.max}
      rotateSpeed={0.55}
      onStart={() => {
        isUserInteracting.current = true;
      }}
    />
  );
}

interface WorldCanvasProps {
  quests: Quest[];
  selectedQuestId: string | null;
  focusTarget?: MapFocusTarget | null;
  scale: ScaleLevel;
  spaceFocus: "overview" | "moon" | "mars";
  handmadeObjects: Sketch3DObject[];
  onSelectQuest: (quest: Quest) => void;
}

export function WorldCanvas({
  quests,
  selectedQuestId,
  focusTarget = null,
  scale,
  spaceFocus,
  handmadeObjects,
  onSelectQuest,
}: WorldCanvasProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  return (
    <div className="h-full w-full">
      <Canvas
        camera={{ position: [-4.2, 2.3, 5.2], fov: 44 }}
        dpr={[1, 2]}
        gl={{ antialias: true }}
      >
        <color attach="background" args={["#050a16"]} />
        <ambientLight intensity={0.65} color="#dbeafe" />
        <directionalLight
          position={[12, 8, 10]}
          intensity={2.1}
          color="#fff4db"
        />
        <pointLight position={[-10, -5, -8]} intensity={0.45} color="#38d9e8" />

        <Stars
          radius={90}
          depth={45}
          count={3200}
          factor={3.6}
          saturation={0.2}
          fade
          speed={0.4}
        />

        <Suspense fallback={null}>
          <EarthSystem
            quests={quests}
            selectedQuestId={selectedQuestId}
            focusTarget={focusTarget}
            scale={scale}
            onSelectQuest={onSelectQuest}
          />
          {scale === "ESPACE" && (
            <MarsAndMoon
              quests={quests}
              selectedQuestId={selectedQuestId}
              focusTarget={focusTarget}
              handmadeObjects={handmadeObjects}
              onSelectQuest={onSelectQuest}
            />
          )}
        </Suspense>

        <CameraRig
          scale={scale}
          spaceFocus={spaceFocus}
          focusTarget={focusTarget}
          controlsRef={controlsRef}
        />
      </Canvas>
    </div>
  );
}
