import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert as NativeAlert,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { palette } from "../../constants/appleTheme";
import { useUiTheme } from "../../contexts/UiThemeContext";
import AppleDialog from "../ui/AppleDialog";
import PressableScale from "../ui/PressableScale";
import AppAlertClassicView from "./AppAlertClassicView";

const fallbackNativeAlert = NativeAlert.alert?.bind(NativeAlert);
let showAlertHandler = null;

function normalizeButton(button, index) {
  if (typeof button === "string") {
    return { text: button, style: index === 0 ? "default" : undefined };
  }
  return {
    text: button?.text || button?.label || "确定",
    style: button?.style,
    onPress: button?.onPress,
  };
}

function normalizeAlert(title, message, buttons, options) {
  const actionList =
    Array.isArray(buttons) && buttons.length
      ? buttons.map(normalizeButton)
      : [{ text: "确定" }];

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    title: title == null ? "提示" : String(title),
    message: message == null ? "" : String(message),
    buttons: actionList,
    options: options || {},
  };
}

export function showAppAlert(title, message, buttons, options) {
  const alertConfig = normalizeAlert(title, message, buttons, options);

  if (showAlertHandler) {
    showAlertHandler(alertConfig);
    return;
  }

  fallbackNativeAlert?.(title, message, buttons, options);
}

export function AppAlertProvider({ children }) {
  const { theme } = useUiTheme();
  const queueRef = useRef([]);
  const [activeAlert, setActiveAlert] = useState(null);
  const lastAlertRef = useRef(null);
  if (activeAlert) lastAlertRef.current = activeAlert;
  const shownAlert = activeAlert ?? lastAlertRef.current;

  const presentAlert = useCallback((alertConfig) => {
    setActiveAlert((current) => {
      if (current) {
        queueRef.current.push(alertConfig);
        return current;
      }
      return alertConfig;
    });
  }, []);

  const showNextAlert = useCallback(() => {
    const nextAlert = queueRef.current.shift();
    if (nextAlert) {
      setActiveAlert(nextAlert);
    }
  }, []);

  const dismissAlert = useCallback(
    (button, shouldCallDismiss = false) => {
      const onPress = button?.onPress;
      const onDismiss = activeAlert?.options?.onDismiss;
      setActiveAlert(null);
      setTimeout(() => {
        if (shouldCallDismiss) onDismiss?.();
        onPress?.();
        showNextAlert();
      }, 160);
    },
    [activeAlert?.options, showNextAlert],
  );

  const dismissByCancel = useCallback(() => {
    if (!activeAlert || activeAlert.options?.cancelable === false) return;
    const cancelButton = activeAlert.buttons.find(
      (button) => button.style === "cancel",
    );
    dismissAlert(cancelButton, true);
  }, [activeAlert, dismissAlert]);

  useEffect(() => {
    showAlertHandler = presentAlert;

    const previousNativeAlert = NativeAlert.alert;
    const previousGlobalAlert = globalThis.alert;

    try {
      NativeAlert.alert = showAppAlert;
    } catch {}
    try {
      globalThis.alert = (message) =>
        showAppAlert("提示", String(message ?? ""));
    } catch {}

    return () => {
      if (showAlertHandler === presentAlert) showAlertHandler = null;
      try {
        NativeAlert.alert = previousNativeAlert;
      } catch {}
      try {
        globalThis.alert = previousGlobalAlert;
      } catch {}
    };
  }, [presentAlert]);

  const actionLayout = useMemo(() => {
    const count = shownAlert?.buttons.length || 0;
    return count > 2 ? "stack" : "row";
  }, [shownAlert?.buttons.length]);

  return (
    <>
      {children}
      {theme === "classic" ? (
        <AppAlertClassicView
          alert={shownAlert}
          visible={!!activeAlert}
          onAction={(button) => dismissAlert(button)}
          onCancel={dismissByCancel}
        />
      ) : (
      <AppleDialog
        visible={!!activeAlert}
        onClose={dismissByCancel}
        dismissOnBackdrop={shownAlert?.options?.cancelable !== false}
        cardStyle={styles.card}
      >
        {shownAlert ? (
          <>
            <View style={styles.content}>
              <Text style={styles.title} numberOfLines={3}>
                {shownAlert.title}
              </Text>
              {shownAlert.message ? (
                <ScrollView
                  style={styles.messageScroll}
                  showsVerticalScrollIndicator={false}
                >
                  <Text style={styles.message}>{shownAlert.message}</Text>
                </ScrollView>
              ) : null}
            </View>
            <View
              style={[
                styles.actions,
                actionLayout === "row" && styles.actionsRow,
              ]}
            >
              {shownAlert.buttons.map((button, index) => {
                const isCancel = button.style === "cancel";
                const isDestructive = button.style === "destructive";
                const isPreferred =
                  !isCancel &&
                  !isDestructive &&
                  (shownAlert.buttons.length === 1 ||
                    (actionLayout === "row" &&
                      index === shownAlert.buttons.length - 1));

                return (
                  <PressableScale
                    key={`${shownAlert.id}-${button.text}-${index}`}
                    activeScale={0.96}
                    onPress={() => dismissAlert(button)}
                    haptic={isDestructive ? "medium" : undefined}
                    accessibilityRole="button"
                    style={[
                      styles.actionButton,
                      actionLayout === "row" && styles.actionButtonRow,
                      actionLayout === "row" &&
                        index > 0 &&
                        styles.actionDividerLeft,
                      actionLayout === "stack" &&
                        index > 0 &&
                        styles.actionDividerTop,
                    ]}
                  >
                    <Text
                      style={[
                        styles.actionText,
                        isCancel && styles.cancelText,
                        isDestructive && styles.destructiveText,
                        isPreferred && styles.preferredText,
                      ]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {button.text}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>
          </>
        ) : null}
      </AppleDialog>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    maxWidth: 272,
    backgroundColor: "rgba(245, 245, 247, 0.92)",
  },
  content: {
    paddingTop: 19,
    paddingBottom: 2,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  title: {
    color: palette.text,
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: -0.2,
    lineHeight: 22,
    textAlign: "center",
  },
  messageScroll: {
    maxHeight: 190,
    marginTop: 4,
  },
  message: {
    color: palette.textBody,
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
  },
  actions: {
    marginTop: 16,
    alignSelf: "stretch",
  },
  actionsRow: {
    flexDirection: "row",
  },
  actionButton: {
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  actionButtonRow: {
    flex: 1,
  },
  actionDividerTop: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(0, 0, 0, 0.16)",
  },
  actionDividerLeft: {
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: "rgba(0, 0, 0, 0.16)",
  },
  actionText: {
    color: palette.accent,
    fontSize: 17,
    fontWeight: "400",
  },
  cancelText: {
    fontWeight: "600",
  },
  preferredText: {
    fontWeight: "600",
  },
  destructiveText: {
    color: palette.danger,
  },
});
