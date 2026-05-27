import { Modal, Pressable, Text, View } from "react-native";

import styles from "./styles";

function NotifyModal({ visible, onClose }) {
  return (
    <Modal visible={visible} animationType="fade" transparent>
      <Pressable style={styles.modalOverlay} onPress={onClose}>
        <View style={styles.noticeCard}>
          <Text style={styles.noticeTitle}>消息中心</Text>
          <Text style={styles.noticeText}>
            今日登录奖励已到账。好友 Tom 邀请你进行一局五子棋。
          </Text>
        </View>
      </Pressable>
    </Modal>
  );
}

export default NotifyModal;

