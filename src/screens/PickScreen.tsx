import * as Location from 'expo-location';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { stopAlarm, testAlarm } from '../alarm';
import { Button } from '../components/Button';
import { PlaceMap } from '../components/PlaceMap';
import { distanceM, type LatLon } from '../lib/geo';
import { nameOfSpot, searchPlaces, type Place } from '../lib/search';
import { alarmDistances, formatDistance } from '../lib/units';
import { languages, units } from '../locale';
import { strings } from '../strings';
import { colors, space, type as text } from '../theme';
import { locate, startTrip, type Destination, type StartProblem } from '../trip';

type Search = { state: 'idle' | 'loading' | 'failed' } | { state: 'done'; places: Place[] };

export function PickScreen() {
  const insets = useSafeAreaInsets();
  const { me, findMe } = useMyLocation();
  const [query, setQuery] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [destination, setDestination] = useState<Destination | null>(null);
  const [radiusM, setRadiusM] = useState(alarmDistances[units][1]!);
  const search = useSearch(query, me, attempt);
  const naming = useRef<AbortController | null>(null);

  const choose = useCallback((place: Destination | null) => {
    naming.current?.abort();
    Keyboard.dismiss();
    setQuery('');
    setDestination(place);
  }, []);

  const chooseSpot = useCallback(
    (spot: LatLon) => {
      const pinned = { ...spot, name: strings.pinnedPlace, detail: '' };
      choose(pinned);
      const controller = new AbortController();
      naming.current = controller;
      nameOfSpot(spot, languages, controller.signal)
        .then((found) => {
          if (found && !controller.signal.aborted) setDestination({ ...spot, ...found });
        })
        .catch(() => {}); // the pin works without a name
    },
    [choose],
  );

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!destination && !query) return false;
      choose(null);
      return true;
    });
    return () => back.remove();
  }, [destination, query, choose]);

  const typing = query.trim().length > 0;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {!destination && (
        <View style={[styles.top, { paddingTop: insets.top + 16 }]}>
          <Text style={text.title} accessibilityRole="header">
            {strings.pickTitle}
          </Text>
          <View style={styles.searchBox}>
            <TextInput
              style={[text.strong, styles.input]}
              value={query}
              onChangeText={setQuery}
              placeholder={strings.searchPlaceholder}
              placeholderTextColor={colors.grey}
              accessibilityLabel={strings.searchPlaceholder}
              autoCorrect={false}
              returnKeyType="search"
            />
            {typing && (
              <Pressable
                onPress={() => setQuery('')}
                accessibilityRole="button"
                accessibilityLabel={strings.clearSearch}
                style={styles.clear}
              >
                <View style={[styles.cross, { transform: [{ rotate: '45deg' }] }]} />
                <View style={[styles.cross, { transform: [{ rotate: '-45deg' }] }]} />
              </Pressable>
            )}
          </View>
          {!typing && <Text style={[text.body, styles.grey]}>{strings.mapHint}</Text>}
        </View>
      )}

      {typing ? (
        <Results search={search} me={me} onChoose={choose} onRetry={() => setAttempt((n) => n + 1)} />
      ) : (
        <View style={styles.map}>
          <PlaceMap me={me} destination={destination} radiusM={radiusM} onPick={chooseSpot} />
          {!me && !destination && (
            <Button look="black" label={strings.showMyLocation} onPress={findMe} style={styles.findMe} />
          )}
        </View>
      )}

      {destination && (
        <Setup
          destination={destination}
          awayM={me && distanceM(me, destination)}
          radiusM={radiusM}
          onRadius={setRadiusM}
          onChange={() => choose(null)}
          bottom={insets.bottom}
        />
      )}
    </KeyboardAvoidingView>
  );
}

function Results(props: {
  search: Search;
  me: LatLon | null;
  onChoose: (place: Place) => void;
  onRetry: () => void;
}) {
  const { search, me } = props;
  if (search.state === 'failed') {
    return (
      <View style={styles.message}>
        <Text style={text.body} accessibilityLiveRegion="polite">{strings.searchFailed}</Text>
        <Button look="line" label={strings.retry} onPress={props.onRetry} />
      </View>
    );
  }
  if (search.state !== 'done') {
    return (
      <View style={styles.message}>
        <ActivityIndicator size="large" color={colors.black} accessibilityLabel={strings.searching} />
      </View>
    );
  }
  return (
    <FlatList
      style={styles.results}
      data={search.places}
      keyExtractor={(place) => place.id}
      keyboardShouldPersistTaps="handled"
      ListEmptyComponent={
        <View style={styles.message}>
          <Text style={text.body} accessibilityLiveRegion="polite">{strings.noResults}</Text>
        </View>
      }
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          onPress={() => props.onChoose(item)}
          style={({ pressed }) => [styles.result, pressed && { backgroundColor: colors.sign }]}
        >
          <Text style={text.strong}>{item.name}</Text>
          {!!item.detail && <Text style={[text.body, styles.grey]}>{item.detail}</Text>}
          {me && (
            <Text style={text.body}>{strings.away(formatDistance(distanceM(me, item), units))}</Text>
          )}
        </Pressable>
      )}
    />
  );
}

