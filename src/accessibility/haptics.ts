import * as Haptics from 'expo-haptics';
export const haptics = {
  detected: (enabled = true) =>
    enabled
      ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
      : Promise.resolve(),
  confirm: (enabled = true) =>
    enabled
      ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {})
      : Promise.resolve(),
  success: (enabled = true) =>
    enabled
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
      : Promise.resolve(),
  warning: (enabled = true) =>
    enabled
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {})
      : Promise.resolve(),
  error: (enabled = true) =>
    enabled
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {})
      : Promise.resolve(),
};
