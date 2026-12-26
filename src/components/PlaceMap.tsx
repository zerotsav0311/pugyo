import { Camera, GeoJSONSource, Layer, Map, Marker, type CameraRef } from '@maplibre/maplibre-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { circle, wrapLon, type LatLon } from '../lib/geo';
import { strings } from '../strings';
import { colors } from '../theme';

/** Free worldwide map from OpenStreetMap data. No key or account needed (openfreemap.org). */
const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

type Props = {
  me: LatLon | null;
  destination: LatLon | null;
  radiusM: number;
  onPick: (spot: LatLon) => void;
};

export function PlaceMap({ me, destination, radiusM, onPick }: Props) {
  const camera = useRef<CameraRef>(null);
  // The map ignores camera moves until its style is in. (Waiting for the whole map would be slow.)
  const [loaded, setLoaded] = useState(false);

  const ring = useMemo(() => {
    if (!destination) return null;
    const points = circle(destination, radiusM);
    const lons = points.map((p) => p[0]);
    const lats = points.map((p) => p[1]);
    return {
      shape: {
        type: 'Feature' as const,
        properties: {},
        geometry: { type: 'Polygon' as const, coordinates: [points] },
      },
      bounds: [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)] as [
        number, number, number, number,
      ],
    };
  }, [destination, radiusM]);

  useEffect(() => {
    if (!loaded) return;
    if (ring) {
      camera.current?.fitBounds(ring.bounds, {
        padding: { top: 28, right: 28, bottom: 28, left: 28 },
        duration: 600,
      });
    } else if (me) {
      camera.current?.easeTo({ center: [me.lon, me.lat], zoom: 10, duration: 600 });
    }
  }, [loaded, ring, me]);

  return (
    <Map
      style={styles.map}
      mapStyle={MAP_STYLE}
      accessibilityLabel={strings.mapLabel}
      androidView="texture"
      logo={false}
      touchRotate={false}
      touchPitch={false}
      onDidFinishLoadingStyle={() => setLoaded(true)}
      onPress={(event) => {
        const [lon, lat] = event.nativeEvent.lngLat;
        onPick({ lat, lon: wrapLon(lon) });
      }}
    >
      <Camera ref={camera} initialViewState={{ center: [20, 20], zoom: 0.6 }} />
      {ring && (
        <GeoJSONSource id="alarm-zone" data={ring.shape} tolerance={0.05}>
          <Layer id="alarm-zone-fill" type="fill" paint={{ 'fill-color': colors.sign, 'fill-opacity': 0.35 }} />
          <Layer id="alarm-zone-line" type="line" paint={{ 'line-color': colors.black, 'line-width': 3 }} />
        </GeoJSONSource>
      )}
      {me && (
        <Marker id="me" lngLat={[me.lon, me.lat]}>
          <View style={styles.me} />
        </Marker>
      )}
      {destination && (
        <Marker id="destination" lngLat={[destination.lon, destination.lat]}>
          <View style={styles.destination} />
        </Marker>
      )}
    </Map>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1 },
  me: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 4,
    borderColor: colors.white,
    backgroundColor: colors.you,
  },
  destination: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 9,
    borderColor: colors.black,
    backgroundColor: colors.sign,
  },
});
