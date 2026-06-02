import { router, useNavigation } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import { Alert } from "react-native";

let exitConfirmBypassDepth = 0;

export function backWithoutExitConfirm() {
  exitConfirmBypassDepth += 1;
  try {
    router.back();
  } finally {
    exitConfirmBypassDepth -= 1;
  }
}

export function useExitConfirm({
  enabled = true,
  title = "确认退出？",
  message = "当前游戏进度将不会保存。",
  onBeforeExit,
} = {}) {
  const navigation = useNavigation();
  const allowExitRef = useRef(false);
  const alertOpenRef = useRef(false);

  const exit = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  useEffect(() => {
    return navigation.addListener("beforeRemove", (event) => {
      if (!enabled || allowExitRef.current || exitConfirmBypassDepth > 0) {
        return;
      }

      event.preventDefault();
      if (alertOpenRef.current) return;
      alertOpenRef.current = true;

      const closeAlert = () => {
        alertOpenRef.current = false;
      };

      Alert.alert(
        title,
        message,
        [
          { text: "取消", style: "cancel", onPress: closeAlert },
          {
            text: "退出",
            style: "destructive",
            onPress: async () => {
              try {
                await onBeforeExit?.();
              } catch (error) {
                console.error("Failed to run exit cleanup:", error);
              }

              allowExitRef.current = true;
              try {
                navigation.dispatch(event.data.action);
              } finally {
                allowExitRef.current = false;
                closeAlert();
              }
            },
          },
        ],
        { cancelable: true, onDismiss: closeAlert },
      );
    });
  }, [enabled, message, navigation, onBeforeExit, title]);

  return { exit };
}
