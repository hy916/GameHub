import { View, useWindowDimensions } from "react-native";

export function useGameBoardScale(
  boardWidth,
  boardHeight = boardWidth,
  {
    reservedHeight = 220,
    horizontalPadding = 24,
    minScale = 0.45,
    maxScale = 1,
    tabletOnly = false,
  } = {},
) {
  const { width, height } = useWindowDimensions();
  const isTablet = Math.min(width, height) >= 600;
  if (tabletOnly && !isTablet) return 1;

  const availableWidth = Math.max(240, width - horizontalPadding * 2);
  const availableHeight = Math.max(220, height - reservedHeight);
  const scale = Math.min(
    maxScale,
    availableWidth / boardWidth,
    availableHeight / boardHeight,
  );

  return Math.max(minScale, scale);
}

export default function ScaledGameBoard({
  width,
  height = width,
  scale,
  children,
  style,
}) {
  return (
    <View
      style={[
        {
          width: width * scale,
          height: height * scale,
          alignItems: "center",
          justifyContent: "center",
          overflow: "visible",
        },
        style,
      ]}
    >
      <View
        style={{
          width,
          height,
          transform: [{ scale }],
        }}
      >
        {children}
      </View>
    </View>
  );
}
