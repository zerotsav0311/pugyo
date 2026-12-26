import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '../components/Button';
import { RouteLine } from '../components/RouteLine';
import { formatDistance, splitDistance } from '../lib/units';
import { units } from '../locale';
import { strings } from '../strings';
import { colors, fonts, space, type as text } from '../theme';
import { endTrip, type Trip } from '../trip';

export function TripScreen({ trip }: { trip: Trip }) {
  const insets = useSafeAreaInsets();
  const { destination, distanceM, startDistanceM, radiusM } = trip;
  const distance = distanceM === null ? null : splitDistance(distanceM, units);

  const untilAlarm = (startDistanceM ?? 0) - radiusM;
  const progress =
    distanceM === null ? null : untilAlarm <= 0 ? 1 : ((startDistanceM ?? 0) - distanceM) / untilAlarm;

  const confirmEnd = () =>
    Alert.alert(strings.stopTripQuestion, strings.stopTripDetail, [
      { text: strings.keepGoing, style: 'cancel' },
      { text: strings.stopTrip, style: 'destructive', onPress: () => void endTrip() },
    ]);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 16 },
      ]}
    >
      <View>
        <Text style={[text.body, styles.pale]}>{strings.headingTo}</Text>
        <Text style={[text.title, styles.white]} numberOfLines={2} accessibilityRole="header">
          {destination.name}
        </Text>
      </View>

      {distance ? (
        <View
          accessible
          accessibilityLabel={`${distance.value} ${distance.unit} ${strings.toGo}`}
        >
          <Text style={styles.number} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1}>
            {distance.value}
            <Text style={styles.unit}> {distance.unit}</Text>
          </Text>
          <Text style={[text.heading, styles.white]}>{strings.toGo}</Text>
        </View>
      ) : (
        <Text style={[text.title, { color: colors.sign }]}>{strings.locating}</Text>
      )}

      <RouteLine
        destination={destination.name}
        alarmLabel={strings.alarmRingsHere(formatDistance(radiusM, units))}
        progress={progress}
      />

      <Signal lastFixAt={trip.progress.lastFix?.time ?? null} />
      <Text style={[text.body, styles.pale]}>{strings.lockHint}</Text>
      <Button look="lineOnBlack" label={strings.stopTrip} onPress={confirmEnd} />
    </ScrollView>
  );
}

function Signal({ lastFixAt }: { lastFixAt: number | null }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, []);

  const minutes = lastFixAt === null ? 0 : Math.floor((now - lastFixAt) / 60_000);
  const lost = minutes >= 2;
  const message =
    lastFixAt === null
      ? strings.signalWaiting
      : lost
        ? strings.signalLost(minutes)
        : strings.signalGood;

  return (
    <View style={[styles.signal, lost && styles.signalLost]} accessibilityLiveRegion="polite">
      <Text style={[text.strong, { color: lost ? colors.black : colors.white }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.black },
  content: { flexGrow: 1, paddingHorizontal: space.edge, gap: 20 },
  white: { color: colors.white },
  pale: { color: colors.paleGrey },
  number: { fontFamily: fonts.heavy, fontSize: 124, lineHeight: 132, color: colors.sign },
  unit: { fontSize: 56 },
  signal: { borderRadius: 14 },
  signalLost: { backgroundColor: colors.sign, padding: 16 },
});
