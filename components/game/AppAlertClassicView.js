import { Ionicons } from "@expo/vector-icons";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * Original game-style alert dialog (游戏风). Driven by AppAlertProvider so the
 * global Alert.alert patch keeps working for both skins.
 */
export default function AppAlertClassicView({
  alert,
  visible,
  onAction,
  onCancel,
}) {
  const insets = useSafeAreaInsets();
  if (!alert) return null;

  const actionLayout = alert.buttons.length > 2 ? "stack" : "row";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <Pressable style={styles.backdrop} onPress={onCancel}>
        <Pressable
          onPress={(event) => event.stopPropagation?.()}
          style={[
            styles.card,
            {
              marginTop: Math.max(insets.top, 20),
              marginBottom: Math.max(insets.bottom, 20),
            },
          ]}
        >
          <View style={styles.iconShell}>
            <Ionicons
              name="sparkles"
              size={26}
              color="#07101f"
              style={styles.icon}
            />
          </View>
          <Text style={styles.title} numberOfLines={2}>
            {alert.title}
          </Text>
          {alert.message ? (
            <Text style={styles.message}>{alert.message}</Text>
          ) : null}

          <ScrollView
            style={styles.actionsScroll}
            contentContainerStyle={[
              styles.actions,
              actionLayout === "row" && styles.actionsRow,
            ]}
            showsVerticalScrollIndicator={false}
          >
            {alert.buttons.map((button, index) => {
              const isCancel = button.style === "cancel";
              const isDestructive = button.style === "destructive";
              const isPrimary =
                !isCancel &&
                !isDestructive &&
                (alert.buttons.length === 1 ||
                  index === alert.buttons.length - 1);

              return (
                <TouchableOpacity
                  key={`${alert.id}-${button.text}-${index}`}
                  activeOpacity={0.84}
                  onPress={() => onAction(button)}
                  style={[
                    styles.actionButton,
                    actionLayout === "row" && styles.actionButtonRow,
                    isPrimary && styles.primaryButton,
                    isCancel && styles.cancelButton,
                    isDestructive && styles.destructiveButton,
                  ]}
                >
                  <Text
                    style={[
                      styles.actionText,
                      isPrimary && styles.primaryText,
                      isCancel && styles.cancelText,
                      isDestructive && styles.destructiveText,
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {button.text}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(2, 4, 14, 0.78)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  card: {
    width: "100%",
    maxWidth: 360,
    maxHeight: "78%",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(57, 231, 255, 0.56)",
    backgroundColor: "rgba(8, 13, 31, 0.96)",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 18,
    alignItems: "center",
    shadowColor: "#39e7ff",
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
    elevation: 18,
  },
  iconShell: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#39e7ff",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  icon: {
    marginTop: 1,
  },
  title: {
    color: "#f4f8ff",
    fontSize: 21,
    fontWeight: "900",
    textAlign: "center",
  },
  message: {
    color: "#aeb8d7",
    fontSize: 15,
    fontWeight: "600",
    lineHeight: 22,
    textAlign: "center",
    marginTop: 10,
  },
  actionsScroll: {
    alignSelf: "stretch",
    marginTop: 20,
    maxHeight: 280,
  },
  actions: {
    gap: 10,
  },
  actionsRow: {
    flexDirection: "row",
  },
  actionButton: {
    minHeight: 50,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(111, 124, 170, 0.5)",
    backgroundColor: "rgba(18, 25, 52, 0.9)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  actionButtonRow: {
    flex: 1,
  },
  primaryButton: {
    borderColor: "rgba(57, 231, 255, 0.84)",
    backgroundColor: "#39e7ff",
  },
  cancelButton: {
    backgroundColor: "rgba(16, 22, 46, 0.82)",
  },
  destructiveButton: {
    borderColor: "rgba(255, 100, 122, 0.76)",
    backgroundColor: "rgba(255, 100, 122, 0.13)",
  },
  actionText: {
    color: "#f4f8ff",
    fontSize: 16,
    fontWeight: "900",
  },
  primaryText: {
    color: "#06111f",
  },
  cancelText: {
    color: "#aeb8d7",
  },
  destructiveText: {
    color: "#ff647a",
  },
});
