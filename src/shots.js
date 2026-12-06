// Fixed camera shots used to compare the render with reference photos (?shot=<name>&hud=0).
// heading: 0 = north, 90 = east (as in Street View). pitch in degrees, up is positive. fov is vertical.
import { latLonToXZ } from "./coords.js";

export const SHOTS = {
  grandplace: { lat: 50.63688, lon: 3.06326, h: 1.7, heading: 60, pitch: 8, fov: 62 },
  bourse: { lat: 50.6369, lon: 3.06345, h: 1.7, heading: 95, pitch: 7, fov: 62 },
  rue: { lat: 50.63718, lon: 3.06282, h: 1.7, heading: 307, pitch: 4, fov: 62 },
  voixdunord: { lat: 50.63662, lon: 3.06352, h: 1.7, heading: 128, pitch: 20, fov: 62 },
  drone: { lat: 50.6352, lon: 3.0616, h: 85, target: { lat: 50.6372, lon: 3.0638, h: 0 }, fov: 50 },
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
