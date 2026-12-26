/** @jest-environment jsdom */
import * as Location from 'expo-location';
import { Platform } from 'react-native';
import { act, useLayoutEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { useCurrentLocation } from '@/hooks/useLocation';

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

let root: Root;
let container: HTMLDivElement;
let location: ReturnType<typeof useCurrentLocation>;
const permission = jest.mocked(Location.requestForegroundPermissionsAsync);
const position = jest.mocked(Location.getCurrentPositionAsync);

function Harness() {
  const state = useCurrentLocation();
  useLayoutEffect(() => {
    location = state;
  });
  return null;
}

beforeEach(() => {
  jest.resetAllMocks();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  root = createRoot(container);
  act(() => root.render(<Harness />));
  permission.mockResolvedValue({
    granted: true,
    status: Location.PermissionStatus?.GRANTED ?? 'granted',
    canAskAgain: true,
    expires: 'never',
  } as Location.LocationPermissionResponse);
  position.mockResolvedValue({
    coords: { latitude: 40, longitude: -73 },
  } as Location.LocationObject);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it('never prompts for permission on mount', () => {
  expect(permission).not.toHaveBeenCalled();
  expect(location.status).toBe('idle');
});

it('shares overlapping requests and allows a fresh request after completion', async () => {
  await act(async () => {
    const first = location.request();
    expect(location.request()).toBe(first);
    await first;
  });
  expect(permission).toHaveBeenCalledTimes(1);
  expect(position).toHaveBeenCalledTimes(1);
  expect(location.coords).toEqual({ lat: 40, lng: -73 });
  await act(async () => {
    await location.request();
  });
  expect(position).toHaveBeenCalledTimes(2);
});

it('clears old coordinates when permission is revoked and recovers when granted', async () => {
  await act(async () => {
    await location.request();
  });
  permission.mockResolvedValueOnce({
    status: 'denied',
    granted: false,
  } as Location.LocationPermissionResponse);
  await act(async () => {
    expect(await location.request()).toBeNull();
  });
  expect(location.status).toBe('denied');
  expect(location.coords).toBeNull();
  expect(position).toHaveBeenCalledTimes(1);
  await act(async () => {
    await location.request();
  });
  expect(location.status).toBe('granted');
  expect(location.coords).toEqual({ lat: 40, lng: -73 });
});

it('surfaces a position failure without throwing and permits a successful retry', async () => {
  position.mockRejectedValueOnce(new Error('Location services unavailable'));
  await act(async () => {
    expect(await location.request()).toBeNull();
  });
  expect(location.error).toBe('Location services unavailable');
  expect(location.status).toBe('unavailable');
  expect(location.permissionGranted).toBe(true);
  await act(async () => {
    await location.request();
  });
  expect(location.error).toBeNull();
  expect(location.status).toBe('granted');
});

it('keeps permission and the last known position during a failed GPS refresh', async () => {
  await act(async () => {
    await location.request();
  });
  position.mockRejectedValueOnce(new Error('GPS temporarily unavailable'));
  await act(async () => {
    await location.request();
  });
  expect(location.status).toBe('unavailable');
  expect(location.permissionGranted).toBe(true);
  expect(location.coords).toEqual({ lat: 40, lng: -73 });
  permission.mockResolvedValueOnce({ status: 'denied' } as Location.LocationPermissionResponse);
  await act(async () => {
    await location.request();
  });
  expect(location.permissionGranted).toBe(false);
  expect(location.coords).toBeNull();
});

describe('web geolocation', () => {
  const getCurrentPosition = jest.fn();
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'web');
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'geolocation');
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('requests one recent position without a separate Permissions API and clears it on denial', async () => {
    getCurrentPosition.mockImplementationOnce((success) =>
      success({ coords: { latitude: 20, longitude: 30 } }),
    );
    await act(async () => {
      await location.request();
    });
    expect(location.coords).toEqual({ lat: 20, lng: 30 });
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(getCurrentPosition).toHaveBeenCalledWith(
      expect.any(Function),
      expect.any(Function),
      expect.objectContaining({ maximumAge: 15000, timeout: 12000 }),
    );
    expect(permission).not.toHaveBeenCalled();
    expect(position).not.toHaveBeenCalled();
    getCurrentPosition.mockImplementationOnce((_, failure) =>
      failure({ code: 1, PERMISSION_DENIED: 1 }),
    );
    await act(async () => {
      await location.request();
    });
    expect(location.coords).toBeNull();
    expect(location.status).toBe('denied');
    expect(location.permissionGranted).toBe(false);
  });

  it('releases an unanswered permission request and ignores a late fix after retry', async () => {
    jest.useFakeTimers();
    await act(async () => {
      const pending = location.request();
      jest.advanceTimersByTime(30_000);
      expect(await pending).toBeNull();
    });
    expect(location.status).toBe('unavailable');
    getCurrentPosition.mockImplementationOnce((success) =>
      success({ coords: { latitude: 20, longitude: 30 } }),
    );
    await act(async () => {
      await location.request();
    });
    await act(async () => {
      getCurrentPosition.mock.calls[0][0]({ coords: { latitude: 40, longitude: 50 } });
    });
    expect(location.coords).toEqual({ lat: 20, lng: 30 });
    expect(location.status).toBe('granted');
  });
});
