import { useUiTheme } from "../../contexts/UiThemeContext";
import GameResultOverlayClassic from "./GameResultOverlayClassic";
import GameResultOverlayMinimal from "./GameResultOverlayMinimal";

/** End-of-game result overlay that follows the active skin. */
export default function GameResultOverlay(props) {
  const { theme } = useUiTheme();
  return theme === "classic" ? (
    <GameResultOverlayClassic {...props} />
  ) : (
    <GameResultOverlayMinimal {...props} />
  );
}
