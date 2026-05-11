const http = require('http');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3001;

const server = http.createServer((_req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('Gomoku Server Running\n');
});

const wss = new WebSocketServer({ server });

const waitingQueue = [];

const rooms = new Map();
let roomIdCounter = 0;

function broadcast(ws, msg) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

wss.on('connection', (ws) => {
  let myRoom = null;
  let myColor = null;

  ws.on('message', (raw) => {
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }

    switch (data.type) {
      case 'find_match': {
        if (myRoom) {
          broadcast(ws, { type: 'error', message: '已在对局中' });
          return;
        }

        const opponent = waitingQueue.shift();
        if (opponent && opponent.readyState === opponent.OPEN) {
          const roomId = ++roomIdCounter;
          const room = {
            id: roomId,
            players: [
              { ws: opponent, color: 'black', restart: false },
              { ws, color: 'white', restart: false },
            ],
          };
          rooms.set(roomId, room);
          opponent.roomId = roomId;
          ws.roomId = roomId;
          opponent.myColor = 'black';
          ws.myColor = 'white';
          myRoom = room;
          myColor = 'white';

          broadcast(opponent, { type: 'game_start', color: 'black' });
          broadcast(ws, { type: 'game_start', color: 'white' });
        } else {
          waitingQueue.push(ws);
          broadcast(ws, { type: 'waiting' });
        }
        break;
      }

      case 'move': {
        if (!myRoom) {
          broadcast(ws, { type: 'error', message: '未在对局中' });
          return;
        }
        const opponent = myRoom.players.find((p) => p.ws !== ws);
        if (!opponent || opponent.ws.readyState !== opponent.ws.OPEN) return;

        const expectedColor = myRoom.turn;
        if (expectedColor && myColor !== expectedColor) return;

        myRoom.turn = myColor === 'black' ? 'white' : 'black';

        broadcast(opponent.ws, {
          type: 'move',
          row: data.row,
          col: data.col,
        });

        if (data.win) {
          myRoom.turn = null;
          broadcast(opponent.ws, { type: 'game_over', winner: myColor });
        }
        break;
      }

      case 'restart_offer': {
        if (!myRoom) return;
        const me = myRoom.players.find((p) => p.ws === ws);
        if (me) me.restart = true;

        const opponent = myRoom.players.find((p) => p.ws !== ws);
        broadcast(opponent.ws, { type: 'restart_offer' });
        break;
      }

      case 'restart_accept': {
        if (!myRoom) return;
        const me = myRoom.players.find((p) => p.ws === ws);
        if (me) me.restart = true;

        const bothReady = myRoom.players.every((p) => p.restart);
        if (bothReady) {
          myRoom.players.forEach((p) => {
            p.restart = false;
          });
          myRoom.turn = 'black';
          myRoom.players.forEach((p) => {
            broadcast(p.ws, { type: 'restart_accepted' });
          });
        }
        break;
      }

      case 'cancel_match': {
        const idx = waitingQueue.indexOf(ws);
        if (idx !== -1) {
          waitingQueue.splice(idx, 1);
        }
        broadcast(ws, { type: 'match_cancelled' });
        break;
      }

      case 'leave': {
        if (myRoom) {
          const opponent = myRoom.players.find((p) => p.ws !== ws);
          if (opponent && opponent.ws.readyState === opponent.ws.OPEN) {
            broadcast(opponent.ws, { type: 'opponent_left' });
            opponent.roomId = null;
            opponent.myColor = null;
          }
          rooms.delete(myRoom.id);
          myRoom = null;
          myColor = null;
        }
        break;
      }
    }
  });

  ws.on('close', () => {
    const idx = waitingQueue.indexOf(ws);
    if (idx !== -1) {
      waitingQueue.splice(idx, 1);
    }

    const room = rooms.get(ws.roomId);
    if (room) {
      const opponent = room.players.find((p) => p.ws !== ws);
      if (opponent && opponent.ws.readyState === opponent.ws.OPEN) {
        broadcast(opponent.ws, { type: 'opponent_left' });
        opponent.roomId = null;
        opponent.myColor = null;
      }
      rooms.delete(room.id);
    }
  });

  ws.on('error', () => {});
});

server.listen(PORT, () => {
  console.log(`Gomoku server running on port ${PORT}`);
});
