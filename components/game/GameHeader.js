import { useUiTheme } from "../../contexts/UiThemeContext";
import GameHeaderClassic from "./GameHeaderClassic";
import GameHeaderMinimal from "./GameHeaderMinimal";

/** In-game top bar that follows the active skin (游戏风 neon / 极简风 dark glass). */
export default function GameHeader(props) {
  const { theme } = useUiTheme();
  return theme === "classic" ? (
    <GameHeaderClassic {...props} />
  ) : (
    <GameHeaderMinimal {...props} />
  );
}
