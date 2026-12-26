import { AtkinsonHyperlegibleNext_400Regular } from '@expo-google-fonts/atkinson-hyperlegible-next/400Regular';
import { AtkinsonHyperlegibleNext_700Bold } from '@expo-google-fonts/atkinson-hyperlegible-next/700Bold';
import { AtkinsonHyperlegibleNext_800ExtraBold } from '@expo-google-fonts/atkinson-hyperlegible-next/800ExtraBold';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AlarmScreen } from './src/screens/AlarmScreen';
import { PickScreen } from './src/screens/PickScreen';
import { TripScreen } from './src/screens/TripScreen';
import { fonts } from './src/theme';
import { restoreTrip, useTrip } from './src/trip';

void SplashScreen.preventAutoHideAsync();

export default function App() {
  const trip = useTrip();
  const [restored, setRestored] = useState(false);
  const [fontsLoaded, fontError] = useFonts({
    [fonts.regular]: AtkinsonHyperlegibleNext_400Regular,
    [fonts.bold]: AtkinsonHyperlegibleNext_700Bold,
    [fonts.heavy]: AtkinsonHyperlegibleNext_800ExtraBold,
  });

  useEffect(() => {
    void restoreTrip().finally(() => setRestored(true));
  }, []);

  const ready = restored && (fontsLoaded || fontError !== null);
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  return (
    <SafeAreaProvider>
      {trip?.ringing ? (
        <AlarmScreen trip={trip} reason={trip.ringing} />
      ) : trip ? (
        <TripScreen trip={trip} />
      ) : (
        <PickScreen />
      )}
      <StatusBar style={trip && !trip.ringing ? 'light' : 'dark'} />
    </SafeAreaProvider>
  );
}
