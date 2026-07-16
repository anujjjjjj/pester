/**
 * Push registration (spec §4 — "we do the nagging"). The nag-scheduler edge
 * function delivers escalations via Expo's push API, which needs each user's
 * ExponentPushToken stored in `users.expo_push_token`. This module requests
 * permission and fetches that token; the store writes it to the row.
 *
 * Native module — only meaningful in a dev/production build on a real device.
 * In Expo Go on SDK 57, on a simulator, or without an EAS projectId, the calls
 * degrade to a clear status instead of throwing, so onboarding never crashes.
 */

import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

// Foreground behavior: still show the nag as a banner + play sound even when the
// app is open (otherwise iOS silently swallows it). Set once at module load.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export type PushRegistration =
  | { status: 'ok'; token: string }
  | { status: 'denied' }
  | { status: 'no_device' } // simulator/emulator — Expo can't mint a token
  | { status: 'no_project' } // EAS projectId not configured yet (run `eas init`)
  | { status: 'error'; message: string };

/** The EAS projectId getExpoPushTokenAsync needs, from app config. */
function projectId(): string | undefined {
  return (
    Constants?.expoConfig?.extra?.eas?.projectId ??
    Constants?.easConfig?.projectId
  );
}

/**
 * Request permission and return the Expo push token. Idempotent — safe to call
 * again (e.g. from Settings) after a "Later". Never throws; inspect `status`.
 */
export async function registerForPushNotifications(): Promise<PushRegistration> {
  try {
    if (!Device.isDevice) return { status: 'no_device' };

    // Android needs a channel before a token/notification will display.
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Nags',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }

    const existing = await Notifications.getPermissionsAsync();
    let granted = existing.granted;
    if (!granted && existing.canAskAgain) {
      const req = await Notifications.requestPermissionsAsync();
      granted = req.granted;
    }
    if (!granted) return { status: 'denied' };

    const pid = projectId();
    if (!pid) return { status: 'no_project' };

    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: pid });
    return { status: 'ok', token };
  } catch (err) {
    return { status: 'error', message: String(err) };
  }
}
