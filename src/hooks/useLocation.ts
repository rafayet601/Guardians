import * as Location from 'expo-location';
import { useCallback, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { withTimeout } from '@/lib/async';

export interface Coords {
  lat: number;
  lng: number;
}

type LocationStatus = 'idle' | 'loading' | 'granted' | 'denied' | 'unavailable';

// Web's geolocation call both requests permission and reads a fix. Expo's
// default web path requires the Permissions API, asks twice on first use and
// accepts indefinitely cached positions, which can put a report in the wrong city.
function webPosition(): Promise<Coords | null> {
  return withTimeout(
    new Promise<Coords | null>((resolve, reject) => {
      const gps = globalThis.navigator?.geolocation;
      if (!gps) {
        reject(new Error('Location unavailable'));
        return;
      }
      gps.getCurrentPosition(
        ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
        (error) => {
          if (error.code === error.PERMISSION_DENIED) resolve(null);
          else reject(new Error('Location unavailable'));
        },
        { maximumAge: 15_000, timeout: 12_000 },
      );
    }),
    // The browser timeout excludes the wait for a permission decision.
    30_000,
    'Location request timed out',
  );
}

/**
 * Exposes the device's foreground location via an explicit `request()` — the
 * OS prompt NEVER fires on mount (P1-1: a value-explaining primer must appear
 * first, and the caller owns that flow). Never throws — denial is surfaced via
 * `status` so the UI can fall back to a default region.
 *
 * Note: `Location.requestForegroundPermissionsAsync` is prompt-free when the
 * permission is already decided (granted, or denied with canAskAgain=false),
 * so callers may safely invoke `request()` for returning users.
 */
export function useCurrentLocation() {
  const [coords, setCoords] = useState<Coords | null>(null);
  const [status, setStatus] = useState<LocationStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const pending = useRef<Promise<Coords | null> | null>(null);

  const request = useCallback((): Promise<Coords | null> => {
    // Mount recovery and a rapid location-button tap must share one request.
    if (pending.current) return pending.current;
    const fetchLocation = async (): Promise<Coords | null> => {
      setStatus('loading');
      setError(null);
      try {
        let next: Coords | null = null;
        if (Platform.OS === 'web') {
          next = await webPosition();
          setPermissionGranted(next !== null);
        } else {
          const { status: perm } = await Location.requestForegroundPermissionsAsync();
          setPermissionGranted(perm === 'granted');
          if (perm === 'granted') {
            const pos = await Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.Balanced,
            });
            next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          }
        }
        if (!next) {
          setCoords(null);
          setStatus('denied');
          return null;
        }
        setCoords(next);
        setStatus('granted');
        return next;
      } catch (e) {
        setStatus('unavailable');
        setError(e instanceof Error ? e.message : 'Location unavailable');
        return null;
      }
    };
    pending.current = fetchLocation().finally(() => {
      pending.current = null;
    });
    return pending.current;
  }, []);

  // `location` is the primary field; `coords` is kept as a read alias so the
  // existing call sites keep working unchanged.
  return { location: coords, coords, status, error, permissionGranted, request };
}
