import { Ionicons } from "@expo/vector-icons";
import { Image, ScrollView, Text, TouchableOpacity, View } from "react-native";

import { Background, Gradient } from "../components";
import { art, ranking } from "../constants";
import styles from "../styles";

function RankingScreen({ profile, setScreen }) {
  const profileName = profile?.nickname || "玩家";
  const visibleRanking = ranking.map(([name, score]) => [
    name === "玩家" ? profileName : name,
    score,
  ]);
  const myRankIndex = visibleRanking.findIndex(
    ([name]) => name === profileName,
  );
  return (
    <Background tight>
      <View style={styles.rankHeader}>
        <TouchableOpacity
          onPress={() => setScreen?.("profile")}
          hitSlop={10}
          style={styles.rankBack}
          accessibilityLabel="返回"
        >
          <Ionicons name="chevron-back" size={24} color="#ffffff" />
        </TouchableOpacity>
        <Text style={styles.rankTitle}>排行榜</Text>
        <View style={styles.rankBack} />
      </View>
      <View style={styles.rankTabs}>
        <Gradient style={styles.rankTab} radius={10}>
          <Text style={styles.rankTabText}>全球榜</Text>
        </Gradient>
        <View style={styles.rankTabMuted}>
          <Text style={styles.rankMutedText}>好友榜</Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.rankList}>
        {visibleRanking.map(([name, score], i) => (
          <View
            key={name}
            style={[styles.rankRow, name === profileName && styles.rankMe]}
          >
            <Text style={styles.rankNo}>{i + 1}</Text>
            <Image source={art.avatar} style={styles.rankAvatar} />
            <Text style={styles.rankName}>{name}</Text>
            <Text style={styles.rankScore}>{score}</Text>
          </View>
        ))}
      </ScrollView>
      <View style={styles.myRank}>
        <Text style={styles.myRankText}>我的排名：{myRankIndex + 1}</Text>
        <Text style={styles.myRankScore}>
          {visibleRanking[myRankIndex]?.[1] ?? 0} &gt;
        </Text>
      </View>
    </Background>
  );
}

export default RankingScreen;
