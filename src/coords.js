// Local tangent-plane projection centered on Lille Grand'Place
export const ORIGIN_LAT = 50.6369;
export const ORIGIN_LON = 3.0635;

export const METERS_PER_DEG_LAT = 111320;
export const METERS_PER_DEG_LON = 111320 * Math.cos((ORIGIN_LAT * Math.PI) / 180);

export const CHUNK_SIZE = 320; // meters per chunk

export function latLonToXZ(lat, lon) {
  const x = (lon - ORIGIN_LON) * METERS_PER_DEG_LON;
  const z = -(lat - ORIGIN_LAT) * METERS_PER_DEG_LAT;
  return { x, z };
}

export function xzToLatLon(x, z) {
  const lon = ORIGIN_LON + x / METERS_PER_DEG_LON;
  const lat = ORIGIN_LAT - z / METERS_PER_DEG_LAT;
  return { lat, lon };
}

export function chunkKey(cx, cz) {
  return `${cx},${cz}`;
}

export function worldToChunk(x, z) {
  return {
    cx: Math.floor((x + CHUNK_SIZE / 2) / CHUNK_SIZE),
    cz: Math.floor((z + CHUNK_SIZE / 2) / CHUNK_SIZE),
  };
}

export function chunkBoundsLatLon(cx, cz) {
  const minX = cx * CHUNK_SIZE - CHUNK_SIZE / 2;
  const maxX = cx * CHUNK_SIZE + CHUNK_SIZE / 2;
  const minZ = cz * CHUNK_SIZE - CHUNK_SIZE / 2;
  const maxZ = cz * CHUNK_SIZE + CHUNK_SIZE / 2;

  // Note: larger Z = further South (smaller lat)
  const sw = xzToLatLon(minX, maxZ);
  const ne = xzToLatLon(maxX, minZ);
  return {
    south: sw.lat,
    west: sw.lon,
    north: ne.lat,
    east: ne.lon,
  };
}

export const LILLE_LANDMARKS = {
  grandplace: { name: "Grand'Place · Centre", lat: 50.63668, lon: 3.06342 },
  vieuxlille: { name: "Vieux-Lille · Cathédrale", lat: 50.6401, lon: 3.0623 },
  euralille: { name: "Euralille · Gare Lille-Flandres", lat: 50.6367, lon: 3.0715 },
  citadelle: { name: "Citadelle · Parc & Deûle", lat: 50.6408, lon: 3.0475 },
  beauxarts: { name: "Place de la République · Beaux-Arts", lat: 50.6311, lon: 3.0632 },
  wazemmes: { name: "Wazemmes · Marché", lat: 50.6269, lon: 3.0497 },
  vauban: { name: "Vauban · Quartier Universitaire", lat: 50.6332, lon: 3.0458 },
};
