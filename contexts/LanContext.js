import TcpSocket from "react-native-tcp-socket";
import UdpSocket from "react-native-udp";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import * as Network from "expo-network";

import { showAppAlert } from "../components/game/AppAlert";
import { isValidIPv4, isValidRoomCode } from "../utils/network";
import { getPlayerProfile } from "../utils/storage";

const LanContext = createContext(null);

const TCP_PORT = 3456;
const UDP_PORT = 3457;
const DISCOVERY_ROOM_TTL = 6000;
const MAX_DISCOVERED_ROOMS = 40;
const MAX_LAN_MESSAGE_LENGTH = 4096;
const MAX_DISCOVERY_MESSAGE_LENGTH = 512;
const LAN_MESSAGE_TYPES = new Set([
  "game_start",
  "join_request",
  "peer_info",
  "leave_game",
  "move",
  "game_over",
  "phrase",
  "leave",
  "restart_offer",
  "restart_accepted",
  "restart_declined",
  "cancel_match",
  "handshake",
  "handshake_ok",
  "handshake_error",
]);

function clampLanText(value, maxLength, fallback = "") {
  const text = String(value ?? "").trim().replace(/[\r\n]/g, " ");
  return (text || fallback).slice(0, maxLength);
}

function drainSocketMessages(bufferRef, raw, onMessage) {
  const data = typeof raw === "string" ? raw : String(raw);
  if (!data || data.length > MAX_LAN_MESSAGE_LENGTH) {
    bufferRef.current = "";
    return;
  }

  bufferRef.current += data;
  if (bufferRef.current.length > MAX_LAN_MESSAGE_LENGTH) {
    bufferRef.current = "";
    return;
  }

  let index;
  while ((index = bufferRef.current.indexOf("\n")) !== -1) {
    const line = bufferRef.current.slice(0, index);
    bufferRef.current = bufferRef.current.slice(index + 1);
    if (!line || line.length > MAX_LAN_MESSAGE_LENGTH) continue;

    try {
      const message = JSON.parse(line);
      if (
        !message ||
        Array.isArray(message) ||
        typeof message !== "object" ||
        !LAN_MESSAGE_TYPES.has(message.type)
      ) {
        continue;
      }
      onMessage(message);
    } catch {}
  }
}

function encodeSocketMessage(message) {
  try {
    const data = JSON.stringify(message);
    return data.length <= MAX_LAN_MESSAGE_LENGTH ? `${data}\n` : null;
  } catch {
    return null;
  }
}

function getBroadcastIp(ip) {
  if (!isValidIPv4(ip)) return "255.255.255.255";
  const parts = ip.split(".");
  parts[3] = "255";
  return parts.join(".");
}

function getBroadcastTargets(ip) {
  const directed = getBroadcastIp(ip);
  return Array.from(new Set([directed, "255.255.255.255"]));
}

async function getLocalIp() {
  try {
    return await Network.getIpAddressAsync() || "";
  } catch {
    return "";
  }
}

async function getNickname() {
  try {
    const profile = await getPlayerProfile();
    return profile?.nickname || "玩家";
  } catch {
    return "玩家";
  }
}

