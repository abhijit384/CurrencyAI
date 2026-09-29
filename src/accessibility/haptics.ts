import * as Haptics from 'expo-haptics';
export const haptics = {
  confirm: (enabled = true) => enabled ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium) : Promise.resolve(),
  success: (enabled = true) => enabled ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success) : Promise.resolve(),
  error: (enabled = true) => enabled ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error) : Promise.resolve(),
};
