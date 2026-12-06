// Builds city chunks off the main thread (as fjord-flight does for its cliffs): download, parse, roofs, walls,
// merging — everything heavy happens here. The main thread only wraps the finished arrays in meshes, so
// streaming the city never costs a frame.
import { buildChunkMesh, roofsReady } from "./chunkBuilder.js";
import { fetchChunkOsm } from "./osm.js";

const claimed = new Set(); // buildings shared by two chunks are built once; this worker owns the list
const materialKeys = new Proxy({}, { get: (_, key) => ({ __materialKey: String(key) }) });

function packGeometry(geo, transfer) {
  const attributes = {};
  for (const [name, attr] of Object.entries(geo.attributes)) {
    const array = attr.array.slice(); // copy: shared geometries (trees, lamps) are reused by the next chunk
    transfer.push(array.buffer);
    attributes[name] = { array, itemSize: attr.itemSize, normalized: attr.normalized };
  }
  let index = null;
  if (geo.index) {
    index = geo.index.array.slice();
    transfer.push(index.buffer);
  }
  return { attributes, index, groups: geo.groups };
}

self.onmessage = async (e) => {
  const msg = e.data;
  if (msg.type === "release") {
    for (const id of msg.ids) claimed.delete(id);
    return;
  }
  const { id, cx, cz } = msg;
  try {
    await roofsReady;
    const osm = await fetchChunkOsm(cx, cz);
    // No time slicing needed here: this thread never draws.
    const built = await buildChunkMesh(osm, materialKeys, claimed, Infinity);
    const meshes = [];
    const transfer = [];
    built.group.updateMatrixWorld(true);
    built.group.traverse((o) => {
      if (!o.isMesh) return;
      const m = {
        material: o.material.__materialKey,
        geometry: packGeometry(o.geometry, transfer),
        matrix: o.matrix.elements.slice(),
        castShadow: o.castShadow,
        receiveShadow: o.receiveShadow,
        renderOrder: o.renderOrder,
        frustumCulled: o.frustumCulled,
      };
      if (o.isInstancedMesh) {
        const inst = o.instanceMatrix.array.slice();
        transfer.push(inst.buffer);
        m.instanced = { count: o.count, matrices: inst };
      }
      meshes.push(m);
    });
    const { colliders, minimapBuildings, minimapRoads, streetLabels, trafficPaths, claimedIds } = built;
    self.postMessage({ id, ok: true, meshes, data: { colliders, minimapBuildings, minimapRoads, streetLabels, trafficPaths, claimedIds } }, transfer);
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err?.message || err) });
  }
};
