export type LatLon = { lat: number; lon: number };

const EARTH_RADIUS_M = 6_371_008.8;
const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Wraps a longitude into -180..180, so trips across the Pacific date line work. */
export const wrapLon = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;

/** Straight-line ("as the crow flies") distance in metres, anywhere on Earth. */
export function distanceM(a: LatLon, b: LatLon): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * How close the straight path from `a` to `b` came to `target`, in metres.
 * A fast bus can jump right over the alarm circle between two GPS readings;
 * checking the path between them catches that.
 */
export function closestApproachM(a: LatLon, b: LatLon, target: LatLon): number {
  // Flat map centred on the target. Accurate near the target, which is where it matters.
  const flat = (p: LatLon) => ({
    x: rad(wrapLon(p.lon - target.lon)) * Math.cos(rad(target.lat)) * EARTH_RADIUS_M,
    y: rad(p.lat - target.lat) * EARTH_RADIUS_M,
  });
  const p = flat(a);
  const q = flat(b);
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, -(p.x * dx + p.y * dy) / lengthSq));
  return Math.hypot(p.x + t * dx, p.y + t * dy);
}

/** A ring of [lon, lat] points around a centre, for drawing the alarm zone on the map. */
export function circle(center: LatLon, radiusM: number, points = 64): [number, number][] {
  const d = radiusM / EARTH_RADIUS_M;
  const lat1 = rad(center.lat);
  return Array.from({ length: points + 1 }, (_, i) => {
    const bearing = (2 * Math.PI * (i % points)) / points;
    const lat2 = Math.asin(
      Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(bearing),
    );
    const dLon = Math.atan2(
      Math.sin(bearing) * Math.sin(d) * Math.cos(lat1),
      Math.cos(d) - Math.sin(lat1) * Math.sin(lat2),
    );
    // Not wrapped: a ring crossing the date line must stay continuous to draw correctly.
    return [center.lon + deg(dLon), deg(lat2)];
  });
}
