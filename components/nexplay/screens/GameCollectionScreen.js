import { FlatList, Text, useWindowDimensions, View } from "react-native";

import { Background, GameCard, ScreenNav } from "../components";
import { getGridCardStyle, getNexplayLayout } from "../responsive";
import styles from "../styles";

function GameCollectionScreen({
  title,
  games,
  emptyText,
  openGameDetail,
  onBack,
}) {
  const { width, height } = useWindowDimensions();
  const layout = getNexplayLayout(width, height);
  const cardStyle = getGridCardStyle(layout.gridColumns);

  return (
    <Background edges={["bottom"]}>
      <ScreenNav title={title} onBack={onBack} />
      <FlatList
        key={`collection-${layout.gridColumns}`}
        data={games}
        keyExtractor={(game) => game.id}
        numColumns={layout.gridColumns}
        style={styles.collectionScroll}
        contentContainerStyle={styles.collectionGrid}
        columnWrapperStyle={styles.libraryRow}
        showsVerticalScrollIndicator={false}
        removeClippedSubviews
        ListEmptyComponent={
          <View style={styles.libraryEmptyWrap}>
            <Text style={styles.libraryEmptyTitle}>{emptyText}</Text>
          </View>
        }
        renderItem={({ item: game }) => (
          <GameCard
            game={game}
            onPress={() => openGameDetail(game)}
            style={cardStyle}
            imageHeight={layout.isTablet ? 132 : 104}
          />
        )}
      />
    </Background>
  );
}

export default GameCollectionScreen;
