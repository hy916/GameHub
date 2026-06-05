import React from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { GAME_CONFIG } from "../constants/config";
import { CardTile } from "./CardTile";

const boardWidth =
  GAME_CONFIG.boardColumns * GAME_CONFIG.sceneUnit +
  GAME_CONFIG.boardPadding * 2;
const boardHeight =
  GAME_CONFIG.boardRows * GAME_CONFIG.sceneUnit + GAME_CONFIG.boardPadding * 2;

export function GameBoard({ tiles, onPick, onLockedPress }) {
  const { width: screenWidth } = useWindowDimensions();
  const scale = Math.min(1, (screenWidth - 28) / (boardWidth + 24));
  const activeTiles = tiles.filter((tile) => tile.status === 0);

  return (
    <View
      style={[
        styles.boardFrame,
        {
          width: (boardWidth + 24) * scale,
          height: (boardHeight + 26) * scale,
        },
      ]}
    >
      <View
        style={[
          styles.boardScale,
          {
            width: boardWidth + 24,
            height: boardHeight + 26,
            transform: [{ scale }],
          },
        ]}
      >
        <View
          style={[styles.board, { width: boardWidth, height: boardHeight }]}
        >
          {activeTiles.map((tile) => (
            <CardTile
              key={tile.id}
              tile={{
                ...tile,
                x: tile.x + GAME_CONFIG.boardPadding,
                y: tile.y + GAME_CONFIG.boardPadding,
              }}
              zIndex={tiles.findIndex((item) => item.id === tile.id) + 1}
              onPick={onPick}
              onLockedPress={onLockedPress}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  boardFrame: {
    alignSelf: "center",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 12,
    borderRadius: 24,
    overflow: "hidden",
  },
  boardScale: {
    alignItems: "center",
    justifyContent: "center",
  },
  board: {
    position: "relative",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "rgba(80, 153, 255, 0.24)",
    backgroundColor: "rgba(4, 9, 28, 0.62)",
  },
});