function Setup(props: {
  destination: Destination;
  awayM: number | null;
  radiusM: number;
  onRadius: (m: number) => void;
  onChange: () => void;
  bottom: number;
}) {
  const { destination, awayM, radiusM } = props;
  const [starting, setStarting] = useState(false);
  const [testing, setTesting] = useState(false);

  // Leaving this screen always silences a test.
  useEffect(() => {
    if (!testing) return;
    void testAlarm();
    return () => void stopAlarm();
  }, [testing]);

  const options = alarmDistances[units];
  const tooClose = awayM !== null && awayM <= radiusM;
  const start = async () => {
    setTesting(false);
    setStarting(true);
    const problem = await startTrip(destination, radiusM);
    setStarting(false);
    if (problem) explain(problem);
  };

  return (
    <ScrollView
      style={styles.setup}
      contentContainerStyle={[styles.setupContent, { paddingBottom: props.bottom + 16 }]}
    >
      <View style={styles.placeRow}>
        <View style={styles.place}>
          <Text style={text.heading} numberOfLines={2} accessibilityRole="header">
            {destination.name}
          </Text>
          {!!destination.detail && (
            <Text style={[text.body, styles.grey]} numberOfLines={2}>{destination.detail}</Text>
          )}
          {awayM !== null && (
            <Text style={text.body}>{strings.away(formatDistance(awayM, units))}</Text>
          )}
        </View>
        <Button look="line" label={strings.changePlace} onPress={props.onChange} />
      </View>

      <Text style={text.strong}>{strings.wakeMe}</Text>
      <View style={styles.options} accessibilityRole="radiogroup">
        {options.map((m) => {
          const chosen = m === radiusM;
          return (
            <Pressable
              key={m}
              accessibilityRole="radio"
              accessibilityState={{ checked: chosen }}
              onPress={() => props.onRadius(m)}
              style={[styles.option, chosen && styles.optionChosen]}
            >
              <Text style={[text.strong, chosen && { color: colors.white }]}>
                {formatDistance(m, units)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {tooClose && (
        <Text style={[text.body, { color: colors.problem }]} accessibilityLiveRegion="polite">
          {awayM <= options[0]! ? strings.alreadyThere : strings.tooClose}
        </Text>
      )}

      <Button
        large
        label={starting ? strings.starting : strings.start}
        busy={starting}
        disabled={tooClose}
        onPress={start}
      />
      <Button
        look="line"
        label={testing ? strings.stopTest : strings.testAlarm}
        onPress={() => setTesting(!testing)}
      />
    </ScrollView>
  );
}

function explain(problem: StartProblem) {
  const { title, body } = strings.problems[problem];
  const needsSettings = problem === 'denied' || problem === 'approximate';
  Alert.alert(
    title,
    body,
    needsSettings
      ? [
          { text: strings.cancel, style: 'cancel' },
          { text: strings.openSettings, onPress: () => void Linking.openSettings() },
        ]
      : [{ text: strings.ok }],
  );
}

/** The phone's position while choosing. Only asks for permission when the person taps the button. */
function useMyLocation() {
  const [me, setMe] = useState<LatLon | null>(null);

  useEffect(() => {
    Location.getForegroundPermissionsAsync()
      .then(async (p) => {
        const here = p.granted ? await locate() : null;
        if (here) setMe(here);
      })
      .catch(() => {});
  }, []);

  const findMe = useCallback(async () => {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) return explain('denied');
    const here = await locate().catch(() => null);
    if (here) return setMe(here);
    explain((await Location.hasServicesEnabledAsync()) ? 'notFound' : 'servicesOff');
  }, []);

  return { me, findMe };
}

function useSearch(query: string, me: LatLon | null, attempt: number): Search {
  const [search, setSearch] = useState<Search>({ state: 'idle' });
  const near = useRef(me);
  near.current = me;
  const wanted = useMemo(() => query.trim(), [query]);

  useEffect(() => {
    if (!wanted) {
      setSearch({ state: 'idle' });
      return;
    }
    setSearch((now) => (now.state === 'done' ? now : { state: 'loading' }));
    const controller = new AbortController();
    // Wait for a pause in typing, to be gentle on the free search server.
    const timer = setTimeout(async () => {
      const giveUp = setTimeout(() => controller.abort(), 12_000);
      try {
        const places = await searchPlaces(wanted, near.current, languages, controller.signal);
        if (!cancelled) setSearch({ state: 'done', places });
      } catch {
        if (!cancelled) setSearch({ state: 'failed' });
      } finally {
        clearTimeout(giveUp);
      }
    }, 450);
    let cancelled = false;
    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [wanted, attempt]);

  return search;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  top: { paddingHorizontal: space.edge, paddingBottom: space.gap, gap: space.gap },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    borderWidth: 3,
    borderColor: colors.black,
    borderRadius: 14,
  },
  input: { flex: 1, minWidth: 0, paddingHorizontal: 16, paddingVertical: 12, color: colors.black, lineHeight: undefined },
  clear: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  cross: { position: 'absolute', width: 24, height: 4, borderRadius: 2, backgroundColor: colors.black },
  grey: { color: colors.grey },
  map: { flex: 1, minHeight: 180 },
  findMe: { position: 'absolute', left: space.edge, right: space.edge, bottom: 40 },
  message: { padding: space.edge, gap: 20 },
  results: { flex: 1 },
  result: {
    paddingHorizontal: space.edge,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#BDBDBD',
  },
  setup: { flexGrow: 0, flexShrink: 1, maxHeight: '72%', backgroundColor: colors.white },
  setupContent: { padding: space.edge, gap: 16 },
  placeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.gap },
  place: { flex: 1 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  option: {
    minHeight: 56,
    minWidth: 92,
    flexGrow: 1,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.black,
    borderRadius: 14,
  },
  optionChosen: { backgroundColor: colors.black },
});
