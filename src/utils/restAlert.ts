import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { RestTimer } from '@/domain/rest';
import type { AppSettings } from '@/domain/types';

let asked = false;
export async function cancelAlert(timer: RestTimer | null) {
  if (timer?.notificationId && Platform.OS === 'android') {
    await Notifications.cancelScheduledNotificationAsync(
      timer.notificationId
    ).catch(() => {});
  }
}

export async function scheduleAlert(timer: RestTimer, settings: AppSettings) {
  if (Platform.OS !== 'android') return null;
  const { soundEnabled, hapticsEnabled } = settings;
  const channelId = 'rest-' + Number(soundEnabled) + Number(hapticsEnabled);
  try {
    await Notifications.setNotificationChannelAsync(channelId, {
      name: 'Rest Timer',
      importance: AndroidImportance.HIGH,
      sound: soundEnabled ? 'default' : null,
      enableVibrate: hapticsEnabled,
      vibrationPattern: hapticsEnabled ? [0, 300, 120, 300] : null,
    });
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
