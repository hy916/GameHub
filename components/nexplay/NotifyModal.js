import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";

import { palette } from "../../constants/appleTheme";
import AppleSheet from "../ui/AppleSheet";
import { PrimaryButton } from "./components";
import styles from "./styles";

function NotifyModal({ visible, onClose }) {
  return (
    <AppleSheet visible={visible} onClose={onClose} maxHeightRatio={0.6}>
      <View style={styles.noticeContent}>
        <View style={styles.noticeIconWrap}>
          <Ionicons
            name="notifications-outline"
            size={24}
            color={palette.accent}
          />
        </View>
        <Text style={styles.noticeTitle}>消息中心</Text>
        <Text style={styles.noticeText}>
          本地版暂不提供推送、好友邀请或在线消息。游戏进度保存在当前设备中。
        </Text>
        <PrimaryButton onPress={onClose} style={styles.noticeDoneBtn}>
          知道了
        </PrimaryButton>
      </View>
    </AppleSheet>
  );
}

export default NotifyModal;
