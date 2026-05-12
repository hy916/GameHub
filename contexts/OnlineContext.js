import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

const OnlineContext = createContext(null);

const DEFAULT_PORT = "3001";
const DEFAULT_IP = "31.45";

export function OnlineProvider({ children }) {
  const [status, setStatus] = useState("idle"); // idle | connecting | connected | matching | playing
  const [serverIp, setServerIp] = useState(DEFAULT_IP);
  const [serverPort, setServerPort] = useState(DEFAULT_PORT);
  const [myColor, setMyColor] = useState(null);
  const [opponentLeft, setOpponentLeft] = useState(false);
  const [restartOffered, setRestartOffered] = useState(false);
  const [restartSent, setRestartSent] = useState(false);

  const wsRef = useRef(null);
  const gameTypeRef = useRef(null);
  const onMoveRef = useRef(null);
  const onGameStartRef = useRef(null);
  const onGameOverRef = useRef(null);
  const onPhraseRef = useRef(null);
  const statusRef = useRef(status);
  statusRef.current = status;

  // Build server URL from IP + port
  const serverUrl = `ws://192.168.${serverIp}:${serverPort}`;

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (wsRef.current) {
        try { wsRef.current.close(); } catch {}
        wsRef.current = null;
      }
    };
  }, []);

  const connect = useCallback(() => {
    if (wsRef.current) {
      try { wsRef.current.close(); } catch {}
    }

    setStatus("connecting");
    setOpponentLeft(false);
    setRestartOffered(false);
    setRestartSent(false);

    const ws = new WebSocket(serverUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setStatus("connected");
    };

    ws.onmessage = (event) => {
      let data;
      try { data = JSON.parse(event.data); } catch { return; }

      switch (data.type) {
        case "waiting":
          setStatus("matching");
          break;

        case "game_start":
          setMyColor(data.color);
          setStatus("playing");
          setOpponentLeft(false);
          setRestartOffered(false);
          setRestartSent(false);
          if (onGameStartRef.current) onGameStartRef.current(data);
          break;

        case "phrase":
          if (onPhraseRef.current) onPhraseRef.current(data);
          break;

        case "move":
          if (onMoveRef.current) onMoveRef.current(data);
          break;

        case "game_over":
          if (onGameOverRef.current) onGameOverRef.current(data);
          break;

        case "opponent_left":
          setOpponentLeft(true);
          break;

        case "restart_offer":
          setRestartOffered(true);
          break;

        case "restart_accepted":
          setRestartOffered(false);
          setRestartSent(false);
          if (onGameStartRef.current) onGameStartRef.current({ color: myColor });
          break;
      }
    };

    ws.onerror = () => {
      setStatus("idle");
      disconnect();
    };

    ws.onclose = () => {
      if (statusRef.current !== "idle") setStatus("idle");
      wsRef.current = null;
    };
  }, [serverUrl]);

  const disconnect = useCallback(() => {
    if (wsRef.current) {
      try { wsRef.current.send(JSON.stringify({ type: "leave" })); } catch {}
      try { wsRef.current.close(); } catch {}
      wsRef.current = null;
    }
    setStatus("idle");
    setMyColor(null);
    setOpponentLeft(false);
    setRestartOffered(false);
    setRestartSent(false);
    gameTypeRef.current = null;
  }, []);

  const joinGame = useCallback((gameType, callbacks) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return false;

    gameTypeRef.current = gameType;
    onMoveRef.current = callbacks.onMove || null;
    onGameStartRef.current = callbacks.onGameStart || null;
    onGameOverRef.current = callbacks.onGameOver || null;
    onPhraseRef.current = callbacks.onPhrase || null;

    setStatus("matching");
    setOpponentLeft(false);
    setRestartOffered(false);
    setRestartSent(false);

    wsRef.current.send(JSON.stringify({ type: "find_match", game: gameType }));
    return true;
  }, []);

  const cancelMatch = useCallback(() => {
    if (wsRef.current) {
      try { wsRef.current.send(JSON.stringify({ type: "cancel_match" })); } catch {}
    }
    setStatus("connected");
    gameTypeRef.current = null;
  }, []);

  const sendPhrase = useCallback((key) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "phrase", key }));
    }
  }, []);

  const sendMsg = useCallback((msg) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  }, []);

  const sendMove = useCallback((row, col, win) => {
    sendMsg({ type: "move", row, col, win: !!win });
  }, [sendMsg]);

  const leaveGame = useCallback(() => {
    if (wsRef.current) {
      try { wsRef.current.send(JSON.stringify({ type: "leave" })); } catch {}
    }
    setStatus("connected");
    setMyColor(null);
    setOpponentLeft(false);
    setRestartOffered(false);
    setRestartSent(false);
    gameTypeRef.current = null;
  }, []);

  const offerRestart = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      setRestartSent(true);
      wsRef.current.send(JSON.stringify({ type: "restart_offer" }));
    }
  }, []);

  const acceptRestart = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      setRestartOffered(false);
      setRestartSent(false);
      wsRef.current.send(JSON.stringify({ type: "restart_accept" }));
    }
  }, []);

  return (
    <OnlineContext.Provider
      value={{
        status,
        serverIp,
        serverPort,
        serverUrl,
        myColor,
        opponentLeft,
        restartOffered,
        restartSent,
        setServerIp,
        setServerPort,
        connect,
        disconnect,
        joinGame,
        cancelMatch,
        sendMove,
        leaveGame,
        offerRestart,
        acceptRestart,
        sendPhrase,
        sendMsg,
      }}
    >
      {children}
    </OnlineContext.Provider>
  );
}

export function useOnline() {
  const ctx = useContext(OnlineContext);
  if (!ctx) throw new Error("useOnline must be used within OnlineProvider");
  return ctx;
}
