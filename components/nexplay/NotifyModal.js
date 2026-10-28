import { Modal, Pressable, Text, View } from "react-native";

import styles from "./styles";

function NotifyModal({ visible, onClose }) {
  return (
    <Modal visible={visible} animationType="fade" transparent>
      <Pressable style={styles.modalOverlay} onPress={onClose}>
        <View style={styles.noticeCard}>
          <Text style={styles.noticeTitle}>消息中心</Text>
          <Text style={styles.noticeText}>
            本地版暂不提供推送、好友邀请或在线消息。游戏进度保存在当前设备中。
          </Text>
        </View>
      </Pressable>
    </Modal>
  );
}

export default NotifyModal;
