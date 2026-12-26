import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkArrival, emptyProgress, type Fix, type RingReason } from '../src/lib/arrival.ts';
import { circle, closestApproachM, distanceM, type LatLon } from '../src/lib/geo.ts';
import { parsePlaces } from '../src/lib/search.ts';
import { formatDistance } from '../src/lib/units.ts';

const kathmandu = { lat: 27.7172, lon: 85.324 };
const pokhara = { lat: 28.2096, lon: 83.9856 };

/** Drives a straight line, one reading every `stepM`, and reports the first alarm. */
function drive(from: LatLon, to: LatLon, target: LatLon, radiusM: number, stepM: number, accuracy = 10) {
  let progress = emptyProgress;
  const dLon = ((to.lon - from.lon + 540) % 360) - 180;
  const steps = Math.ceil(distanceM(from, to) / stepM);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const fix: Fix = {
      lat: from.lat + (to.lat - from.lat) * t,
      lon: from.lon + dLon * t,
      accuracy,
      time: i * 5000,
    };
    const verdict = checkArrival(target, radiusM, progress, fix);
    progress = verdict.progress;
    if (verdict.ring) return { ring: verdict.ring as RingReason, at: verdict.distanceM };
  }
  return null;
}

test('distances are right around the world', () => {
  assert.ok(Math.abs(distanceM(kathmandu, pokhara) - 142_600) < 1500);
  const london = { lat: 51.5074, lon: -0.1278 };
  const sydney = { lat: -33.8688, lon: 151.2093 };
  assert.ok(Math.abs(distanceM(london, sydney) - 16_994_000) < 20_000);
  assert.ok(distanceM({ lat: 0, lon: 179.99 }, { lat: 0, lon: -179.99 }) < 2300);
});

test('rings once, just inside the chosen distance', () => {
  for (const radius of [500, 1000, 2000, 5000, 10000]) {
    const result = drive(kathmandu, pokhara, pokhara, radius, 80);
    assert.equal(result?.ring, 'near');
    assert.ok(result.at <= radius + 10 && result.at > radius - 100, `${radius}: ${result.at}`);
  }
});

test('works across the date line and near the poles', () => {
  const taveuni = { lat: -16.85, lon: -179.98 };
  assert.equal(drive({ lat: -16.85, lon: 179.8 }, taveuni, taveuni, 1000, 80)?.ring, 'near');
  const longyearbyen = { lat: 78.2232, lon: 15.6267 };
  assert.equal(drive({ lat: 78.2, lon: 15.2 }, longyearbyen, longyearbyen, 1000, 80)?.ring, 'near');
});

test('rings when readings jump right over the stop', () => {
  const past = { lat: pokhara.lat, lon: pokhara.lon - 0.2 };
  const before = { lat: pokhara.lat, lon: pokhara.lon + 0.21 };
  assert.equal(drive(before, past, pokhara, 500, 100_000)?.ring, 'passing');
});

test('rings when the road goes near the stop but never enters the circle', () => {
  const from = { lat: pokhara.lat + 0.01, lon: pokhara.lon + 0.2 }; // passes 1.1 km north
  const to = { lat: pokhara.lat + 0.01, lon: pokhara.lon - 0.2 };
  assert.equal(drive(from, to, pokhara, 500, 80)?.ring, 'passing');
});

test('stays silent when travelling far from the stop', () => {
  assert.equal(drive(kathmandu, { lat: 27.7, lon: 83.4 }, pokhara, 1000, 80), null);
});

test('ignores vague and out-of-order readings', () => {
  const vague = checkArrival(pokhara, 1000, emptyProgress, { ...pokhara, accuracy: 3000, time: 1 });
  assert.deepEqual([vague.accepted, vague.ring], [false, null]);
  const lastFix = { ...kathmandu, accuracy: 10, time: 100 };
  const late = checkArrival(pokhara, 1000, { lastFix, closestM: null }, { ...pokhara, accuracy: 10, time: 50 });
  assert.equal(late.accepted, false);
});

test('path check and map circle agree with plain distance', () => {
  assert.ok(Math.abs(closestApproachM(pokhara, pokhara, { lat: 28.2186, lon: 83.9856 }) - 1000) < 5);
  for (const [lon, lat] of circle(pokhara, 2000)) {
    assert.ok(Math.abs(distanceM({ lat, lon }, pokhara) - 2000) < 1);
  }
});

test('reads place search results, in any script', () => {
  const places = parsePlaces({
    features: [
      { geometry: { coordinates: [83.98, 28.2] }, properties: { osm_type: 'N', osm_id: 1, name: 'पोखरा', state: 'गण्डकी', country: 'नेपाल' } },
      { geometry: { coordinates: [83.99, 28.3] }, properties: { osm_type: 'N', osm_id: 2, name: 'पोखरा', state: 'गण्डकी', country: 'नेपाल' } },
      { geometry: { coordinates: [13.4, 52.5] }, properties: { street: 'Unter den Linden', housenumber: '2', city: 'Berlin' } },
      { geometry: {}, properties: { name: 'broken' } },
    ],
  });
  assert.deepEqual(places.map((p) => [p.name, p.detail]), [
    ['पोखरा', 'गण्डकी, नेपाल'],
    ['Unter den Linden 2', 'Berlin'],
  ]);
  assert.deepEqual(parsePlaces(null), []);
});

test('formats distances for people', () => {
  assert.equal(formatDistance(843, 'metric'), '840 m');
  assert.equal(formatDistance(999, 'metric'), '1 km');
  assert.equal(formatDistance(12_440, 'metric'), '12.4 km');
  assert.equal(formatDistance(1609.344, 'imperial'), '1 mi');
});
