// 房间模型：一场在线对局，包含两名玩家与对局状态。
let roomSeq = 0;

export class Room {
  constructor(game, playerA, playerB) {
    this.id = ++roomSeq;
    this.game = game;
    this.players = [
      { ...playerA, color: "black", restart: false },
      { ...playerB, color: "white", restart: false },
    ];
    // 非 othello / blackjack 等接力制游戏走严格回合制；其余放行自由消息
    this.strictTurn = !(game === "othello" || game === "blackjack");
    this.turn = this.strictTurn ? "black" : null;
    this.finished = false;
    this.startedAt = Date.now();
  }

  getPlayer(ws) {
    return this.players.find((p) => p.ws === ws) || null;
  }

  getOpponent(ws) {
    return this.players.find((p) => p.ws !== ws) || null;
  }

  // 处理一步落子：严格回合制下校验轮次并翻转
  applyMove(ws) {
    if (!this.strictTurn || this.finished) return true;
    const me = this.getPlayer(ws);
    if (!me || me.color !== this.turn) return false;
    this.turn = this.turn === "black" ? "white" : "black";
    return true;
  }

  markRestart(ws) {
    const me = this.getPlayer(ws);
    if (me) me.restart = true;
    return this.players.every((p) => p.restart);
  }

  resetForRestart() {
    this.players.forEach((p) => (p.restart = false));
    this.finished = false;
    this.turn = this.strictTurn ? "black" : null;
  }

  finish(winnerColor) {
    if (this.finished) return null;
    this.finished = true;
    const durationSec = Math.round((Date.now() - this.startedAt) / 1000);
    const winner = winnerColor
      ? this.players.find((p) => p.color === winnerColor)
      : null;
    return {
      gameId: this.game,
      player1Id: this.players[0].userId,
      player2Id: this.players[1].userId,
      winnerId: winner ? winner.userId : null,
      durationSec,
    };
  }
}

export class RoomStore {
  constructor() {
    this.rooms = new Map();
  }

  set(room) {
    this.rooms.set(room.id, room);
  }

  get(id) {
    return this.rooms.get(id);
  }

  delete(id) {
    this.rooms.delete(id);
  }
}
