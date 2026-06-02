import { Stack } from "expo-router";
import { useCallback } from "react";

import { useLan } from "../../contexts/LanContext";
import { useExitConfirm } from "../../hooks/useExitConfirm";

export default function GameLayout() {
  const { status: lanStatus, cancelMatch, leaveGame } = useLan();
  const cleanupLanGame = useCallback(() => {
    if (lanStatus === "playing") {
      leaveGame();
    } else if (lanStatus === "matching") {
      cancelMatch();
    }
  }, [cancelMatch, lanStatus, leaveGame]);

  useExitConfirm({ onBeforeExit: cleanupLanGame });

  return <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }} />;
}
