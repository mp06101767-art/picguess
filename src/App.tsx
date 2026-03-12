/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Trophy, 
  Users, 
  Timer, 
  Plus, 
  Trash2, 
  Play, 
  LogOut, 
  AlertTriangle,
  Send,
  CheckCircle2,
  XCircle,
  Crown,
  Upload,
  FileText,
  Image as ImageIcon
} from 'lucide-react';
import confetti from 'canvas-confetti';
import JSZip from 'jszip';
import { RoomState, Player, Question, GameStatus } from './types';

// --- Components ---
// ... (Header, Card, Button remain the same)

const Header = () => (
  <div className="flex items-center justify-center py-8">
    <div className="flex items-center gap-3">
      <div className="bg-indigo-600 p-3 rounded-2xl shadow-lg shadow-indigo-500/20">
        <Trophy className="text-white w-8 h-8" />
      </div>
      <h1 className="text-4xl font-black tracking-tighter text-indigo-950">
        PIC<span className="text-indigo-600">GUESS</span>
      </h1>
    </div>
  </div>
);

const Card = ({ children, className = "" }: { children: React.ReactNode, className?: string }) => (
  <div className={`bg-white rounded-3xl shadow-xl shadow-indigo-900/5 border border-indigo-50 p-8 ${className}`}>
    {children}
  </div>
);

