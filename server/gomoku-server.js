const http = require('http');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3001;

const server = http.createServer((_req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('GameHub Server Running\n');
});

const wss = new WebSocketServer({ server });

const waitingQueues = {};
const rooms = new Map();
let roomIdCounter = 0;

function send(ws, msg) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    let data;
    try { data = JSON.parse(raw); } catch { return; }

    switch (data.type) {
      case 'find_match': {
        const room = rooms.get(ws.roomId);
        if (room) { send(ws, { type: 'error', message: '已在对局中' }); return; }

        const game = data.game || 'gomoku';

        if (!waitingQueues[game]) waitingQueues[game] = [];
        const queue = waitingQueues[game];

        const oppIdx = queue.findIndex((w) => w !== ws && w.readyState === w.OPEN);

        if (oppIdx >= 0) {
          const opponent = queue.splice(oppIdx, 1)[0];
          const roomId = ++roomIdCounter;
          const newRoom = {
            id: roomId,
            game,
            turn: 'black',
            players: [
              { ws: opponent, color: 'black', restart: false },
              { ws, color: 'white', restart: false },
            ],
          };
          rooms.set(roomId, newRoom);

          // Store room and color on BOTH ws objects
          opponent.roomId = roomId;
          opponent.myColor = 'black';
          ws.roomId = roomId;
          ws.myColor = 'white';

          send(opponent, { type: 'game_start', color: 'black', game });
          send(ws, { type: 'game_start', color: 'white', game });
        } else {
          queue.push(ws);
          send(ws, { type: 'waiting', game });
        }
        break;
      }

      case 'phrase': {
        const room = rooms.get(ws.roomId);
        if (!room) return;
        const opponent = room.players.find((p) => p.ws !== ws);
        if (opponent && opponent.ws.readyState === opponent.ws.OPEN) {
          send(opponent.ws, { type: 'phrase', key: data.key });
        }
        break;
      }

      case 'move': {
        const room = rooms.get(ws.roomId);
        if (!room) return;

        const opponent = room.players.find((p) => p.ws !== ws);
        if (!opponent || opponent.ws.readyState !== opponent.ws.OPEN) return;

        // Validate turn for simple alternating board games. Othello can skip turns,
        // and blackjack carries its own action/state protocol inside move messages.
        if (room.game !== 'othello' && room.game !== 'blackjack') {
          if (room.turn && ws.myColor !== room.turn) return;
          room.turn = ws.myColor === 'black' ? 'white' : 'black';
        }

        // 转发所有字段（兼容五子棋row/col和斗兽棋fromRow/fromCol/toRow/toCol）
        send(opponent.ws, { ...data });
        if (data.win) {
          room.turn = null;
          send(opponent.ws, { type: 'game_over', winner: ws.myColor });
        }
        break;
      }

      case 'restart_offer': {
        const room = rooms.get(ws.roomId);
        if (!room) return;
        const me = room.players.find((p) => p.ws === ws);
        if (me) me.restart = true;
        const opponent = room.players.find((p) => p.ws !== ws);
        send(opponent.ws, { type: 'restart_offer' });
        break;
      }

      case 'restart_accept': {
        const room = rooms.get(ws.roomId);
        if (!room) return;
        const me = room.players.find((p) => p.ws === ws);
        if (me) me.restart = true;
        const bothReady = room.players.every((p) => p.restart);
        if (bothReady) {
          room.players.forEach((p) => { p.restart = false; });
          room.turn = 'black';
          room.players.forEach((p) => send(p.ws, { type: 'restart_accepted' }));
        }
        break;
      }

      case 'cancel_match': {
        for (const queue of Object.values(waitingQueues)) {
          const idx = queue.indexOf(ws);
          if (idx >= 0) { queue.splice(idx, 1); break; }
        }
        send(ws, { type: 'match_cancelled' });
        break;
      }

      case 'leave': {
        const room = rooms.get(ws.roomId);
        if (room) {
          const opponent = room.players.find((p) => p.ws !== ws);
          if (opponent && opponent.ws.readyState === opponent.ws.OPEN) {
            send(opponent.ws, { type: 'opponent_left' });
            opponent.ws.roomId = null;
            opponent.ws.myColor = null;
          }
          rooms.delete(room.id);
          ws.roomId = null;
          ws.myColor = null;
        }
        break;
      }
    }
  });

  ws.on('close', () => {
    for (const queue of Object.values(waitingQueues)) {
      const idx = queue.indexOf(ws);
      if (idx >= 0) { queue.splice(idx, 1); break; }
    }

    const room = rooms.get(ws.roomId);
    if (room) {
      const opponent = room.players.find((p) => p.ws !== ws);
      if (opponent && opponent.ws.readyState === opponent.ws.OPEN) {
        send(opponent.ws, { type: 'opponent_left' });
        opponent.ws.roomId = null;
        opponent.ws.myColor = null;
      }
      rooms.delete(room.id);
    }
  });

  ws.on('error', () => {});
});

server.listen(PORT, () => {
  console.log(`GameHub server running on port ${PORT}`);
});
