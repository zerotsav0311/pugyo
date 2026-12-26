import type { LatLon } from './geo';

export type Place = LatLon & { id: string; name: string; detail: string };

/**
 * Place search over OpenStreetMap, worldwide and in any script, through Photon.
 * This is a free public server: fine while the app is small, but with many users
 * you should run your own (github.com/komoot/photon) and change this one line.
 */
const PHOTON_URL = 'https://photon.komoot.io';

type PhotonFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: Record<string, string | number | undefined>;
};

export async function searchPlaces(
  query: string,
  near: LatLon | null,
  languages: string,
  signal?: AbortSignal,
): Promise<Place[]> {
  let url = `${PHOTON_URL}/api?q=${encodeURIComponent(query)}&limit=8`;
  // Roughly 10 km precision is plenty to prefer nearby results, and keeps the exact position private.
  if (near) url += `&lat=${near.lat.toFixed(1)}&lon=${near.lon.toFixed(1)}&zoom=8`;
  return parsePlaces(await getJson(url, languages, signal));
}

/** Finds a name for a spot tapped on the map. Returns null when nothing is known there. */
export async function nameOfSpot(
  spot: LatLon,
  languages: string,
  signal?: AbortSignal,
): Promise<Pick<Place, 'name' | 'detail'> | null> {
  const url = `${PHOTON_URL}/reverse?lat=${spot.lat}&lon=${spot.lon}&limit=1`;
  return parsePlaces(await getJson(url, languages, signal))[0] ?? null;
}

async function getJson(url: string, languages: string, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(url, { signal, headers: { 'Accept-Language': languages } });
  if (!response.ok) throw new Error(`Place search failed (${response.status})`);
  return response.json();
}

export function parsePlaces(json: unknown): Place[] {
  const features = (json as { features?: PhotonFeature[] })?.features ?? [];
  const seen = new Set<string>();
  const places: Place[] = [];
  features.forEach((feature, index) => {
    const [lon, lat] = feature.geometry?.coordinates ?? [];
    const p = feature.properties ?? {};
    if (typeof lat !== 'number' || typeof lon !== 'number') return;

    const text = (key: string) => (p[key] === undefined ? '' : String(p[key]));
    const street = [text('street'), text('housenumber')].filter(Boolean).join(' ');
    const area = ['district', 'city', 'county', 'state', 'country'].map(text);
    const name = text('name') || street || area.find(Boolean);
    if (!name) return;

    const detail = [...new Set([street, ...area])].filter((part) => part && part !== name).join(', ');
    if (seen.has(`${name}|${detail}`)) return;
    seen.add(`${name}|${detail}`);
    places.push({ id: `${text('osm_type')}${text('osm_id')}-${index}`, name, detail, lat, lon });
  });
  return places;
}
