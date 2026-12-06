// Fixed camera shots used to compare the render with reference photos (?shot=<name>&hud=0).
// heading: 0 = north, 90 = east (as in Street View). pitch in degrees, up is positive. fov is vertical.
import { latLonToXZ } from "./coords.js";

export const SHOTS = {
  grandplace: { lat: 50.636700, lon: 3.063123, h: 13.8, heading: 55, pitch: 0, fov: 55 },
  bourse: { lat: 50.637035, lon: 3.063610, h: 2.2, heading: 102, pitch: 16, fov: 53 },
  voixdunord: { lat: 50.636800, lon: 3.063700, h: 1.7, heading: 141, pitch: 21, fov: 49 },
  rue: { lat: 50.637500, lon: 3.063300, h: 1.7, heading: 22, pitch: 36, fov: 57 },
  drone: { lat: 50.637282, lon: 3.062326, h: 65, target: { lat: 50.63668, lon: 3.06367, h: 3 }, fov: 42 },
  colonne: { lat: 50.637447, lon: 3.062868, h: 1.7, heading: 146, pitch: 4, fov: 18 },
};

export function shotCamera(shot) {
  const eye = latLonToXZ(shot.lat, shot.lon);
  let look;
  if (shot.target) {
    const t = latLonToXZ(shot.target.lat, shot.target.lon);
    look = { x: t.x, y: shot.target.h, z: t.z };
  } else {
    const h = (shot.heading * Math.PI) / 180;
    const p = (shot.pitch * Math.PI) / 180;
    look = {
      x: eye.x + Math.sin(h) * Math.cos(p) * 50,
      y: shot.h + Math.sin(p) * 50,
      z: eye.z - Math.cos(h) * Math.cos(p) * 50,
    };
  }
  return { eye: { x: eye.x, y: shot.h, z: eye.z }, look, fov: shot.fov };
}
