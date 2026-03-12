import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import stringSimilarity from 'string-similarity';
import { RoomState, Player, Question, GameStatus } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });

  const PORT = 3000;

  // Game state
  const rooms = new Map<string, RoomState>();
  const socketToRoom = new Map<string, string>();

  function generateCode() {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('createRoom', (settings) => {
      const code = generateCode();
      const room: RoomState = {
        code,
        adminId: socket.id,
        players: [],
        status: 'LOBBY',
        questions: [],
        currentRound: 0,
        timer: 0,
        settings: {
          roundDuration: settings.roundDuration || 30,
          totalRounds: settings.totalRounds || 5
        },
        correctAnswersThisRound: 0
      };
      rooms.set(code, room);
      socketToRoom.set(socket.id, code);
      socket.join(code);
      socket.emit('roomUpdated', room);
    });

    socket.on('joinRoom', (code, username) => {
      const room = rooms.get(code);
      if (!room) {
        return socket.emit('error', 'Room not found');
      }
      if (room.status !== 'LOBBY') {
        return socket.emit('error', 'Game already in progress');
      }
      if (room.players.length >= 150) {
        return socket.emit('error', 'Room is full');
      }
      if (room.players.find(p => p.username === username)) {
        return socket.emit('error', 'Username already taken');
      }

      const player: Player = {
        id: socket.id,
        username,
        score: 0,
        lastRoundScore: 0,
        isEliminated: false,
        hasAnswered: false
      };

      room.players.push(player);
      socketToRoom.set(socket.id, code);
      socket.join(code);
      io.to(code).emit('roomUpdated', room);
    });

    socket.on('startGame', (questions: Question[]) => {
      const code = socketToRoom.get(socket.id);
      const room = rooms.get(code || '');
      if (!room || room.adminId !== socket.id) return;

      room.questions = questions;
      room.status = 'QUESTION';
      room.currentRound = 0;
      startRound(code!);
    });

    function startRound(code: string) {
      const room = rooms.get(code);
      if (!room) return;

      room.status = 'QUESTION';
      room.timer = room.settings.roundDuration;
      room.correctAnswersThisRound = 0;
      room.players.forEach(p => {
        p.hasAnswered = false;
        p.lastRoundScore = 0;
      });

      io.to(code).emit('roundStarted', {
        question: room.questions[room.currentRound],
        round: room.currentRound + 1,
        totalRounds: room.questions.length,
        duration: room.timer
      });
      io.to(code).emit('roomUpdated', room);

      const interval = setInterval(() => {
        room.timer--;
        if (room.timer <= 0 || room.players.every(p => p.hasAnswered || p.isEliminated)) {
          clearInterval(interval);
          endRound(code);
        } else {
          // We don't necessarily need to emit every second if the client has its own timer,
          // but for sync it's good.
        }
      }, 1000);
    }

    function endRound(code: string) {
      const room = rooms.get(code);
      if (!room) return;

      room.status = 'LEADERBOARD';
      const sortedPlayers = [...room.players].sort((a, b) => b.score - a.score);
      
      io.to(code).emit('roundEnded', {
        leaderboard: sortedPlayers,
        correctAnswer: room.questions[room.currentRound].answer
      });
      io.to(code).emit('roomUpdated', room);

      setTimeout(() => {
        room.currentRound++;
        if (room.currentRound >= room.questions.length) {
          room.status = 'END';
          io.to(code).emit('gameEnded', { leaderboard: sortedPlayers });
          io.to(code).emit('roomUpdated', room);
        } else {
          startRound(code);
        }
      }, 5000);
    }

    socket.on('submitAnswer', (answer) => {
      const code = socketToRoom.get(socket.id);
      const room = rooms.get(code || '');
      if (!room || room.status !== 'QUESTION') return;

      const player = room.players.find(p => p.id === socket.id);
      if (!player || player.hasAnswered || player.isEliminated) return;

      const correctAnswer = room.questions[room.currentRound].answer.toLowerCase().trim();
      const playerAnswer = answer.toLowerCase().trim();

      const similarity = stringSimilarity.compareTwoStrings(correctAnswer, playerAnswer);
      
      let baseScore = 0;
      if (similarity === 1) baseScore = 100;
      else if (similarity >= 0.8) baseScore = 70;
      else if (similarity >= 0.5) baseScore = 40;

      if (baseScore > 0) {
        room.correctAnswersThisRound++;
        let speedBonus = 0;
        if (room.correctAnswersThisRound === 1) speedBonus = 30;
        else if (room.correctAnswersThisRound === 2) speedBonus = 20;
        else if (room.correctAnswersThisRound === 3) speedBonus = 10;

        player.lastRoundScore = baseScore + speedBonus;
        player.score += player.lastRoundScore;
      }

      player.hasAnswered = true;
      io.to(code!).emit('roomUpdated', room);
    });

    socket.on('kickPlayer', (playerId) => {
      const code = socketToRoom.get(socket.id);
      const room = rooms.get(code || '');
      if (!room || room.adminId !== socket.id) return;

      const playerIndex = room.players.findIndex(p => p.id === playerId);
      if (playerIndex !== -1) {
        room.players.splice(playerIndex, 1);
        io.to(playerId).emit('error', 'You have been kicked from the room');
        io.to(code!).emit('roomUpdated', room);
      }
    });

    socket.on('cheatDetected', () => {
      const code = socketToRoom.get(socket.id);
      const room = rooms.get(code || '');
      if (!room) return;

      const player = room.players.find(p => p.id === socket.id);
      if (player && !player.isEliminated) {
        player.isEliminated = true;
        io.to(code!).emit('playerEliminated', socket.id, 'Cheating detected (tab switch)');
        io.to(code!).emit('roomUpdated', room);
      }
    });

    socket.on('disconnect', () => {
      console.log('User disconnected:', socket.id);
      const code = socketToRoom.get(socket.id);
      if (code) {
        const room = rooms.get(code);
        if (room) {
          if (room.adminId === socket.id) {
            // Admin left, close room
            io.to(code).emit('error', 'Host has disconnected. Room closed.');
            rooms.delete(code);
          } else {
            // Player left
            room.players = room.players.filter(p => p.id !== socket.id);
            io.to(code).emit('roomUpdated', room);
          }
        }
        socketToRoom.delete(socket.id);
      }
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
