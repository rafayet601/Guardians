import * as Location from 'expo-location';
import { Platform } from 'react-native';

export const coordinatePlaceholder = 'Latitude, longitude';
export const coordinateHint = 'Enter latitude first, then longitude. For example, 23.78, 90.41.';

// Some browsers support geolocation but cannot query its permission in
// advance. The explicit location button should still work on those browsers.
export async function readLocationPermission() {
  try {
    const permission = await Location.getForegroundPermissionsAsync();
    if (Platform.OS === 'web' && permission.status === 'denied') {
      return { granted: false, canAskAgain: false };
    }
    return permission;
  } catch (error) {
    if (Platform.OS !== 'web') throw error;
    return { granted: false, canAskAgain: !!globalThis.navigator?.geolocation };
  }
}

// Expo's geocoder is native-only. Parse coordinates locally on web so a
// reporter never sends a private address to a third-party search service.
export async function resolveMapPlace(query: string) {
  if (Platform.OS !== 'web') return (await Location.geocodeAsync(query))[0] ?? null;
  const parts = query.trim().split(/\s*,\s*|\s+/);
  if (parts.length !== 2 || !parts.every((part) => /^[+-]?\d+(?:\.\d+)?$/.test(part))) {
    return null;
  }
  const [latitude, longitude] = parts.map(Number);
  // Leaflet's Web Mercator tiles end just beyond 85° north and south.
  if (Math.abs(latitude) > 85.05112878 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}
