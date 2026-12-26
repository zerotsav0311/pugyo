import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Notifications from 'expo-notifications';
import { Platform, Vibration } from 'react-native';

import ArrivalAlarm from '../modules/arrival-alarm';
import { strings } from './strings';

const LOST_ID = 'location-lost';
const LOST_CHANNEL = 'location-lost';
const LOST_AFTER_S = 5 * 60;
/** iOS cuts notification sounds off, so several are lined up in case the main sound is blocked. */
const IOS_REPEATS = Array.from({ length: 10 }, (_, i) => i * 8 + 1);

let iosPlayer: AudioPlayer | null = null;

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    // With the app open on iOS, the alarm screen and its sound already cover the arrival notice.
    const quiet = notification.request.identifier.startsWith('arrival-');
    return {
      shouldShowBanner: !quiet,
      shouldShowList: true,
      shouldPlaySound: !quiet,
      shouldSetBadge: false,
    };
  },
});

export async function prepareNotifications(): Promise<void> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(LOST_CHANNEL, {
      name: strings.lostChannel,
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 600, 300, 600, 300, 600],
      audioAttributes: { usage: Notifications.AndroidAudioUsage.ALARM },
    });
  }
  await Notifications.requestPermissionsAsync();
}

/** Rings until stopAlarm() is called, even with the phone locked or on silent. */
export async function startAlarm(title: string, body: string): Promise<void> {
  if (Platform.OS === 'android') {
    ArrivalAlarm?.start(title, body, strings.alarmChannel);
    return;
  }
  await Promise.all(
    IOS_REPEATS.map((seconds, i) =>
      Notifications.scheduleNotificationAsync({
        identifier: `arrival-${i}`,
        content: { title, body, sound: 'arrival_alarm.wav' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds },
      }),
    ),
  ).catch(() => {});
  await playOnIos();
}

export async function testAlarm(): Promise<void> {
  if (Platform.OS === 'android') ArrivalAlarm?.start(null, null, strings.alarmChannel);
  else await playOnIos();
}

export async function stopAlarm(): Promise<void> {
  if (Platform.OS === 'android') {
    ArrivalAlarm?.stop();
    return;
  }
  Vibration.cancel();
  iosPlayer?.remove();
  iosPlayer = null;
  await Promise.all(
    IOS_REPEATS.flatMap((_, i) => [
      Notifications.cancelScheduledNotificationAsync(`arrival-${i}`),
      Notifications.dismissNotificationAsync(`arrival-${i}`),
    ]),
  ).catch(() => {});
}

async function playOnIos(): Promise<void> {
  if (iosPlayer) return;
  iosPlayer = createAudioPlayer(require('../assets/arrival_alarm.wav'));
  const player = iosPlayer;
  // Mixing with other audio is what lets iOS start the sound while the app is in the background.
  await setAudioModeAsync({
    playsInSilentMode: true,
    shouldPlayInBackground: true,
    interruptionMode: 'mixWithOthers',
  });
  if (iosPlayer !== player) return; // stopped in the meantime
  player.loop = true;
  player.volume = 1;
  player.play();
  Vibration.vibrate([0, 800, 400], true);
}

/**
 * A safety net. Every good location reading pushes this warning 5 minutes further away, so it only
 * appears when readings stop: GPS lost, location switched off, or the phone closed the app.
 */
export async function postponeLostWarning(placeName: string): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    identifier: LOST_ID,
    content: { title: strings.lostTitle, body: strings.lostBody(placeName), sound: 'default' },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: LOST_AFTER_S,
      channelId: LOST_CHANNEL,
    },
  });
}

export async function cancelLostWarning(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(LOST_ID);
  await Notifications.dismissNotificationAsync(LOST_ID);
}
