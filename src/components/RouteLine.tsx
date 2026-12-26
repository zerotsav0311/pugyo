import { StyleSheet, Text, View } from 'react-native';

import { strings } from '../strings';
import { colors, type as text } from '../theme';

type Props = {
  destination: string;
  alarmLabel: string;
  /** 0 at the start of the trip, 1 when the alarm rings. Null until the first location. */
  progress: number | null;
};

/** The trip drawn like the line above a bus door: you, the alarm point, your stop. */
export function RouteLine({ destination, alarmLabel, progress }: Props) {
  const done = Math.max(0, Math.min(1, progress ?? 0));
  return (
    <View style={styles.row}>
      <View style={styles.track}>
        <View style={[styles.travelled, { flex: done }]} />
        {progress !== null && <View style={styles.you} />}
        <View style={[styles.ahead, { flex: 1 - done }]} />
        <View style={styles.alarm} />
        <View style={styles.lastBit} />
        <View style={styles.stop} />
      </View>
      <View style={styles.labels}>
        <View style={{ flex: done }} />
        {progress !== null && <Text style={[text.strong, styles.white]}>{strings.youAreHere}</Text>}
        <View style={{ flex: 1 - done }} />
        <Text style={[text.strong, styles.sign, styles.alarmLabel]}>{alarmLabel}</Text>
        <Text style={[text.strong, styles.white, styles.stopLabel]} numberOfLines={1}>
          {destination}
        </Text>
      </View>
    </View>
  );
}

const LINE = 10;
const STEP = 58;

const styles = StyleSheet.create({
  row: { flex: 1, minHeight: 190, flexDirection: 'row', gap: 16 },
  track: { width: 32, alignItems: 'center' },
  travelled: { width: LINE, backgroundColor: '#5E5E5E' },
  ahead: { width: LINE, backgroundColor: colors.sign },
  you: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 6,
    borderColor: colors.white,
    backgroundColor: colors.you,
  },
  alarm: { width: 32, height: LINE, backgroundColor: colors.sign },
  lastBit: { width: LINE, height: STEP - 28, backgroundColor: colors.sign },
  stop: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 8,
    borderColor: colors.sign,
    backgroundColor: colors.black,
  },
  labels: { flex: 1 },
  alarmLabel: { height: 28 + LINE / 2, marginBottom: STEP - 28 - 14 - LINE / 2 + 9 },
  stopLabel: { height: 28 },
  white: { color: colors.white },
  sign: { color: colors.sign },
});
