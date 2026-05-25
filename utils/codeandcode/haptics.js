import * as Haptics from "expo-haptics";

const quietly = (task) => task().catch(() => {});

export const codeHaptics = {
  tap() {
    return quietly(() => Haptics.selectionAsync());
  },

  match() {
    return quietly(() =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    );
  },

  fail() {
    return quietly(() =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
    );
  },

  win() {
    return quietly(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy));
  },
};
