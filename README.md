# Pugyo

Pick where you are going, lock your phone, and an alarm rings before you get there.
"Pugyo" is Nepali for "arrived".

**[Download for Android (APK)](https://github.com/zerotsav0311/pugyo/releases/latest/download/Pugyo.apk)**

Open the file on your phone and allow installs from unknown sources if it asks. It is about 73 MB
and runs on 64-bit phones with Android 7 or newer.

<img src="docs/poster.png" alt="Pugyo poster: pick your stop, lock your phone, and the alarm rings before your stop" width="360">

This is a first version. Try it on a short trip while you are awake before you rely on it. On
Xiaomi, Oppo, Vivo and similar phones, set the app's battery setting to "unrestricted". The iPhone
code is here too, but it has not been built or tested yet.

## Build it yourself

You need Node 22 or newer. This app cannot run in Expo Go, because following a trip with the phone
locked needs its own Android and iOS code. Build it onto a phone instead:

```bash
npm install

# Android phone plugged in with USB debugging on (needs Android Studio)
npx expo run:android --device

# iPhone plugged in (needs Xcode, a free Apple ID is enough for your own phone)
npx expo run:ios --device
```

After the first build, day-to-day changes to the TypeScript files only need `npx expo start`.
To get the finished version that runs without the computer, add `--variant release` (Android) or
`--configuration Release` (iPhone).

Other commands: `npm test` checks the arrival rules, `npm run typecheck` checks the types.

## Where things are

| File | What it does |
| --- | --- |
| `src/lib/arrival.ts` | The rule that decides when to ring |
| `src/trip.ts` | Starts, follows, saves and ends a trip |
| `src/alarm.ts` | Sound, vibration and the "location lost" warning |
| `src/screens/` | The three screens: pick a place, trip, alarm |
| `src/strings.ts` | Every word in the app, ready for translation |
| `src/theme.ts` | Colours, fonts and sizes |
| `modules/arrival-alarm/` | Android code: follows the trip while locked, rings like an alarm clock |

The `android/` and `ios/` folders are generated. Change `app.json` instead of editing them.

## When it rings

1. You are inside the distance you chose, in a straight line.
2. You jumped past the stop between two location readings.
3. You came close (within three times that distance) and are now clearly moving away.

If no usable location arrives for 5 to 10 minutes, a separate warning tells you to check where you are.

## Before you publish it

- **Place search** uses the free public Photon server (photon.komoot.io). It is meant for modest use
  and can block heavy use. With many users, run your own Photon or pay for a search service, and
  change `PHOTON_URL` in `src/lib/search.ts`.
- **Map** tiles come from OpenFreeMap, which is free but gives no guarantees. Keep the map's
  attribution button: OpenStreetMap's licence requires it.
- **Privacy policy**: both app stores ask for one. Location stays on the phone, except that searching
  sends your words and a rough position (about 10 km), and tapping the map sends the tapped spot.
- **Signing**: `npx eas-cli@latest build` makes store-ready files with your own signing key.
