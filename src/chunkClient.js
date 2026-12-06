// Main-thread side of the chunk worker: sends jobs, turns the returned arrays into meshes with the city's
// materials. If workers are unavailable (or ?worker=0), falls back to building on the main thread.
import * as THREE from "three/webgpu";
import { fetchChunkOsm } from "./osm.js";
import { buildChunkMesh } from "./chunkBuilder.js";
import ChunkWorker from "./chunkWorker.js?worker";

export function createChunkClient({ materials, claimedBuildingIds, budgetMs }) {
  const useWorker = typeof Worker !== "undefined" && new URLSearchParams(location.search).get("worker") !== "0";
  let worker = null;
  let nextId = 1;
  const jobs = new Map();

  function start() {
    worker = new ChunkWorker();
    worker.onmessage = (e) => {
      const job = jobs.get(e.data.id);
      if (!job) return;
      jobs.delete(e.data.id);
      if (e.data.ok) job.resolve(e.data);
      else job.reject(new Error(e.data.error));
    };
    worker.onerror = () => {
      // A crashed worker fails its jobs (they will be retried) and is replaced.
      for (const job of jobs.values()) job.reject(new Error("worker crashed"));
      jobs.clear();
      worker.terminate();
      start();
    };
  }
  if (useWorker) start();

  function assemble({ meshes, data }) {
    const group = new THREE.Group();
    for (const m of meshes) {
      const geo = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(m.geometry.attributes)) {
        geo.setAttribute(name, new THREE.BufferAttribute(a.array, a.itemSize, a.normalized));
      }
      if (m.geometry.index) geo.setIndex(new THREE.BufferAttribute(m.geometry.index, 1));
      for (const g of m.geometry.groups) geo.addGroup(g.start, g.count, g.materialIndex);
      geo.computeBoundingSphere();
      const mat = materials[m.material];
      let mesh;
      if (m.instanced) {
        mesh = new THREE.InstancedMesh(geo, mat, m.instanced.count);
        mesh.instanceMatrix.array.set(m.instanced.matrices);
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
      } else {
        mesh = new THREE.Mesh(geo, mat);
      }
      mesh.matrix.fromArray(m.matrix);
      mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
      mesh.castShadow = m.castShadow;
      mesh.receiveShadow = m.receiveShadow;
      mesh.renderOrder = m.renderOrder;
      mesh.frustumCulled = m.frustumCulled;
      group.add(mesh);
    }
    for (const id of data.claimedIds || []) claimedBuildingIds.add(id);
    return { group, ...data };
  }

  return {
    usesWorker: useWorker,
    async build(cx, cz) {
      if (!useWorker) {
        const osm = await fetchChunkOsm(cx, cz);
        return buildChunkMesh(osm, materials, claimedBuildingIds, budgetMs);
      }
      const id = nextId++;
      const result = await new Promise((resolve, reject) => {
        jobs.set(id, { resolve, reject });
        worker.postMessage({ type: "build", id, cx, cz });
      });
      return assemble(result);
    },
    release(ids) {
      if (useWorker && ids?.length) worker.postMessage({ type: "release", ids });
    },
  };
}
