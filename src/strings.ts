import type { RingReason } from './lib/arrival';

/** Every word the app shows lives here, so translating it later means translating one file. */
export const strings = {
  appName: 'Pugyo',

  pickTitle: 'Where are you going?',
  searchPlaceholder: 'Stop, town or address',
  clearSearch: 'Clear search',
  searching: 'Searching',
  noResults: 'No places found. Check the spelling, or tap the place on the map.',
  searchFailed: 'Search needs the internet. Check your connection and try again.',
  retry: 'Try again',
  mapHint: 'Or tap the place on the map',
  mapLabel: 'Map. Tap a place to choose it.',
  showMyLocation: 'Show where I am',
  pinnedPlace: 'Pinned place',

  away: (distance: string) => `${distance} away`,
  wakeMe: 'Ring the alarm when I am this close',
  before: (distance: string) => `${distance} before`,
  tooClose: 'You are already this close. Choose a shorter distance.',
  alreadyThere: 'You are already almost there.',
  start: 'Start trip',
  starting: 'Finding you',
  changePlace: 'Change',
  testAlarm: 'Hear the alarm',
  stopTest: 'Stop the sound',

  headingTo: 'Going to',
  toGo: 'to go',
  locating: 'Finding you',
  youAreHere: 'You are here',
  alarmRingsHere: (distance: string) => `Alarm rings ${distance} before`,
  lockHint: 'You can lock your phone now. Do not swipe the app closed.',
  signalGood: 'Location is working',
  signalLost: (minutes: number) =>
    `No location for ${minutes} min. Check where you are.`,
  signalWaiting: 'Waiting for your location',
  stopTrip: 'End trip',
  stopTripQuestion: 'End this trip?',
  stopTripDetail: 'The alarm will not ring.',
  keepGoing: 'Keep going',

  ringTitle: (reason: RingReason) =>
    reason === 'near' ? 'Almost there' : 'You may be passing your stop',
  ringBody: (name: string, distance: string) => `${name} is ${distance} away.`,
  stopAlarm: 'Stop alarm',
  notThereYet: 'Not there yet, keep going',

  serviceTitle: (name: string) => `Going to ${name}`,
  serviceBody: (distance: string) => `The alarm will ring ${distance} before.`,
  lostTitle: 'Your location was lost',
  lostBody: (name: string) =>
    `Check where you are. The alarm for ${name} may not ring until your location is back.`,
  tripChannel: 'Trip in progress',
  alarmChannel: 'Arrival alarm',
  lostChannel: 'Location lost warning',

  problems: {
    denied: {
      title: 'Location is turned off for Pugyo',
      body: 'Without it the alarm cannot know when you arrive. Allow location in Settings.',
    },
    approximate: {
      title: 'Precise location is needed',
      body: 'Approximate location can be off by several kilometres. Turn on precise location in Settings.',
    },
    servicesOff: {
      title: 'Your phone’s location is off',
      body: 'Turn on location (GPS), then try again.',
    },
    notFound: {
      title: 'Could not find where you are',
      body: 'Try again near a window or outside. You can still choose a place and start the trip.',
    },
    failed: {
      title: 'The trip did not start',
      body: 'Check that location is on, then try again.',
    },
  },
  openSettings: 'Open settings',
  cancel: 'Cancel',
  ok: 'OK',
};
