import { useUiTheme } from "../../contexts/UiThemeContext";
import LanRoomModalClassic from "./LanRoomModalClassic";
import LanRoomModalMinimal from "./LanRoomModalMinimal";

/** LAN room sheet that follows the active skin. */
export default function LanRoomModal(props) {
  const { theme } = useUiTheme();
  return theme === "classic" ? (
    <LanRoomModalClassic {...props} />
  ) : (
    <LanRoomModalMinimal {...props} />
  );
}
