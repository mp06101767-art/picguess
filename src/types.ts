export type GameStatus = 'LOBBY' | 'QUESTION' | 'LEADERBOARD' | 'END';

export interface Player {
  id: string;
  username: string;
  score: number;
  lastRoundScore: number;
  isEliminated: boolean;
  hasAnswered: boolean;
}

export interface Question {
  imageUrl: string;
  answer: string;
}

export interface RoomState {
  code: string;
  adminId: string;
  players: Player[];
  status: GameStatus;
  questions: Question[];
  currentRound: number;
  timer: number;
  settings: {
    roundDuration: number;
    totalRounds: number;
  };
  correctAnswersThisRound: number;
}

export interface ServerToClientEvents {
  roomUpdated: (room: RoomState) => void;
  gameStarted: () => void;
  roundStarted: (data: { question: Question; round: number; totalRounds: number; duration: number }) => void;
  roundEnded: (data: { leaderboard: Player[]; correctAnswer: string }) => void;
  gameEnded: (data: { leaderboard: Player[] }) => void;
  playerEliminated: (playerId: string, reason: string) => void;
  error: (message: string) => void;
}

export interface ClientToServerEvents {
  createRoom: (settings: { roundDuration: number; totalRounds: number }) => void;
  joinRoom: (code: string, username: string) => void;
  startGame: (questions: Question[]) => void;
  submitAnswer: (answer: string) => void;
  kickPlayer: (playerId: string) => void;
  leaveRoom: () => void;
  cheatDetected: () => void;
}
