import { Room, RoomStore } from "./rooms.js";
import { query } from "../db.js";

// 匹配器：按游戏维护等待队列，将两名玩家配对进房间。
export class Matchmaker {
  constructor({ send }) {
    this.queues = new Map(); // game -> ws[]
    this.rooms = new RoomStore();
    this.send = send; // (ws, msg) => void
  }

  _queueFor(game) {
    if (!this.queues.has(game)) this.queues.set(game, []);
    return this.queues.get(game);
  }

  removeFromQueue(ws) {
    for (const [, q] of this.queues) {
      const i = q.indexOf(ws);
      if (i >= 0) {
        q.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  // 取消匹配
  cancel(ws) {
    this.removeFromQueue(ws);
    this.send(ws, { type: "match_cancelled" });
  }

  // 发起匹配
  findMatch(ws, game) {
    const meta = ws.meta;
    // 已在房间则忽略
    if (meta.roomId) {
      this.send(ws, { type: "error", message: "已在对局中" });
      return;
    }
    // 若已在队列，先移除（避免重复）
    this.removeFromQueue(ws);
    const queue = this._queueFor(game);
    // 找一名不同用户的等待者
    const idx = queue.findIndex(
      (c) => c !== ws && c.readyState === c.OPEN && c.meta.userId !== meta.userId,
    );
    if (idx >= 0) {
      const opponent = queue.splice(idx, 1)[0];
      this._createRoom(ws, opponent, game);
    } else {
      queue.push(ws);
      this.send(ws, { type: "waiting", game });
    }
  }

  _createRoom(a, b, game) {
    const room = new Room(
      game,
      { ws: a, userId: a.meta.userId, nickname: a.meta.nickname },
      { ws: b, userId: b.meta.userId, nickname: b.meta.nickname },
    );
    this.rooms.set(room);
    a.meta.roomId = room.id;
    b.meta.roomId = room.id;

    this.send(a, {
      type: "game_start",
      color: "black",
      game,
      opponent: { id: b.meta.userId, nickname: b.meta.nickname },
    });
    this.send(b, {
      type: "game_start",
      color: "white",
      game,
      opponent: { id: a.meta.userId, nickname: a.meta.nickname },
    });
  }

  // 处理一步落子消息（转发给对手，严格回合制下校验轮次）
  handleMove(ws, msg) {
    const room = ws.meta.roomId ? this.rooms.get(ws.meta.roomId) : null;
    if (!room) return;
    if (!room.applyMove(ws)) return; // 非当前回合，丢弃
    const opponent = room.getOpponent(ws);
    if (opponent && opponent.ws.readyState === opponent.ws.OPEN) {
      this.send(opponent.ws, { ...msg });
    }
  }

  handlePhrase(ws, key) {
    const room = ws.meta.roomId ? this.rooms.get(ws.meta.roomId) : null;
    if (!room) return;
    const opponent = room.getOpponent(ws);
    if (opponent && opponent.ws.readyState === opponent.ws.OPEN) {
      this.send(opponent.ws, { type: "phrase", key });
    }
  }

  handleRestartOffer(ws) {
    const room = ws.meta.roomId ? this.rooms.get(ws.meta.roomId) : null;
    if (!room) return;
    room.markRestart(ws);
    const opponent = room.getOpponent(ws);
    if (opponent && opponent.ws.readyState === opponent.ws.OPEN) {
      this.send(opponent.ws, { type: "restart_offer" });
    }
  }

  handleRestartAccept(ws) {
    const room = ws.meta.roomId ? this.rooms.get(ws.meta.roomId) : null;
    if (!room) return;
    const both = room.markRestart(ws);
    if (both) {
      room.resetForRestart();
      room.players.forEach((p) => {
        if (p.ws.readyState === p.ws.OPEN)
          this.send(p.ws, { type: "restart_accepted" });
      });
    }
  }

  // 对局结束：记录战绩并通知
  handleGameOver(ws, winnerColor) {
    const room = ws.meta.roomId ? this.rooms.get(ws.meta.roomId) : null;
    if (!room) return;
    const record = room.finish(winnerColor);
    if (record) {
      recordMatch(record).catch((e) => console.error("[match] 记录战绩失败", e.message));
    }
    const opponent = room.getOpponent(ws);
    if (opponent && opponent.ws.readyState === opponent.ws.OPEN) {
      this.send(opponent.ws, { type: "game_over", winner: winnerColor });
    }
    this.rooms.delete(room.id);
  }

  // 离开 / 断线：清理队列与房间
  leave(ws) {
    this.removeFromQueue(ws);
    const roomId = ws.meta.roomId;
    if (!roomId) return;
    const room = this.rooms.get(roomId);
    if (!room) return;
    const opponent = room.getOpponent(ws);
    if (opponent && opponent.ws.readyState === opponent.ws.OPEN) {
      this.send(opponent.ws, { type: "opponent_left" });
      opponent.ws.meta.roomId = null;
    }
    // 若尚未结束，记一笔未分胜负
    if (!room.finished) {
      const record = room.finish(null);
      if (record)
        recordMatch(record).catch((e) =>
          console.error("[match] 记录战绩失败", e.message),
        );
    }
    this.rooms.delete(roomId);
    ws.meta.roomId = null;
  }
}

// 写入对战战绩
async function recordMatch(record) {
  await query(
    `INSERT INTO match_history (game_id, player1_id, player2_id, winner_id, duration_sec)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      record.gameId,
      record.player1Id,
      record.player2Id,
      record.winnerId,
      record.durationSec,
    ],
  );
}
