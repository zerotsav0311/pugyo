import { NativeModule, requireOptionalNativeModule } from 'expo';

import type { Fix } from '../../src/lib/arrival';

/** Android only: follows the trip in the background and rings like an alarm clock. */
declare class ArrivalAlarmModule extends NativeModule<{ onFix: (fix: Fix) => void }> {
  /** Starts sending onFix events, also with the phone locked, until unfollow(). */
  follow(title: string, body: string, channelName: string): void;
  unfollow(): void;
  /** Where the phone is now, or null if that cannot be found out. */
  locate(): Promise<Fix | null>;
  /** Loops the alarm. With a title it also puts a full-screen notice on the lock screen. */
  start(title: string | null, body: string | null, channelName: string): void;
  stop(): void;
}

export default requireOptionalNativeModule<ArrivalAlarmModule>('ArrivalAlarm');
