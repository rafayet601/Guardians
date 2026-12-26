/** @jest-environment jsdom */
import * as Location from 'expo-location';
import { Platform } from 'react-native';

import { readLocationPermission, resolveMapPlace } from '@/lib/mapLocation';

jest.mock('expo-location', () => ({
  geocodeAsync: jest.fn(),
  getForegroundPermissionsAsync: jest.fn(),
}));

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

it('keeps native address search available', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  const point = { latitude: 10, longitude: -12 };
  jest.mocked(Location.geocodeAsync).mockResolvedValueOnce([point]);
  expect(await resolveMapPlace('a street')).toEqual(point);
  expect(Location.geocodeAsync).toHaveBeenCalledWith('a street');
});

it.each([
  ['23.78, 90.41', 23.78, 90.41],
  ['  -15.5  +123.123  ', -15.5, 123.123],
  ['0,0', 0, 0],
  ['85, -180', 85, -180],
] as const)('parses %s locally on web', async (text, latitude, longitude) => {
  jest.replaceProperty(Platform, 'OS', 'web');
  expect(await resolveMapPlace(text)).toEqual({ latitude, longitude });
  expect(Location.geocodeAsync).not.toHaveBeenCalled();
});

it.each([
  '',
  '12 Main St',
  ',',
  '45,',
  '0,1,2',
  '4,,5',
  'NaN,10',
  '45,181',
  '86,0',
  '-91,0',
  '1e2,0',
])('rejects ambiguous or out-of-bounds input %s without sending it to a geocoder', async (text) => {
  jest.replaceProperty(Platform, 'OS', 'web');
  expect(await resolveMapPlace(text)).toBeNull();
  expect(Location.geocodeAsync).not.toHaveBeenCalled();
});

it('does not treat browser denial as a chance to prompt again', async () => {
  jest.replaceProperty(Platform, 'OS', 'web');
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValueOnce({
    granted: false,
    canAskAgain: true,
    status: 'denied',
  } as Location.LocationPermissionResponse);
  expect(await readLocationPermission()).toEqual({ granted: false, canAskAgain: false });
});

it('can prime an explicit geolocation request without a Permissions API', async () => {
  jest.replaceProperty(Platform, 'OS', 'web');
  jest
    .mocked(Location.getForegroundPermissionsAsync)
    .mockRejectedValueOnce(new Error('No Permissions API'));
  const getCurrentPosition = jest.fn();
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition },
  });
  try {
    expect(await readLocationPermission()).toEqual({ granted: false, canAskAgain: true });
    expect(getCurrentPosition).not.toHaveBeenCalled();
  } finally {
    Reflect.deleteProperty(navigator, 'geolocation');
  }
});
