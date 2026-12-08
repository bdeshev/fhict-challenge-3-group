import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { pushApi } from './api';

const CHANNEL_ID = 'alerts';
let lastHandledResponseId: string | null = null;

async function ensureAndroidChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Plant alerts',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
  });
}

async function getExpoToken() {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  const response = await Notifications.getExpoPushTokenAsync({ projectId });
  return response.data;
}

export async function registerPush() {
  try {
    console.log('PUSH: proceeding on', Platform.OS);
    await ensureAndroidChannel();
    const { status } = await Notifications.requestPermissionsAsync();
    console.log('PUSH: permission status', status);
    if (status !== 'granted') return;
    const deviceToken = await getExpoToken();
    await pushApi.register({ deviceToken, platform: Platform.OS });
  } catch (error) {
    console.log('PUSH ERROR:', error);
  }
}

export async function unregisterPush() {
  try {
    const deviceToken = await getExpoToken();
    await pushApi.remove({ deviceToken, platform: Platform.OS });
  } catch (error) {
    console.log('PUSH UNREGISTER ERROR:', error);
  }
}

export function setupNotificationHandlers(navigate: (route: string) => void) {
  let active = true;
  ensureAndroidChannel().catch((error) => console.log('PUSH CHANNEL ERROR:', error));
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });

  const handleResponse = (response: Notifications.NotificationResponse | null) => {
    if (!active || !response) return;
    const id = response.notification.request.identifier;
    if (id === lastHandledResponseId) return;
    lastHandledResponseId = id;
    navigate('notifications');
  };

  const sub = Notifications.addNotificationResponseReceivedListener(handleResponse);
  void Notifications.getLastNotificationResponseAsync()
    .then(handleResponse)
    .catch((error) => console.log('PUSH INITIAL RESPONSE ERROR:', error));

  return () => {
    active = false;
    sub.remove();
  };
}
