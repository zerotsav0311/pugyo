import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '../components/Button';
import type { RingReason } from '../lib/arrival';
import { formatDistance } from '../lib/units';
import { units } from '../locale';
import { strings } from '../strings';
import { colors, fonts, space, type as text } from '../theme';
import { endTrip, keepGoing, type Trip } from '../trip';

export function AlarmScreen({ trip, reason }: { trip: Trip; reason: RingReason }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 20 },
      ]}
    >
      <View style={styles.words} accessible accessibilityRole="alert">
        <Text style={text.title}>{strings.ringTitle(reason)}</Text>
        <Text style={styles.name} numberOfLines={3} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
          {trip.destination.name}
        </Text>
        <Text style={text.title}>{strings.away(formatDistance(trip.distanceM ?? 0, units))}</Text>
      </View>
      <View style={styles.actions}>
        <Button look="black" large label={strings.stopAlarm} onPress={() => void endTrip()} style={styles.stop} />
        {reason === 'passing' && (
          <Button look="line" label={strings.notThereYet} onPress={() => void keepGoing()} />
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sign },
  content: { flexGrow: 1, paddingHorizontal: space.edge, justifyContent: 'space-between', gap: 32 },
  words: { gap: 16 },
  name: { fontFamily: fonts.heavy, fontSize: 72, lineHeight: 80, color: colors.black },
  actions: { gap: 16 },
  stop: { minHeight: 180 },
});
