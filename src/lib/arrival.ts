import { closestApproachM, distanceM, type LatLon } from './geo.ts';

export type Fix = LatLon & {
  /** How far off the phone thinks this reading could be, in metres. */
  accuracy: number;
  /** When the reading was taken (ms). */
  time: number;
};

/** near = inside the alarm distance. passing = got close, now moving away again. */
export type RingReason = 'near' | 'passing';

export type Progress = { lastFix: Fix | null; closestM: number | null };

export type Verdict = {
  /** False when the reading was too old or too vague to trust. */
  accepted: boolean;
  progress: Progress;
  distanceM: number;
  ring: RingReason | null;
};

export const emptyProgress: Progress = { lastFix: null, closestM: null };

/** The rule that decides when to wake someone. When in doubt it rings early, never late. */
export function checkArrival(
  destination: LatLon,
  radiusM: number,
  progress: Progress,
  fix: Fix,
): Verdict {
  const distance = distanceM(fix, destination);
  const { lastFix, closestM } = progress;

  const tooVague = fix.accuracy > Math.max(500, radiusM);
  const outOfOrder = lastFix !== null && fix.time <= lastFix.time;
  if (tooVague || outOfOrder) {
    return { accepted: false, progress, distanceM: distance, ring: null };
  }

  const pathM = lastFix ? closestApproachM(lastFix, fix, destination) : distance;
  const closest = Math.min(closestM ?? Infinity, pathM, distance);
  const next: Progress = { lastFix: fix, closestM: closest };

  let ring: RingReason | null = null;
  // Allow for GPS error, but not so much that a bad reading rings far too soon.
  const allowance = Math.min(fix.accuracy, radiusM / 4);
  if (distance - allowance <= radiusM) ring = 'near';
  else if (pathM <= radiusM) ring = 'passing';
  else if (closest <= radiusM * 3 && distance >= closest + Math.max(radiusM, 500)) ring = 'passing';

  return { accepted: true, progress: next, distanceM: distance, ring };
}
