import { Ionicons } from "@expo/vector-icons";
import { FlatList, Image, Text, TouchableOpacity, View } from "react-native";

import { Background } from "../components";
import { getGameImage, neon } from "../constants";
import styles from "../styles";

function GameCollectionScreen({
  title,
  games,
  emptyText,
  openGameDetail,
  onBack,
}) {
  return (
    <Background edges={["top"]}>
      <View style={styles.collectionHeader}>
        <TouchableOpacity onPress={onBack} style={styles.detailIconButton}>
          <Ionicons name="chevron-back" size={28} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.collectionTitle}>{title}</Text>
      </View>
      <FlatList
        data={games}
        keyExtractor={(game) => game.id}
        numColumns={2}
        style={styles.collectionScroll}
        contentContainerStyle={styles.collectionGrid}
        columnWrapperStyle={styles.libraryRow}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <Text style={styles.libraryEmpty}>{emptyText}</Text>
        }
        renderItem={({ item: game }) => (
          <TouchableOpacity
            style={styles.libraryCard}
            onPress={() => openGameDetail(game)}
            activeOpacity={0.82}
          >
            <Image
              source={getGameImage(game)}
              style={styles.libraryImg}
              resizeMethod="resize"
              progressiveRenderingEnabled
              fadeDuration={120}
            />
            <View style={styles.libraryCardBody}>
              <View style={styles.tagRow}>
                <Text style={styles.microTag}>{game.tag}</Text>
                <Text style={styles.microTag}>{game.mode}</Text>
              </View>
              <Text style={styles.libraryName}>{game.title}</Text>
              <View style={styles.ratingRow}>
                <Ionicons name="star" size={12} color={neon.amber} />
                <Text style={styles.ratingText}>{game.score}</Text>
                <Text style={styles.users}>{game.users}</Text>
              </View>
            </View>
          </TouchableOpacity>
        )}
      />
    </Background>
  );
}

export default GameCollectionScreen;