const Button = ({ 
  children, 
  onClick, 
  variant = 'primary', 
  className = "",
  disabled = false,
  type = "button"
}: { 
  children: React.ReactNode, 
  onClick?: () => void, 
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost',
  className?: string,
  disabled?: boolean,
  type?: "button" | "submit"
}) => {
  const variants = {
    primary: 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-indigo-200',
    secondary: 'bg-white text-indigo-600 border-2 border-indigo-100 hover:border-indigo-200 hover:bg-indigo-50',
    danger: 'bg-rose-500 text-white hover:bg-rose-600 shadow-rose-200',
    ghost: 'bg-transparent text-indigo-400 hover:text-indigo-600 hover:bg-indigo-50'
  };

  return (
    <button 
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`px-6 py-3 rounded-2xl font-bold transition-all active:scale-95 disabled:opacity-50 disabled:pointer-events-none shadow-lg ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
};

// --- Main App ---

export default function App() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [view, setView] = useState<'HOME' | 'SETUP'>('HOME');
  const [username, setUsername] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState('');
  const [answer, setAnswer] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isEliminated, setIsEliminated] = useState(false);
  const [showWarning, setShowWarning] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  
  // Admin Auth
  const [showPasswordPrompt, setShowPasswordPrompt] = useState(false);
  const [adminPasswordInput, setAdminPasswordInput] = useState('');
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  
  // Admin settings
  const [adminQuestions, setAdminQuestions] = useState<Question[]>([
    { imageUrl: 'https://picsum.photos/seed/apple/800/600', answer: 'Apple' },
    { imageUrl: 'https://picsum.photos/seed/mountain/800/600', answer: 'Mountain' },
    { imageUrl: 'https://picsum.photos/seed/ocean/800/600', answer: 'Ocean' }
  ]);
  const [roundDuration, setRoundDuration] = useState(30);

  const socketRef = useRef<Socket | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pptInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const s = io();
    socketRef.current = s;
    setSocket(s);

    s.on('roomUpdated', (updatedRoom: RoomState) => {
      setRoom(updatedRoom);
      setError('');
    });

    s.on('error', (msg: string) => {
      setError(msg);
      setTimeout(() => setError(''), 5000);
    });

    s.on('playerEliminated', (playerId, reason) => {
      if (s.id === playerId) {
        setIsEliminated(true);
      }
    });

    s.on('roundStarted', () => {
      setAnswer('');
      setHasSubmitted(false);
    });

    s.on('gameEnded', (data) => {
      if (data.leaderboard[0]?.id === s.id) {
        confetti({
          particleCount: 150,
          spread: 70,
          origin: { y: 0.6 }
        });
      }
    });

    return () => {
      s.disconnect();
    };
  }, []);

  // Anti-cheat
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && room && room.status === 'QUESTION' && !isEliminated && room.adminId !== socket?.id) {
        setShowWarning(true);
        socket?.emit('cheatDetected');
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [room, isEliminated, socket]);

  const createRoom = () => {
    socket?.emit('createRoom', { roundDuration, totalRounds: adminQuestions.length });
  };

  const joinRoom = () => {
    if (!username || !joinCode) return setError('Please enter username and code');
    socket?.emit('joinRoom', joinCode, username);
  };

  const startGame = () => {
    socket?.emit('startGame', adminQuestions);
  };

  const submitAnswer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!answer || hasSubmitted) return;
    socket?.emit('submitAnswer', answer);
    setHasSubmitted(true);
  };

  const addQuestion = () => {
    setAdminQuestions([...adminQuestions, { imageUrl: '', answer: '' }]);
  };

  const updateQuestion = (index: number, field: keyof Question, value: string) => {
    const newQs = [...adminQuestions];
    newQs[index][field] = value;
    setAdminQuestions(newQs);
  };

  const removeQuestion = (index: number) => {
    setAdminQuestions(adminQuestions.filter((_, i) => i !== index));
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    (Array.from(files) as File[]).forEach(file => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const base64 = event.target?.result as string;
        setAdminQuestions(prev => [...prev, { imageUrl: base64, answer: '' }]);
      };
      reader.readAsDataURL(file);
    });
    // Reset input
    e.target.value = '';
  };

  const handlePPTXUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    try {
      const zip = new JSZip();
      const content = await zip.loadAsync(file as any);
      const mediaFolder = content.folder("ppt/media");
      
      if (!mediaFolder) {
        throw new Error("No media found in PPTX. Please ensure slides have images.");
      }

      const imageFiles = Object.keys(mediaFolder.files)
        .filter(name => name.match(/\.(jpg|jpeg|png|gif)$/i))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

      const newQuestions: Question[] = [];
      for (const name of imageFiles) {
        const imgData = await mediaFolder.file(name)?.async("base64");
        if (imgData) {
          const mimeType = name.endsWith('png') ? 'image/png' : 'image/jpeg';
          newQuestions.push({
            imageUrl: `data:${mimeType};base64,${imgData}`,
            answer: ''
          });
        }
      }

      if (newQuestions.length === 0) {
        throw new Error("No images found in the PPTX media folder.");
      }

      setAdminQuestions(prev => [...prev, ...newQuestions]);
    } catch (err: any) {
      setError(err.message || "Failed to process PPTX");
    } finally {
      setIsProcessing(false);
      e.target.value = '';
    }
  };

  const handleAdminAuth = (e: React.FormEvent) => {
    e.preventDefault();
    if (adminPasswordInput === 'admin@cseboys') {
      setIsAdminAuthenticated(true);
      setShowPasswordPrompt(false);
      setView('SETUP');
      setAdminPasswordInput('');
    } else {
      setError('Incorrect Admin Password');
      setAdminPasswordInput('');
    }
  };

  const isAdmin = room?.adminId === socket?.id;
  const currentPlayer = room?.players.find(p => p.id === socket?.id);

  if (isEliminated) {
    return (
      <div className="min-h-screen bg-rose-50 flex items-center justify-center p-6">
        <Card className="max-w-md w-full text-center">
          <div className="bg-rose-100 p-4 rounded-full w-20 h-20 flex items-center justify-center mx-auto mb-6">
            <AlertTriangle className="text-rose-600 w-10 h-10" />
          </div>
          <h2 className="text-3xl font-black text-rose-950 mb-2">ELIMINATED</h2>
          <p className="text-rose-600 font-medium mb-8">
            You were eliminated for leaving the game tab. Fair play is required!
          </p>
          <Button variant="danger" onClick={() => window.location.reload()} className="w-full">
            Try Again
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-indigo-950 font-sans selection:bg-indigo-100">
      <div className="max-w-5xl mx-auto px-6 pb-20">
        <Header />

        <AnimatePresence mode="wait">
          {error && (
            <motion.div 
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="bg-rose-50 border border-rose-100 text-rose-600 p-4 rounded-2xl mb-6 flex items-center gap-3 font-bold z-[100] relative"
            >
              <AlertTriangle className="w-5 h-5" />
              {error}
            </motion.div>
          )}

          {!room ? (
            view === 'HOME' ? (
              <motion.div 
                key="home"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="max-w-md mx-auto space-y-8"
              >
                <Card>
                  <h2 className="text-2xl font-black mb-6 flex items-center gap-2">
                    <Users className="text-indigo-600" /> Join Game
                  </h2>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-bold text-indigo-400 uppercase tracking-wider mb-2">Username</label>
                      <input 
                        placeholder="e.g. Speedster" 
                        value={username} 
                        onChange={(e) => setUsername(e.target.value)}
                        className="w-full bg-indigo-50 border-2 border-indigo-100 rounded-2xl px-4 py-3 focus:border-indigo-600 outline-none transition-all font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-indigo-400 uppercase tracking-wider mb-2">Join Code</label>
                      <input 
                        placeholder="6-digit code" 
                        value={joinCode} 
                        onChange={(e) => setJoinCode(e.target.value)}
                        className="w-full bg-indigo-50 border-2 border-indigo-100 rounded-2xl px-4 py-3 focus:border-indigo-600 outline-none transition-all font-bold text-center text-2xl tracking-[0.5em]"
                      />
                    </div>
                    <Button onClick={joinRoom} className="w-full">
                      Enter Lobby
                    </Button>
                  </div>
                </Card>

                <div className="text-center">
                  <p className="text-indigo-400 font-bold mb-4">Want to host your own game?</p>
                  <Button 
                    variant="secondary" 
                    onClick={() => isAdminAuthenticated ? setView('SETUP') : setShowPasswordPrompt(true)} 
                    className="w-full flex items-center justify-center gap-2"
                  >
                    <Crown size={20} /> Open Admin Panel
                  </Button>
                </div>
              </motion.div>
            ) : (
              <motion.div 
                key="setup"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="max-w-3xl mx-auto"
              >
                <Card>
                  <div className="flex items-center justify-between mb-8">
                    <h2 className="text-3xl font-black flex items-center gap-3">
                      <Crown className="text-indigo-600" /> Admin Panel
                    </h2>
                    <Button variant="ghost" onClick={() => setView('HOME')} className="text-sm">
                      Back to Join
                    </Button>
                  </div>

                  <div className="space-y-6">
                    <div className="bg-indigo-50 p-6 rounded-3xl">
                      <label className="block text-sm font-bold text-indigo-400 uppercase tracking-wider mb-3">Round Duration (sec)</label>
                      <input 
                        type="number" 
                        value={roundDuration} 
                        onChange={(e) => setRoundDuration(Number(e.target.value))}
                        className="w-full bg-white border-2 border-indigo-100 rounded-2xl px-4 py-3 focus:border-indigo-600 outline-none transition-all font-bold"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <input 
                        type="file" 
                        accept="image/*" 
                        multiple 
                        hidden 
                        ref={fileInputRef} 
                        onChange={handleImageUpload} 
                      />
                      <Button variant="secondary" onClick={() => fileInputRef.current?.click()} className="flex items-center justify-center gap-2">
                        <ImageIcon size={20} /> Upload Images
                      </Button>
                      
                      <input 
                        type="file" 
                        accept=".pptx" 
                        hidden 
                        ref={pptInputRef} 
                        onChange={handlePPTXUpload} 
                      />
                      <Button variant="secondary" onClick={() => pptInputRef.current?.click()} className="flex items-center justify-center gap-2" disabled={isProcessing}>
                        {isProcessing ? "Processing..." : <><FileText size={20} /> Upload PPTX</>}
                      </Button>
                    </div>

                    <div className="space-y-4 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                      <h3 className="text-sm font-bold text-indigo-400 uppercase tracking-widest">Question List ({adminQuestions.length})</h3>
                      {adminQuestions.map((q, i) => (
                        <div key={i} className="p-5 bg-white border-2 border-indigo-50 rounded-3xl space-y-4 relative group hover:border-indigo-200 transition-all">
                          <button 
                            onClick={() => removeQuestion(i)}
                            className="absolute top-4 right-4 text-rose-400 hover:text-rose-600 opacity-0 group-hover:opacity-100 transition-all z-10"
                          >
                            <Trash2 size={20} />
                          </button>
                          <div className="flex gap-5">
                            <div className="w-24 h-24 rounded-2xl overflow-hidden flex-shrink-0 border-4 border-indigo-50 shadow-inner bg-indigo-50 flex items-center justify-center">
                              {q.imageUrl ? (
                                <img src={q.imageUrl} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                              ) : (
                                <ImageIcon className="text-indigo-200" size={32} />
                              )}
                            </div>
                            <div className="flex-1 space-y-3">
                              <div>
                                <label className="block text-[10px] font-bold text-indigo-300 uppercase mb-1">Image Source</label>
                                <input 
                                  placeholder="URL or Base64" 
                                  value={q.imageUrl} 
                                  onChange={(e) => updateQuestion(i, 'imageUrl', e.target.value)}
                                  className="w-full bg-indigo-50 border-2 border-transparent rounded-xl px-3 py-2 text-xs outline-none focus:border-indigo-600 focus:bg-white transition-all"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-indigo-300 uppercase mb-1">Correct Answer</label>
                                <input 
                                  placeholder="What is this?" 
                                  value={q.answer} 
                                  onChange={(e) => updateQuestion(i, 'answer', e.target.value)}
                                  className="w-full bg-indigo-50 border-2 border-transparent rounded-xl px-3 py-2 text-sm font-bold outline-none focus:border-indigo-600 focus:bg-white transition-all"
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex gap-4">
                      <Button variant="ghost" onClick={addQuestion} className="flex-1">
                        Add Empty Round
                      </Button>
                      <Button onClick={createRoom} className="flex-[2] shadow-indigo-200">
                        Launch Game Lobby
                      </Button>
                    </div>
                  </div>
                </Card>
              </motion.div>
            )
          ) : room.status === 'LOBBY' ? (
            <motion.div 
              key="lobby"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="max-w-3xl mx-auto"
            >
              <Card className="text-center">
                <div className="inline-block bg-indigo-50 px-6 py-2 rounded-full text-indigo-600 font-black tracking-widest text-sm mb-4">
                  ROOM CODE: {room.code}
                </div>
                <h2 className="text-4xl font-black mb-8">Waiting for Players...</h2>
                
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-12">
                  {room.players.map((p) => (
                    <motion.div 
                      key={p.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-indigo-50 p-4 rounded-2xl flex items-center justify-between group"
                    >
                      <span className="font-bold truncate">{p.username}</span>
                      {isAdmin && p.id !== socket?.id && (
                        <button 
                          onClick={() => socket?.emit('kickPlayer', p.id)}
                          className="text-rose-400 hover:text-rose-600 opacity-0 group-hover:opacity-100 transition-all"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </motion.div>
                  ))}
                  {room.players.length === 0 && (
                    <div className="col-span-full py-8 text-indigo-300 font-medium italic">
                      No players joined yet
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-4 justify-center">
                  {isAdmin ? (
                    <Button onClick={startGame} disabled={room.players.length === 0} className="flex items-center gap-2">
                      <Play size={20} /> Start Game
                    </Button>
                  ) : (
                    <div className="text-indigo-400 font-bold animate-pulse">
                      Waiting for host to start...
                    </div>
                  )}
                  <Button variant="ghost" onClick={() => setRoom(null)} className="flex items-center gap-2">
                    <LogOut size={20} /> Leave
                  </Button>
                </div>
              </Card>
            </motion.div>
          ) : room.status === 'QUESTION' ? (
            <motion.div 
              key="question"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="max-w-4xl mx-auto space-y-8"
            >
              <div className="flex items-center justify-between bg-white p-6 rounded-3xl shadow-lg border border-indigo-50">
                <div className="flex items-center gap-4">
                  <div className="bg-indigo-600 text-white w-12 h-12 rounded-2xl flex items-center justify-center font-black text-xl">
                    {room.currentRound + 1}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-indigo-400 uppercase tracking-widest">Round</p>
                    <p className="font-black">of {room.questions.length}</p>
                  </div>
                </div>
                
                <div className="flex items-center gap-3">
                  <Timer className={`w-8 h-8 ${room.timer <= 5 ? 'text-rose-500 animate-bounce' : 'text-indigo-600'}`} />
                  <span className={`text-4xl font-black tabular-nums ${room.timer <= 5 ? 'text-rose-500' : ''}`}>
                    {room.timer}
                  </span>
                </div>

                <div className="text-right">
                  <p className="text-xs font-bold text-indigo-400 uppercase tracking-widest">Your Score</p>
                  <p className="font-black text-2xl text-indigo-600">{currentPlayer?.score || 0}</p>
                </div>
              </div>

              <div className="relative aspect-video rounded-3xl overflow-hidden shadow-2xl border-4 border-white bg-indigo-50">
                {room.questions[room.currentRound].imageUrl ? (
                  <img 
                    src={room.questions[room.currentRound].imageUrl} 
                    alt="Question" 
                    className="w-full h-full object-contain"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-indigo-200">
                    <ImageIcon size={64} />
                  </div>
                )}
                {hasSubmitted && (
                  <div className="absolute inset-0 bg-indigo-900/60 backdrop-blur-sm flex items-center justify-center">
                    <div className="text-center text-white">
                      <CheckCircle2 className="w-16 h-16 mx-auto mb-4 text-emerald-400" />
                      <h3 className="text-3xl font-black">Answer Submitted!</h3>
                      <p className="opacity-80 font-medium">Waiting for others...</p>
                    </div>
                  </div>
                )}
              </div>

              {!isAdmin && !hasSubmitted && (
                <form onSubmit={submitAnswer} className="flex gap-4">
                  <input 
                    autoFocus
                    placeholder="Type your guess here..." 
                    value={answer} 
                    onChange={(e) => setAnswer(e.target.value)}
                    className="flex-1 bg-white border-4 border-indigo-100 rounded-3xl px-8 py-5 text-xl font-bold outline-none focus:border-indigo-600 transition-all shadow-xl"
                  />
                  <button 
                    type="submit"
                    className="bg-indigo-600 text-white px-10 rounded-3xl font-black text-xl hover:bg-indigo-700 active:scale-95 transition-all shadow-xl shadow-indigo-200"
                  >
                    GUESS
                  </button>
                </form>
              )}

              {isAdmin && (
                <div className="bg-indigo-50 p-6 rounded-3xl text-center border-2 border-dashed border-indigo-200">
                  <p className="text-indigo-400 font-bold uppercase tracking-widest text-sm mb-2">Host View</p>
                  <p className="text-indigo-600 font-black text-xl">Correct Answer: {room.questions[room.currentRound].answer}</p>
                </div>
              )}
            </motion.div>
          ) : room.status === 'LEADERBOARD' ? (
            <motion.div 
              key="leaderboard"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="max-w-2xl mx-auto"
            >
              <Card>
                <div className="text-center mb-10">
                  <p className="text-indigo-400 font-bold uppercase tracking-widest text-sm mb-2">Round Over</p>
                  <h2 className="text-4xl font-black mb-4">Correct: <span className="text-indigo-600">{room.questions[room.currentRound].answer}</span></h2>
                  <div className="h-1 w-20 bg-indigo-100 mx-auto rounded-full" />
                </div>

                <div className="space-y-3">
                  {room.players.sort((a, b) => b.score - a.score).map((p, i) => (
                    <motion.div 
                      key={p.id}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.1 }}
                      className={`flex items-center justify-between p-4 rounded-2xl ${p.id === socket?.id ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-200' : 'bg-indigo-50'}`}
                    >
                      <div className="flex items-center gap-4">
                        <span className={`w-8 h-8 rounded-full flex items-center justify-center font-black text-sm ${p.id === socket?.id ? 'bg-white/20' : 'bg-indigo-200 text-indigo-700'}`}>
                          {i + 1}
                        </span>
                        <span className="font-bold">{p.username}</span>
                        {p.isEliminated && <span className="text-[10px] bg-rose-500 text-white px-2 py-0.5 rounded-full font-black uppercase">Eliminated</span>}
                      </div>
                      <div className="flex items-center gap-4">
                        {p.lastRoundScore > 0 && (
                          <span className={`text-sm font-black ${p.id === socket?.id ? 'text-indigo-200' : 'text-emerald-500'}`}>
                            +{p.lastRoundScore}
                          </span>
                        )}
                        <span className="font-black text-xl">{p.score}</span>
                      </div>
                    </motion.div>
                  ))}
                </div>

                <div className="mt-10 text-center">
                  <p className="text-indigo-300 font-bold animate-pulse italic">Next round starting soon...</p>
                </div>
              </Card>
            </motion.div>
          ) : (
            <motion.div 
              key="end"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="max-w-2xl mx-auto"
            >
              <Card className="text-center relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-indigo-500 via-purple-500 to-rose-500" />
                
                <div className="py-10">
                  <div className="inline-block bg-indigo-100 p-6 rounded-full mb-6">
                    <Crown className="text-indigo-600 w-16 h-16" />
                  </div>
                  <h2 className="text-5xl font-black mb-2">GAME OVER</h2>
                  <p className="text-indigo-400 font-bold uppercase tracking-widest">Final Standings</p>
                </div>

                <div className="space-y-4 mb-12">
                  {room.players.sort((a, b) => b.score - a.score).slice(0, 3).map((p, i) => (
                    <div key={p.id} className={`p-6 rounded-3xl flex items-center justify-between ${i === 0 ? 'bg-indigo-600 text-white shadow-2xl scale-105' : 'bg-indigo-50'}`}>
                      <div className="flex items-center gap-6">
                        <span className="text-4xl font-black opacity-40">#{i + 1}</span>
                        <div className="text-left">
                          <p className={`font-black text-2xl ${i === 0 ? 'text-white' : 'text-indigo-950'}`}>{p.username}</p>
                          <p className={`text-sm font-bold ${i === 0 ? 'text-indigo-200' : 'text-indigo-400'}`}>{p.score} points</p>
                        </div>
                      </div>
                      {i === 0 && <Trophy className="w-10 h-10 text-indigo-200" />}
                    </div>
                  ))}
                </div>

                <Button onClick={() => window.location.reload()} className="w-full">
                  Back to Home
                </Button>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {showWarning && (
        <div className="fixed inset-0 bg-indigo-950/80 backdrop-blur-md z-50 flex items-center justify-center p-6">
          <Card className="max-w-md text-center">
            <AlertTriangle className="text-rose-500 w-16 h-16 mx-auto mb-6" />
            <h2 className="text-3xl font-black mb-4">DON'T LEAVE!</h2>
            <p className="text-indigo-600 font-medium mb-8">
              Leaving the game tab will eliminate you from the competition. Stay focused!
            </p>
            <Button onClick={() => setShowWarning(false)} className="w-full">
              I Understand
            </Button>
          </Card>
        </div>
      )}

      {showPasswordPrompt && (
        <div className="fixed inset-0 bg-indigo-950/80 backdrop-blur-md z-[110] flex items-center justify-center p-6">
          <Card className="max-w-md w-full">
            <h2 className="text-2xl font-black mb-6 flex items-center gap-2">
              <Crown className="text-indigo-600" /> Admin Access
            </h2>
            <form onSubmit={handleAdminAuth} className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-indigo-400 uppercase tracking-wider mb-2">Admin Password</label>
                <input 
                  type="password"
                  placeholder="Enter password" 
                  autoFocus
                  value={adminPasswordInput} 
                  onChange={(e) => setAdminPasswordInput(e.target.value)}
                  className="w-full bg-indigo-50 border-2 border-indigo-100 rounded-2xl px-4 py-3 focus:border-indigo-600 outline-none transition-all font-bold"
                />
              </div>
              <div className="flex gap-3">
                <Button variant="ghost" onClick={() => setShowPasswordPrompt(false)} className="flex-1">
                  Cancel
                </Button>
                <Button type="submit" className="flex-1">
                  Unlock
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
