import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";

const db = new Database("pong.db");
db.exec(`
  CREATE TABLE IF NOT EXISTS matches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    player1 TEXT,
    player2 TEXT,
    winner TEXT,
    score1 INTEGER,
    score2 INTEGER,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
    },
  });

  const PORT = 3000;

  // Game Constants
  const BASE_WIDTH = 800;
  const BASE_HEIGHT = 500;
  const PADDLE_HEIGHT = 80;
  const PADDLE_WIDTH = 6;
  const BALL_SIZE = 8;

  // Game State
  const rooms = new Map();

  io.on("connection", (socket) => {
    console.log("User connected:", socket.id);

    socket.on("join_queue", (nickname) => {
      // Simple matchmaking: find a room with 1 player or create new
      let joined = false;
      for (const [roomId, room] of rooms.entries()) {
        if (room.players.length === 1 && !room.started) {
          room.players.push({ id: socket.id, nickname, paddle: "right", y: 250 });
          socket.join(roomId);
          joined = true;
          room.started = true;
          io.to(roomId).emit("game_start", {
            roomId,
            players: room.players,
            ball: room.ball
          });
          
          // Start game loop for this room
          startGameLoop(roomId);
          break;
        }
      }

      if (!joined) {
        const roomId = `room_${socket.id}`;
        rooms.set(roomId, {
          players: [{ id: socket.id, nickname, paddle: "left", y: BASE_HEIGHT / 2 }],
          ball: { x: BASE_WIDTH / 2, y: BASE_HEIGHT / 2, dx: 4, dy: 4, speed: 4 },
          scores: { left: 0, right: 0 },
          started: false,
          lastUpdate: Date.now()
        });
        socket.join(roomId);
        socket.emit("waiting_for_opponent", { roomId });
      }
    });

    socket.on("move_paddle", ({ roomId, y }) => {
      const room = rooms.get(roomId);
      if (room) {
        const player = room.players.find(p => p.id === socket.id);
        if (player) {
          player.y = y;
          socket.to(roomId).emit("opponent_move", { y });
        }
      }
    });

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.id);
      for (const [roomId, room] of rooms.entries()) {
        const playerIndex = room.players.findIndex(p => p.id === socket.id);
        if (playerIndex !== -1) {
          io.to(roomId).emit("opponent_disconnected");
          rooms.delete(roomId);
          break;
        }
      }
    });
  });

  function startGameLoop(roomId) {
    const room = rooms.get(roomId);
    if (!room) return;

    const interval = setInterval(() => {
      const currentRoom = rooms.get(roomId);
      if (!currentRoom || !currentRoom.started) {
        clearInterval(interval);
        return;
      }

      // Ball Physics
      const ball = currentRoom.ball;
      ball.x += ball.dx;
      ball.y += ball.dy;

      // Wall Bounce
      if (ball.y <= BALL_SIZE / 2 || ball.y >= BASE_HEIGHT - BALL_SIZE / 2) {
        ball.dy *= -1;
      }

      // Paddle Collision
      const leftPlayer = currentRoom.players.find(p => p.paddle === "left");
      const rightPlayer = currentRoom.players.find(p => p.paddle === "right");

      // Left Paddle (at x=10, width=6)
      if (ball.x <= 10 + PADDLE_WIDTH + BALL_SIZE / 2 && ball.x >= 10 - BALL_SIZE / 2) {
        if (ball.y >= leftPlayer.y - PADDLE_HEIGHT / 2 && ball.y <= leftPlayer.y + PADDLE_HEIGHT / 2) {
          ball.dx = Math.abs(ball.dx) * 1.05; // Speed up
          const hitPos = (ball.y - leftPlayer.y) / (PADDLE_HEIGHT / 2);
          ball.dy = hitPos * 6;
          io.to(roomId).emit("collision", { type: "paddle", side: "left" });
        }
      }

      // Right Paddle (at x=BASE_WIDTH - 10 - PADDLE_WIDTH)
      const rightPaddleX = BASE_WIDTH - 10 - PADDLE_WIDTH;
      if (ball.x >= rightPaddleX - BALL_SIZE / 2 && ball.x <= rightPaddleX + PADDLE_WIDTH + BALL_SIZE / 2) {
        if (ball.y >= rightPlayer.y - PADDLE_HEIGHT / 2 && ball.y <= rightPlayer.y + PADDLE_HEIGHT / 2) {
          ball.dx = -Math.abs(ball.dx) * 1.05; // Speed up
          const hitPos = (ball.y - rightPlayer.y) / (PADDLE_HEIGHT / 2);
          ball.dy = hitPos * 6;
          io.to(roomId).emit("collision", { type: "paddle", side: "right" });
        }
      }

      // Scoring
      if (ball.x < 0) {
        currentRoom.scores.right++;
        resetBall(currentRoom);
        io.to(roomId).emit("score", { scores: currentRoom.scores });
      } else if (ball.x > BASE_WIDTH) {
        currentRoom.scores.left++;
        resetBall(currentRoom);
        io.to(roomId).emit("score", { scores: currentRoom.scores });
      }

      // Check for winner
      if (currentRoom.scores.left >= 10 || currentRoom.scores.right >= 10) {
        const winner = currentRoom.scores.left >= 10 ? leftPlayer : rightPlayer;
        io.to(roomId).emit("game_over", { winner: winner.nickname });
        
        // Save to DB
        db.prepare(`
          INSERT INTO matches (player1, player2, winner, score1, score2)
          VALUES (?, ?, ?, ?, ?)
        `).run(leftPlayer.nickname, rightPlayer.nickname, winner.nickname, currentRoom.scores.left, currentRoom.scores.right);

        rooms.delete(roomId);
        clearInterval(interval);
      }

      io.to(roomId).emit("ball_update", { ball });
    }, 1000 / 60);
  }

  function resetBall(room) {
    room.ball = {
      x: BASE_WIDTH / 2,
      y: BASE_HEIGHT / 2,
      dx: (Math.random() > 0.5 ? 1 : -1) * 4,
      dy: (Math.random() * 2 - 1) * 4,
      speed: 4
    };
  }

  // API routes
  app.get("/api/history", (req, res) => {
    const history = db.prepare("SELECT * FROM matches ORDER BY timestamp DESC LIMIT 10").all();
    res.json(history);
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
