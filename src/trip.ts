import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import {
  cancelLostWarning,
  postponeLostWarning,
  prepareNotifications,
  startAlarm,
  stopAlarm,
} from './alarm';
import ArrivalAlarm from '../modules/arrival-alarm';
import { checkArrival, emptyProgress, type Fix, type Progress, type RingReason } from './lib/arrival';
import type { LatLon } from './lib/geo';
import { formatDistance } from './lib/units';
import { units } from './locale';
import { strings } from './strings';

export type Destination = LatLon & { name: string; detail: string };

export type Trip = {
  destination: Destination;
  radiusM: number;
  startedAt: number;
  startDistanceM: number | null;
  distanceM: number | null;
  progress: Progress;
  ringing: RingReason | null;
};

export type StartProblem = keyof typeof strings.problems;

const TASK = 'follow-trip';
const STORAGE_KEY = 'trip';

// ---- State -----------------------------------------------------------------------------------
// The trip is kept on disk as well as in memory: the phone may close the app during a long trip.

let trip: Trip | null = null;
let loaded = false;
const listeners = new Set<() => void>();

async function setTrip(next: Trip | null): Promise<void> {
  trip = next;
  listeners.forEach((notify) => notify());
  if (next) await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  else await AsyncStorage.removeItem(STORAGE_KEY);
}

async function load(): Promise<void> {
  if (loaded) return;
  const saved = await AsyncStorage.getItem(STORAGE_KEY).catch(() => null);
  try {
    trip = saved ? (JSON.parse(saved) as Trip) : null;
  } catch {
    trip = null;
  }
  loaded = true;
  listeners.forEach((notify) => notify());
}

export function useTrip(): Trip | null {
  return useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => trip,
  );
}

// Location readings and button presses are handled strictly one at a time, so that ending a trip
// can never race with a reading that is about to ring the alarm.
let queue: Promise<unknown> = Promise.resolve();
function inOrder<T>(work: () => Promise<T>): Promise<T> {
  const result = queue.then(work);
  queue = result.catch(() => {});
  return result;
}

// ---- Following the trip ----------------------------------------------------------------------

let lostWarningSetAt = 0;

async function handleFix(fix: Fix): Promise<void> {
  if (!trip || trip.ringing) return;
  // Phones often hand out an old remembered position first.
  if (fix.time < trip.startedAt - 30_000) return;

  const verdict = checkArrival(trip.destination, trip.radiusM, trip.progress, fix);
  if (!verdict.accepted) return;

  const { distanceM, progress, ring } = verdict;
  const next: Trip = {
    ...trip,
    distanceM,
    progress,
    startDistanceM: Math.max(trip.startDistanceM ?? 0, distanceM),
    ringing: ring,
  };

  if (ring) {
    // Sound first. Nothing else is allowed to get in its way.
    const ringing = startAlarm(
      strings.ringTitle(ring),
      strings.ringBody(trip.destination.name, formatDistance(distanceM, units)),
    );
    await Promise.allSettled([ringing, setTrip(next), cancelLostWarning()]);
    return;
  }

  await setTrip(next);
  if (Date.now() - lostWarningSetAt > 60_000) {
    lostWarningSetAt = Date.now();
    await postponeLostWarning(trip.destination.name).catch(() => {});
  }
}

// Android readings come from our own service (modules/arrival-alarm), straight and without delay.
ArrivalAlarm?.addListener('onFix', (fix) => {
  void inOrder(async () => {
    await load();
    await handleFix(fix);
  });
});

// iOS readings come through expo-location, which also wakes the app when it was asleep.
TaskManager.defineTask<{ locations?: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error) return;
  await inOrder(async () => {
    await load();
    if (!trip) {
      await stopFollowing();
      return;
    }
    for (const { coords, timestamp } of data?.locations ?? []) {
      await handleFix({
        lat: coords.latitude,
        lon: coords.longitude,
        accuracy: coords.accuracy ?? 100,
        time: timestamp,
      });
    }
  });
});

