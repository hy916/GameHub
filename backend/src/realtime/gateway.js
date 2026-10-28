import { WebSocketServer } from "ws";
import { verifyAccessToken } from "../lib/jwt.js";
import { Matchmaker } from "./matchmaker.js";
import { queryOne } from "../db.js";

const send = (ws, msg) => {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(msg));
  }
};

// 将 WebSocket 实时网关挂载到 Fastify 的底层 HTTP 服务上。
// 鉴权：连接时通过查询参数 ?token= 携带访问令牌；若未带则在首条 auth 消息中补交。
export function attachRealtime(fastify) {
  const wss = new WebSocketServer({ noServer: true });
  const matchmaker = new Matchmaker({ send });

  fastify.server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname !== "/ws") {
      socket.destroy();
      return;
    }
    const token = url.searchParams.get("token");
    if (token) {
      try {
        const payload = verifyAccessToken(token);
        finishUpgrade(wss, req, socket, head, Number(payload.sub));
      } catch {
        socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
        socket.destroy();
      }
    } else {
      // 未带 token：允许建立连接，等待客户端发送 auth 消息
      wss.handleUpgrade(req, socket, head, (ws) => {
        ws.meta = null;
        wss.emit("connection", ws, req);
      });
    }
  });

  wss.on("connection", (ws) => {
    ws.on("message", (raw) => handleMessage(ws, raw, matchmaker));
    ws.on("close", () => {
      if (ws.meta) matchmaker.leave(ws);
    });
    ws.on("error", () => {});
  });

  return { wss, matchmaker };
}

function finishUpgrade(wss, req, socket, head, userId) {
  wss.handleUpgrade(req, socket, head, (ws) => {
    ws.meta = { userId, nickname: null, roomId: null };
    queryOne("SELECT nickname FROM profiles WHERE user_id = $1", [userId])
      .then((r) => {
        if (r) ws.meta.nickname = r.nickname;
        send(ws, {
          type: "authed",
          user: { id: ws.meta.userId, nickname: ws.meta.nickname },
        });
      })
      .catch(() => {
        send(ws, {
          type: "authed",
          user: { id: ws.meta.userId, nickname: null },
        });
      });
    wss.emit("connection", ws, req);
  });
}

async function handleMessage(ws, raw, matchmaker) {
  let data;
  try {
    data = JSON.parse(raw.toString());
  } catch {
    return;
  }

  // 尚未鉴权：仅处理 auth
  if (!ws.meta) {
    if (data.type === "auth" && typeof data.token === "string") {
      try {
        const payload = verifyAccessToken(data.token);
        ws.meta = { userId: Number(payload.sub), nickname: null, roomId: null };
        const r = await queryOne("SELECT nickname FROM profiles WHERE user_id = $1", [
          ws.meta.userId,
        ]);
        if (r) ws.meta.nickname = r.nickname;
        send(ws, {
          type: "authed",
          user: { id: ws.meta.userId, nickname: ws.meta.nickname },
        });
      } catch {
        send(ws, { type: "error", message: "认证失败" });
        try { ws.close(); } catch {}
      }
    } else {
      send(ws, { type: "error", message: "请先认证" });
    }
    return;
  }

  switch (data.type) {
    case "find_match":
      if (data.game) matchmaker.findMatch(ws, String(data.game));
      break;
    case "cancel_match":
      matchmaker.cancel(ws);
      break;
    case "move":
      matchmaker.handleMove(ws, data);
      break;
    case "phrase":
      if (typeof data.key === "string") matchmaker.handlePhrase(ws, data.key);
      break;
    case "restart_offer":
      matchmaker.handleRestartOffer(ws);
      break;
    case "restart_accept":
      matchmaker.handleRestartAccept(ws);
      break;
    case "game_over":
      matchmaker.handleGameOver(ws, data.winner);
      break;
    case "leave":
      matchmaker.leave(ws);
      ws.meta.roomId = null;
      break;
    default:
      // 忽略未知消息类型
      break;
  }
}