function decodeUdpMessage(msg) {
  if (typeof msg === "string") return msg;
  if (msg && typeof msg.toString === "function") return msg.toString("utf8");
  return String(msg);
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
  const [peerNickname, setPeerNickname] = useState("");
  const [roomName, setRoomName] = useState("");
  const [roomCode, setRoomCode] = useState("");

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
  const isHostRef = useRef(isHost);
  isHostRef.current = isHost;
  const myColorRef = useRef(myColor);
  myColorRef.current = myColor;
  const discoveredRef = useRef([]);
  const hostBuffRef = useRef("");
  const clientBuffRef = useRef("");
  const hostReadyRef = useRef(false);
  const clientReadyRef = useRef(false);
  const restartPromptVisibleRef = useRef(false);
  const hostRoomCodeRef = useRef("");
  const hostPeerVerifiedRef = useRef(false);
  const clientPeerVerifiedRef = useRef(false);
  const requestedRoomCodeRef = useRef("");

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
      return;
    }

    try {
      const udp = UdpSocket.createSocket("udp4");
      discoveryUdpRef.current = udp;

      udp.bind(UDP_PORT);

      udp.on("message", (msg, rinfo) => {
        const text = decodeUdpMessage(msg);
        if (
          text.length > MAX_DISCOVERY_MESSAGE_LENGTH ||
          !isValidIPv4(rinfo.address) ||
          rinfo.address === localIp
        ) {
          return;
        }
        let parsed;
        try { parsed = JSON.parse(text.trim()); } catch { return; }
        if (!parsed || Array.isArray(parsed) || parsed.type !== "discovery") return;
        const nickname = clampLanText(parsed.nickname, 12, "玩家");
        const roomName = clampLanText(
          parsed.roomName,
          32,
          `${nickname}的对战房间`,
        );
        const exists = discoveredRef.current.find((r) => r.ip === rinfo.address);
        const foundAt = Date.now();
        if (!exists) {
          discoveredRef.current = [
            { ip: rinfo.address, nickname, roomName, foundAt },
            ...discoveredRef.current,
          ].slice(0, MAX_DISCOVERED_ROOMS);
          setDiscoveredRooms([...discoveredRef.current]);
        } else {
          discoveredRef.current = discoveredRef.current.map((room) =>
            room.ip === rinfo.address
              ? { ...room, nickname, roomName, foundAt }
              : room
          );
          setDiscoveredRooms([...discoveredRef.current]);
        }
      });

      udp.on("error", () => {
        closeDiscoveryUdp();
      });

      setDiscoveryActive(true);
    } catch {}
  }, [localIp, closeDiscoveryUdp]);

  const refreshDiscovery = useCallback(() => {
    const now = Date.now();
    const activeRooms = discoveredRef.current.filter(
      (room) => now - room.foundAt < DISCOVERY_ROOM_TTL
    );
    if (activeRooms.length !== discoveredRef.current.length) {
      discoveredRef.current = activeRooms;
      setDiscoveredRooms([...activeRooms]);
    }
  }, []);

  const startBroadcast = useCallback((ip, nextRoomName) => {
    closeBroadcastUdp();
    try {
      const broadcastTargets = getBroadcastTargets(ip);
      const safeRoomName = clampLanText(nextRoomName, 32);
      const udp = UdpSocket.createSocket("udp4");
      broadcastUdpRef.current = udp;

      udp.bind(UDP_PORT + 1);

      udp.on("listening", async () => {
        try { udp.setBroadcast(true); } catch {}
        const sendDiscovery = async () => {
          try {
            const nickname = await getNickname();
            const msg =
              JSON.stringify({
                type: "discovery",
                nickname,
                roomName: safeRoomName || `${nickname}的对战房间`,
              }) + "\n";
            broadcastTargets.forEach((broadcast) => {
              udp.send(msg, undefined, undefined, UDP_PORT, broadcast);
            });
          } catch {}
        };
        sendDiscovery();
        broadcastTimerRef.current = setInterval(sendDiscovery, 1500);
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
    isHostRef.current = false;
    setIsHost(false);
    setMyColor(null);
    setOpponentLeft(false);
    setRestartOffered(false);
    setRestartSent(false);
    restartPromptVisibleRef.current = false;
    setDiscoveredRooms([]);
    setPeerNickname("");
    setRoomName("");
    setRoomCode("");
    gameTypeRef.current = null;
    hostReadyRef.current = false;
    clientReadyRef.current = false;
    hostBuffRef.current = "";
    clientBuffRef.current = "";
    hostRoomCodeRef.current = "";
    hostPeerVerifiedRef.current = false;
    clientPeerVerifiedRef.current = false;
    requestedRoomCodeRef.current = "";
  }, [closeBroadcastUdp, closeDiscoveryUdp]);

  useEffect(() => {
    getLocalIp().then((ip) => { if (ip) setLocalIp(ip); });
    return () => disconnect();
  }, [disconnect]);

  const sendToClient = useCallback((msg) => {
    const data = encodeSocketMessage(msg);
    if (data && clientSocketRef.current) {
      try { clientSocketRef.current.write(data); } catch {}
    }
  }, []);

  const sendToHost = useCallback((msg) => {
    const data = encodeSocketMessage(msg);
    if (data && clientSocketRef.current) {
      try { clientSocketRef.current.write(data); } catch {}
    }
  }, []);

  const tryStartGame = useCallback(() => {
    if (!isHostRef.current) return;
    if (!hostReadyRef.current || !clientReadyRef.current) return;
    sendToClient({ type: "game_start", color: "white" });
    setMyColor("black");
    setStatus("playing");
    setOpponentLeft(false);
    setRestartOffered(false);
    setRestartSent(false);
    if (onGameStartRef.current) {
      onGameStartRef.current({ color: "black" });
    }
  }, [sendToClient]);

  const processMessage = useCallback((msg) => {
    if (!msg || typeof msg !== "object" || !LAN_MESSAGE_TYPES.has(msg.type)) {
      return;
    }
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

      case "join_request": {
        if (isHostRef.current) {
          clientReadyRef.current = true;
          tryStartGame();
        }
        break;
      }

      case "peer_info": {
        const nickname = clampLanText(msg.nickname, 12);
        if (nickname) setPeerNickname(nickname);
        break;
      }

      case "leave_game": {
        setOpponentLeft(true);
        setRestartOffered(false);
        setRestartSent(false);
        setStatus("connected");
        setMyColor(null);
        gameTypeRef.current = null;
        hostReadyRef.current = false;
        clientReadyRef.current = false;
        onMoveRef.current = null;
        onGameStartRef.current = null;
        onGameOverRef.current = null;
        onPhraseRef.current = null;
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
        if (restartPromptVisibleRef.current) break;
        restartPromptVisibleRef.current = true;
        setRestartOffered(true);
        showAppAlert(
          "重新开始请求",
          "对方想再来一局，是否同意？",
          [
            {
              text: "拒绝",
              style: "cancel",
              onPress: () => {
                restartPromptVisibleRef.current = false;
                setRestartOffered(false);
                if (isHostRef.current) {
                  sendToClient({ type: "restart_declined" });
                } else {
                  sendToHost({ type: "restart_declined" });
                }
              },
            },
            {
              text: "同意",
              onPress: () => {
                restartPromptVisibleRef.current = false;
                setRestartOffered(false);
                setRestartSent(false);
                if (isHostRef.current) {
                  sendToClient({ type: "restart_accepted" });
                } else {
                  sendToHost({ type: "restart_accepted" });
                }
                if (onGameStartRef.current) {
                  onGameStartRef.current({ color: myColorRef.current });
                }
              },
            },
          ],
          { cancelable: false },
        );
        break;

      case "restart_accepted":
        restartPromptVisibleRef.current = false;
        setRestartOffered(false);
        setRestartSent(false);
        if (onGameStartRef.current) {
          onGameStartRef.current({ color: myColorRef.current });
        }
        break;

      case "restart_declined":
        restartPromptVisibleRef.current = false;
        setRestartSent(false);
        setRestartOffered(false);
        showAppAlert("重新开始被拒绝", "对方暂时不想重新开始。");
        break;
    }
  }, [sendToClient, sendToHost, tryStartGame]);

  const handleHostData = useCallback((raw) => {
    drainSocketMessages(hostBuffRef, raw, (message) => {
      if (!hostPeerVerifiedRef.current) {
        if (
          message.type === "handshake" &&
          isValidRoomCode(message.roomCode) &&
          message.roomCode === hostRoomCodeRef.current
        ) {
          hostPeerVerifiedRef.current = true;
          sendToClient({ type: "handshake_ok" });
          (async () => {
            try {
              const name = await getNickname();
              sendToClient({ type: "peer_info", nickname: name });
            } catch {}
          })();
          if (statusRef.current === "matching") {
            tryStartGame();
          }
          return;
        }
        sendToClient({ type: "handshake_error" });
        try { clientSocketRef.current?.destroy(); } catch {}
        return;
      }
      processMessage(message);
    });
  }, [processMessage, sendToClient, tryStartGame]);

  const handleClientData = useCallback((raw) => {
    drainSocketMessages(clientBuffRef, raw, (message) => {
      if (!clientPeerVerifiedRef.current) {
        if (message.type !== "handshake_ok") {
          setStatus("idle");
          try { clientSocketRef.current?.destroy(); } catch {}
          return;
        }
        clientPeerVerifiedRef.current = true;
        setStatus("connected");
        (async () => {
          try {
            const name = await getNickname();
            sendToHost({ type: "peer_info", nickname: name });
          } catch {}
        })();
        return;
      }
      processMessage(message);
    });
  }, [processMessage, sendToHost]);

  const startHost = useCallback(async (options = {}) => {
    disconnect();
    setStatus("connecting");
    const nextRoomName = clampLanText(
      options.roomName,
      32,
      "玩家的对战房间",
    );
    const nextRoomCode = String(options.roomCode ?? "").trim();
    if (!isValidRoomCode(nextRoomCode)) {
      setStatus("idle");
      return false;
    }
    setRoomName(nextRoomName);
    setRoomCode(nextRoomCode);
    hostRoomCodeRef.current = nextRoomCode;
    hostPeerVerifiedRef.current = false;

    let hostIp = localIp;
    if (!hostIp) {
      hostIp = await getLocalIp();
      if (hostIp) setLocalIp(hostIp);
    }

    if (!isValidIPv4(hostIp)) {
      setStatus("idle");
      return false;
    }

    const server = TcpSocket.createServer((socket) => {
      if (clientSocketRef.current) {
        try { socket.destroy(); } catch {}
        return;
      }
      clientSocketRef.current = socket;

      socket.on("data", (data) => handleHostData(data));

      socket.on("error", () => {
        clientSocketRef.current = null;
        setOpponentLeft(true);
      });

      socket.on("close", () => {
        clientSocketRef.current = null;
        setOpponentLeft(true);
        setPeerNickname("");
      });

    });

    server.on("error", () => {
      setStatus("idle");
      setIsHost(false);
      serverRef.current = null;
    });

    server.listen({ port: TCP_PORT, host: "0.0.0.0" }, () => {
      serverRef.current = server;
      isHostRef.current = true;
      setIsHost(true);
      setLocalIp(hostIp);
      setStatus("connected");
      startBroadcast(hostIp, nextRoomName);
    });
    return true;
  }, [disconnect, handleHostData, localIp, startBroadcast]);

  const joinHost = useCallback((hostIp, roomCodeInput) => {
    const nextRoomCode = String(roomCodeInput ?? "").trim();
    if (!isValidIPv4(hostIp) || !isValidRoomCode(nextRoomCode)) return false;
    disconnect();
    setStatus("connecting");
    requestedRoomCodeRef.current = nextRoomCode;
    clientPeerVerifiedRef.current = false;
    const client = TcpSocket.createConnection({ port: TCP_PORT, host: hostIp }, () => {
      isHostRef.current = false;
      setIsHost(false);
      const data = encodeSocketMessage({
        type: "handshake",
        roomCode: requestedRoomCodeRef.current,
      });
      if (data) client.write(data);
    });

    client.on("data", (data) => handleClientData(data));
    client.on("error", () => { setStatus("idle"); disconnect(); });
    client.on("close", () => { setStatus("idle"); disconnect(); });

    clientSocketRef.current = client;
    return true;
  }, [disconnect, handleClientData]);

  const joinGame = useCallback((gameType, callbacks) => {
    if (!clientSocketRef.current && !isHostRef.current) return false;

    if (statusRef.current === "playing") return false;

    gameTypeRef.current = gameType;
    onMoveRef.current = callbacks.onMove || null;
    onGameStartRef.current = callbacks.onGameStart || null;
    onGameOverRef.current = callbacks.onGameOver || null;
    onPhraseRef.current = callbacks.onPhrase || null;
    setOpponentLeft(false);
    setRestartOffered(false);
    setRestartSent(false);

    if (isHostRef.current) {
      hostReadyRef.current = true;
      setMyColor(null);
      setStatus("matching");
      tryStartGame();
    } else {
      setMyColor(null);
      setStatus("matching");
      sendToHost({ type: "join_request" });
    }
    return true;
  }, [sendToHost, tryStartGame]);

  const cancelMatch = useCallback(() => {
    sendToClient({ type: "cancel_match" });
    hostReadyRef.current = false;
    clientReadyRef.current = false;
    setStatus("connected");
    gameTypeRef.current = null;
  }, [sendToClient]);

  const sendMsg = useCallback((msg) => {
    if (isHostRef.current) {
      sendToClient(msg);
    } else {
      sendToHost(msg);
    }
  }, [sendToClient, sendToHost]);

  const sendMove = useCallback((row, col, win) => {
    sendMsg({ type: "move", row, col, win: !!win });
  }, [sendMsg]);

  const sendPhrase = useCallback((key) => {
    sendMsg({ type: "phrase", key });
  }, [sendMsg]);

  const leaveGame = useCallback(() => {
    sendMsg({ type: "leave_game" });
    setStatus("connected");
    setMyColor(null);
    setOpponentLeft(false);
    setRestartOffered(false);
    setRestartSent(false);
    gameTypeRef.current = null;
    hostReadyRef.current = false;
    clientReadyRef.current = false;
    onMoveRef.current = null;
    onGameStartRef.current = null;
    onGameOverRef.current = null;
    onPhraseRef.current = null;
  }, [sendMsg]);

  const offerRestart = useCallback(() => {
    setRestartSent(true);
    setRestartOffered(false);
    sendMsg({ type: "restart_offer" });
  }, [sendMsg]);

  const acceptRestart = useCallback(() => {
    restartPromptVisibleRef.current = false;
    setRestartOffered(false);
    setRestartSent(false);
    sendMsg({ type: "restart_accepted" });
    if (onGameStartRef.current) {
      onGameStartRef.current({ color: myColorRef.current });
    }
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
        roomName,
        roomCode,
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
        peerNickname,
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