async function follow(current: Trip): Promise<void> {
  if (Platform.OS === 'android') {
    if (!ArrivalAlarm) throw new Error('The Android part is missing. Build the app; Expo Go cannot run it.');
    ArrivalAlarm.follow(
      strings.serviceTitle(current.destination.name),
      strings.serviceBody(formatDistance(current.radiusM, units)),
      strings.tripChannel,
    );
    return;
  }
  await Location.startLocationUpdatesAsync(TASK, {
    accuracy: Location.Accuracy.High,
    distanceInterval: 0,
    // Keep going with the screen off, and never let iOS decide on its own that the trip is over.
    activityType: Location.ActivityType.OtherNavigation,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
  });
}

async function stopFollowing(): Promise<void> {
  if (Platform.OS === 'android') ArrivalAlarm?.unfollow();
  else if (await Location.hasStartedLocationUpdatesAsync(TASK)) {
    await Location.stopLocationUpdatesAsync(TASK);
  }
}

// ---- What the screens call -------------------------------------------------------------------

/** Called once when the app opens. Picks a running trip back up if the phone had closed the app. */
export function restoreTrip(): Promise<void> {
  return inOrder(async () => {
    await load();
    if (!trip) return;
    if (trip.ringing) {
      await startAlarm(
        strings.ringTitle(trip.ringing),
        strings.ringBody(trip.destination.name, formatDistance(trip.distanceM ?? 0, units)),
      );
    } else {
      await follow(trip).catch(() => {});
    }
  });
}

/** Where the phone is right now, or null. Needs location permission. */
export async function locate(): Promise<LatLon | null> {
  if (Platform.OS === 'android') return (await ArrivalAlarm?.locate()) ?? null;
  const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return { lat: coords.latitude, lon: coords.longitude };
}

/** Starts a trip, or says why it could not start. */
export async function startTrip(
  destination: Destination,
  radiusM: number,
): Promise<StartProblem | null> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) return 'denied';
  const approximate =
    Platform.OS === 'android'
      ? permission.android?.accuracy === 'coarse'
      : permission.ios?.accuracy === 'reduced';
  if (approximate) return 'approximate';

  if (!(await Location.hasServicesEnabledAsync())) {
    // On Android this shows the system's own "turn on location" pop-up.
    if (Platform.OS === 'android') await Location.enableNetworkProviderAsync().catch(() => {});
    if (!(await Location.hasServicesEnabledAsync())) return 'servicesOff';
  }

  // The alarm still sounds without notifications, so a "no" here does not stop the trip.
  await prepareNotifications().catch(() => {});

  return inOrder(async () => {
    const next: Trip = {
      destination,
      radiusM,
      startedAt: Date.now(),
      startDistanceM: null,
      distanceM: null,
      progress: emptyProgress,
      ringing: null,
    };
    try {
      await stopAlarm();
      await setTrip(next);
      await follow(next);
    } catch (error) {
      console.warn('Could not start the trip', error);
      await setTrip(null);
      return 'failed';
    }
    lostWarningSetAt = Date.now();
    await postponeLostWarning(destination.name).catch(() => {});
    return null;
  });
}

/** Silences the alarm if it is ringing, and ends the trip. */
export function endTrip(): Promise<void> {
  void stopAlarm(); // straight away, without waiting in line
  return inOrder(async () => {
    await stopAlarm();
    await setTrip(null);
    await Promise.allSettled([stopFollowing(), cancelLostWarning()]);
  });
}

/** After a "you may be passing" alarm that came too early: silence it and keep watching. */
export function keepGoing(): Promise<void> {
  void stopAlarm();
  return inOrder(async () => {
    await stopAlarm();
    if (!trip) return;
    // Forget how close we got, so the same detour does not ring twice.
    await setTrip({ ...trip, ringing: null, progress: { ...trip.progress, closestM: null } });
    lostWarningSetAt = 0;
  });
}
