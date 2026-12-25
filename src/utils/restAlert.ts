import { AndroidImportance } from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { RestTimer } from '@/domain/rest';
import type { AppSettings } from '@/domain/types';

export type RestNotificationStatus =
  | 'granted'
  | 'denied'
  | 'undetermined'
  | 'unavailable';

let asked = false;

function restChannelId(settings: AppSettings): string {
  return (
    'rest-' + Number(settings.soundEnabled) + Number(settings.hapticsEnabled)
  );
}

async function ensureRestChannel(settings: AppSettings): Promise<string> {
  const { soundEnabled, hapticsEnabled } = settings;
  const channelId = restChannelId(settings);
  await Notifications.setNotificationChannelAsync(channelId, {
    name: 'Rest Timer',
    importance: AndroidImportance.HIGH,
    sound: soundEnabled ? 'default' : null,
    enableVibrate: hapticsEnabled,
    vibrationPattern: hapticsEnabled ? [0, 300, 120, 300] : null,
  });
  return channelId;
}

export async function getRestNotificationStatus(
  settings: AppSettings
): Promise<RestNotificationStatus> {
  if (Platform.OS !== 'android') return 'unavailable';
  try {
    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) {
      return permission.status === 'undetermined' ? 'undetermined' : 'denied';
    }
    const channel = await Notifications.getNotificationChannelAsync(
      restChannelId(settings)
    );
    if (channel && channel.importance === AndroidImportance.NONE) {
      return 'denied';
    }
    return 'granted';
  } catch {
    return 'unavailable';
  }
}

export async function openNotificationSettings(): Promise<void> {
  await Linking.openSettings();
}

export async function sendTestRestAlert(
  settings: AppSettings
): Promise<{ ok: boolean; status: RestNotificationStatus; message: string }> {
  if (Platform.OS !== 'android') {
    return {
      ok: false,
      status: 'unavailable',
      message: 'Rest notifications are Android-only.',
    };
  }
  try {
    const channelId = await ensureRestChannel(settings);
    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) {
      asked = true;
      permission = await Notifications.requestPermissionsAsync();
    }
    if (!permission.granted) {
      return {
        ok: false,
        status:
          permission.status === 'undetermined' ? 'undetermined' : 'denied',
        message:
          'Notification permission is blocked. Open Android settings to enable Rest Timer alerts.',
      };
    }
    const channel = await Notifications.getNotificationChannelAsync(channelId);
    if (channel && channel.importance === AndroidImportance.NONE) {
      return {
        ok: false,
        status: 'denied',
        message:
          'Rest Timer notification channel is disabled in Android settings.',
      };
    }
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Rest Timer test',
        body: 'Rest complete alerts are working.',
        sound: settings.soundEnabled ? 'default' : false,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 1,
        channelId,
      },
    });
    return {
      ok: true,
      status: 'granted',
      message: 'Test alert scheduled.',
    };
  } catch {
    return {
      ok: false,
      status: await getRestNotificationStatus(settings),
      message: 'Unable to send test notification.',
    };
  }
}

export async function cancelAlert(timer: RestTimer | null) {
  if (timer?.notificationId && Platform.OS === 'android') {
    await Notifications.cancelScheduledNotificationAsync(
      timer.notificationId
    ).catch(() => {});
  }
}

export async function scheduleAlert(timer: RestTimer, settings: AppSettings) {
  if (Platform.OS !== 'android') return null;
  const { soundEnabled } = settings;
  try {
    const channelId = await ensureRestChannel(settings);
    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted && permission.status === 'undetermined' && !asked) {
      asked = true;
      permission = await Notifications.requestPermissionsAsync();
    }
    if (!permission.granted || timer.endTime <= Date.now()) return null;
    return await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Rest complete',
        body: 'Ready for your next Set?',
        sound: soundEnabled ? 'default' : false,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(timer.endTime),
        channelId,
      },
    });
  } catch {
    return null;
  }
}
