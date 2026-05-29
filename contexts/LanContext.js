import TcpSocket from "react-native-tcp-socket";
import UdpSocket from "react-native-udp";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

const LanContext = createContext(null);

const TCP_PORT = 3456;
const UDP_PORT = 3457;
const DISCOVERY_MSG = "GAMEHUB_ROOM";

function getBroadcastIp(ip) {
  const parts = ip.split(".");
  if (parts.length !== 4) return "255.255.255.255";
  parts[3] = "255";
  return parts.join(".");
}

function getLocalIp() {
  return new Promise((resolve) => {
    try {
      const socket = TcpSocket.createConnection({ port: 80, host: "8.8.8.8" }, () => {
        const addr = socket.address();
        socket.destroy();
        resolve(addr?.address || "");
      });
      socket.on("error", () => resolve(""));
      setTimeout(() => resolve(""), 2000);
    } catch {
      resolve("");
    }
  });
}

export function LanProvider({ children }) {
  const [status, setStatus] = useState("idle");
  const [isHost, setIsHost] = useState(false);
  const [localIp, setLocalIp] = useState("");
  const [myColor, setMyColor] = useState(null);
  const [opponentLeft, setOpponentLeft] = useState(false);
  const [restartOffered, setRestartOffered] = useState(false);
  const [restartSent, setRestartSent] = useState(false);
  const [discoveredRooms, setDiscoveredRooms] = useState([]);
  const [discoveryActive, setDiscoveryActive] = useState(false);

  const serverRef = useRef(null);
  const clientSocketRef = useRef(null);
  const discoveryUdpRef = useRef(null);
  const broadcastUdpRef = useRef(null);
  const broadcastTimerRef = useRef(null);
  const gameTypeRef = useRef(null);
  const onMoveRef = useRef(null);
  const onGameStartRef = useRef(null);
  const onGameOverRef = useRef(null);
  const onPhraseRef = useRef(null);
  const statusRef = useRef(status);
  statusRef.current = status;
  const myColorRef = useRef(myColor);
  myColorRef.current = myColor;
  const discoveredRef = useRef([]);
  const hostBuffRef = useRef("");
  const clientBuffRef = useRef("");

  const closeDiscoveryUdp = useCallback(() => {
    if (discoveryUdpRef.current) {
      try { discoveryUdpRef.current.close(); } catch {}
      discoveryUdpRef.current = null;
    }
    setDiscoveryActive(false);
  }, []);

  const closeBroadcastUdp = useCallback(() => {
    if (broadcastTimerRef.current) {
      clearInterval(broadcastTimerRef.current);
      broadcastTimerRef.current = null;
    }
    if (broadcastUdpRef.current) {
      try { broadcastUdpRef.current.close(); } catch {}
      broadcastUdpRef.current = null;
    }
  }, []);

  const startDiscovery = useCallback(() => {
    if (discoveryUdpRef.current) {
      discoveredRef.current = [];
      setDiscoveredRooms([]);
      return;
    }

    try {
      const udp = UdpSocket.createSocket("udp4");
      discoveryUdpRef.current = udp;

      udp.bind(UDP_PORT);

      udp.on("message", (msg, rinfo) => {
        const text = typeof msg === "string" ? msg : String(msg);
        if (text === DISCOVERY_MSG && rinfo.address !== localIp) {
          const exists = discoveredRef.current.find((r) => r.ip === rinfo.address);
          if (!exists) {
            discoveredRef.current = [...discoveredRef.current, { ip: rinfo.address, foundAt: Date.now() }];
            setDiscoveredRooms([...discoveredRef.current]);
          }
        }
      });

      udp.on("error", () => {
        closeDiscoveryUdp();
      });

      setDiscoveryActive(true);
    } catch {}
  }, [localIp, closeDiscoveryUdp]);

  const refreshDiscovery = useCallback(() => {
    discoveredRef.current = [];
    setDiscoveredRooms([]);
  }, []);

  const startBroadcast = useCallback((ip) => {
    closeBroadcastUdp();
    try {
      const broadcast = getBroadcastIp(ip);
      const udp = UdpSocket.createSocket("udp4");
      broadcastUdpRef.current = udp;

      udp.bind(UDP_PORT + 1);

      udp.on("listening", () => {
        try { udp.setBroadcast(true); } catch {}
        broadcastTimerRef.current = setInterval(() => {
          try { udp.send(DISCOVERY_MSG, 0, DISCOVERY_MSG.length, UDP_PORT, broadcast); } catch {}
        }, 1500);
      });

      udp.on("error", () => {
        closeBroadcastUdp();
      });
    } catch {}
  }, [closeBroadcastUdp]);

  const disconnect = useCallback(() => {
    closeBroadcastUdp();
    closeDiscoveryUdp();
    discoveredRef.current = [];
    if (clientSocketRef.current) {
      try { clientSocketRef.current.destroy(); } catch {}
      clientSocketRef.current = null;
    }
    if (serverRef.current) {
      try { serverRef.current.close(); } catch {}
      serverRef.current = null;
    }
    setStatus("idle");
    setIsHost(false);
    setMyColor(null);
    setOpponentLeft(false);
    setRestartOffered(false);
    setRestartSent(false);
    setDiscoveredRooms([]);
    gameTypeRef.current = null;
    hostBuffRef.current = "";
    clientBuffRef.current = "";
  }, [closeBroadcastUdp, closeDiscoveryUdp]);

  useEffect(() => {
    getLocalIp().then((ip) => { if (ip) setLocalIp(ip); });
    return () => disconnect();
  }, [disconnect]);

  const sendToClient = useCallback((msg) => {
    const data = JSON.stringify(msg) + "\n";
    if (clientSocketRef.current) {
      try { clientSocketRef.current.write(data); } catch {}
    }
  }, []);

  const sendToHost = useCallback((msg) => {
    const data = JSON.stringify(msg) + "\n";
    if (clientSocketRef.current) {
      try { clientSocketRef.current.write(data); } catch {}
    }
  }, []);

  const processMessage = useCallback((msg) => {
    switch (msg.type) {
      case "game_start": {
        const color = msg.color;
        if (color === "black" || color === "white") {
          setMyColor(color);
        }
        setStatus("playing");
        setOpponentLeft(false);
        setRestartOffered(false);
        setRestartSent(false);
        if (onGameStartRef.current) {
          onGameStartRef.current({ color });
        }
        break;
      }

      case "find_match": {
        gameTypeRef.current = msg.game;
        setStatus("matching");
        if (isHost) {
          sendToClient({ type: "game_start", color: "white" });
          setMyColor("black");
          setStatus("playing");
          setOpponentLeft(false);
          setRestartOffered(false);
          setRestartSent(false);
          if (onGameStartRef.current) {
            onGameStartRef.current({ color: "black" });
          }
        }
        break;
      }

      case "move":
        if (onMoveRef.current) onMoveRef.current(msg);
        break;

      case "game_over":
        if (onGameOverRef.current) onGameOverRef.current(msg);
        break;

      case "phrase":
        if (onPhraseRef.current) onPhraseRef.current(msg);
        break;

      case "leave":
        setOpponentLeft(true);
        break;

      case "restart_offer":
        setRestartOffered(true);
        break;

      case "restart_accepted":
        setRestartOffered(false);
        setRestartSent(false);
        if (onGameStartRef.current) {
          onGameStartRef.current({ color: myColorRef.current });
        }
        break;
    }
  }, [isHost, sendToClient]);

  const handleHostData = useCallback((raw) => {
    const data = typeof raw === "string" ? raw : String(raw);
    hostBuffRef.current += data;

    let idx;
    while ((idx = hostBuffRef.current.indexOf("\n")) !== -1) {
      const line = hostBuffRef.current.slice(0, idx);
      hostBuffRef.current = hostBuffRef.current.slice(idx + 1);
      if (!line) continue;

      let msg;
      try { msg = JSON.parse(line); } catch { continue; }

      processMessage(msg);
    }
  }, [processMessage]);

  const handleClientData = useCallback((raw) => {
    const data = typeof raw === "string" ? raw : String(raw);
    clientBuffRef.current += data;

    let idx;
    while ((idx = clientBuffRef.current.indexOf("\n")) !== -1) {
      const line = clientBuffRef.current.slice(0, idx);
      clientBuffRef.current = clientBuffRef.current.slice(idx + 1);
      if (!line) continue;

      let msg;
      try { msg = JSON.parse(line); } catch { continue; }

      processMessage(msg);
    }
  }, [processMessage]);

  const startHost = useCallback((ip) => {
    disconnect();
    const hostIp = ip || localIp;
    const server = TcpSocket.createServer((socket) => {
      clientSocketRef.current = socket;

      socket.on("data", (data) => handleHostData(data));

      socket.on("error", () => {
        clientSocketRef.current = null;
        setOpponentLeft(true);
      });

      socket.on("close", () => {
        clientSocketRef.current = null;
        setOpponentLeft(true);
      });

      if (statusRef.current === "matching") {
        sendToClient({ type: "game_start", color: "white" });
        setMyColor("black");
        setStatus("playing");
        setOpponentLeft(false);
        setRestartOffered(false);
        setRestartSent(false);
        if (onGameStartRef.current) {
          onGameStartRef.current({ color: "black" });
        }
      }
    });

    server.on("error", () => {
      setStatus("idle");
      setIsHost(false);
    });

    server.listen({ port: TCP_PORT, host: "0.0.0.0" }, () => {
      serverRef.current = server;
      setIsHost(true);
      setStatus("connected");
      if (hostIp) {
        setLocalIp(hostIp);
        startBroadcast(hostIp);
      }
    });
  }, [disconnect, handleHostData, localIp, startBroadcast]);

  const joinHost = useCallback((hostIp) => {
    disconnect();
    const client = TcpSocket.createConnection({ port: TCP_PORT, host: hostIp }, () => {
      setIsHost(false);
      setStatus("connected");
    });

    client.on("data", (data) => handleClientData(data));
    client.on("error", () => { setStatus("idle"); disconnect(); });
    client.on("close", () => { setStatus("idle"); disconnect(); });

    clientSocketRef.current = client;
  }, [disconnect, handleClientData]);

  const joinGame = useCallback((gameType, callbacks) => {
    if (!clientSocketRef.current && !isHost) return false;
    gameTypeRef.current = gameType;
    onMoveRef.current = callbacks.onMove || null;
    onGameStartRef.current = callbacks.onGameStart || null;
    onGameOverRef.current = callbacks.onGameOver || null;
    onPhraseRef.current = callbacks.onPhrase || null;
    setOpponentLeft(false);
    setRestartOffered(false);
    setRestartSent(false);

    if (isHost) {
      const client = clientSocketRef.current;
      if (client) {
        sendToClient({ type: "game_start", color: "white" });
        setMyColor("black");
        setStatus("playing");
        if (onGameStartRef.current) {
          onGameStartRef.current({ color: "black" });
        }
      } else {
        setStatus("matching");
      }
    } else {
      setStatus("matching");
      sendToHost({ type: "find_match", game: gameType });
    }
    return true;
  }, [isHost, sendToClient, sendToHost]);

  const cancelMatch = useCallback(() => {
    sendToClient({ type: "cancel_match" });
    setStatus("connected");
    gameTypeRef.current = null;
  }, [sendToClient]);

  const sendMsg = useCallback((msg) => {
    if (isHost) {
      sendToClient(msg);
    } else {
      sendToHost(msg);
    }
  }, [isHost, sendToClient, sendToHost]);

  const sendMove = useCallback((row, col, win) => {
    sendMsg({ type: "move", row, col, win: !!win });
  }, [sendMsg]);

  const sendPhrase = useCallback((key) => {
    sendMsg({ type: "phrase", key });
  }, [sendMsg]);

  const leaveGame = useCallback(() => {
    sendMsg({ type: "leave" });
    setStatus("connected");
    setMyColor(null);
    setOpponentLeft(false);
    setRestartOffered(false);
    setRestartSent(false);
    gameTypeRef.current = null;
  }, [sendMsg]);

  const offerRestart = useCallback(() => {
    setRestartSent(true);
    sendMsg({ type: "restart_offer" });
  }, [sendMsg]);

  const acceptRestart = useCallback(() => {
    setRestartOffered(false);
    setRestartSent(false);
    sendMsg({ type: "restart_accept" });
  }, [sendMsg]);

  return (
    <LanContext.Provider
      value={{
        status,
        isHost,
        localIp,
        setLocalIp,
        myColor,
        opponentLeft,
        restartOffered,
        restartSent,
        discoveredRooms,
        discoveryActive,
        startDiscovery,
        refreshDiscovery,
        startHost,
        joinHost,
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
    </LanContext.Provider>
  );
}

export function useLan() {
  const ctx = useContext(LanContext);
  if (!ctx) throw new Error("useLan must be used within LanProvider");
  return ctx;
}
