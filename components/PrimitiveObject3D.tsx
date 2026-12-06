"use client";

import React, { useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { Primitive3D, Sketch3DObject } from "@/lib/types";

function PrimitiveMesh({ prim }: { prim: Primitive3D }) {
  const rotation: [number, number, number] = prim.rotation ?? [0, 0, 0];
  const transparent = prim.opacity !== undefined && prim.opacity < 1;

  return (
    <mesh position={prim.position} rotation={rotation} scale={prim.scale}>
      {prim.type === "box" && <boxGeometry args={[1, 1, 1]} />}
      {prim.type === "sphere" && <sphereGeometry args={[0.5, 28, 28]} />}
      {prim.type === "cylinder" && <cylinderGeometry args={[0.5, 0.5, 1, 28]} />}
      {prim.type === "cone" && <coneGeometry args={[0.5, 1, 24]} />}
      <meshStandardMaterial
        color={prim.color}
        transparent={transparent}
        opacity={prim.opacity ?? 1}
        metalness={prim.metalness ?? 0.25}
        roughness={prim.roughness ?? 0.55}
      />
    </mesh>
  );
}

function SpinningObject({
  object,
  landing,
}: {
  object: Sketch3DObject;
  landing: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const startY = useRef(landing ? 3.5 : 0);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    groupRef.current.rotation.y += delta * 0.45;
    if (landing) {
      startY.current = THREE.MathUtils.damp(startY.current, 0, 4.5, delta);
      groupRef.current.position.y = startY.current;
    } else {
      groupRef.current.position.y = 0;
    }
  });

  return (
    <group ref={groupRef}>
      {object.primitives.map((prim, idx) => (
        <PrimitiveMesh key={idx} prim={prim} />
      ))}
    </group>
  );
}

interface PrimitiveObject3DProps {
  object: Sketch3DObject;
  planet?: "earth" | "moon" | "mars";
  landing?: boolean;
  heightClass?: string;
}

export function PrimitiveObject3D({
  object,
  planet = "mars",
  landing = false,
  heightClass = "h-72",
}: PrimitiveObject3DProps) {
  const groundColor =
    planet === "mars" ? "#7c2d12" : planet === "moon" ? "#3f4652" : "#0f3d5e";
  const ringColor =
    planet === "mars" ? "#f97316" : planet === "moon" ? "#b0edc4" : "#38d9e8";

  return (
    <div
      className={`${heightClass} w-full overflow-hidden rounded-2xl border border-amber-300/25 bg-[#060c1b]`}
    >
      <Canvas camera={{ position: [4.2, 3.2, 4.8], fov: 42 }} dpr={[1, 2]}>
        <color attach="background" args={["#060c1b"]} />
        <ambientLight intensity={0.75} />
        <directionalLight position={[6, 9, 6]} intensity={1.9} color="#fff5e0" />
        <pointLight position={[-5, 4, -5]} intensity={0.6} color="#38d9e8" />

        {/* Surface pad representing Mars or Earth map */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
          <circleGeometry args={[3.4, 48]} />
          <meshStandardMaterial color={groundColor} roughness={0.92} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
          <ringGeometry args={[3.15, 3.3, 64]} />
          <meshBasicMaterial color={ringColor} transparent opacity={0.55} />
        </mesh>

        <SpinningObject object={object} landing={landing} />
        <OrbitControls enablePan={false} minDistance={3.2} maxDistance={8.5} />
      </Canvas>
    </div>
  );
}
