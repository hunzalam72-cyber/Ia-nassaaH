import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  Bomb,
  Brain,
  Car,
  CircleDot,
  Coins,
  Crown,
  Dices,
  Flame,
  Gamepad2,
  Gem,
  Grid3X3,
  Heart,
  History,
  Layers,
  Palette,
  Pause,
  Play,
  PlusCircle,
  Rocket,
  RotateCcw,
  Swords,
  Sparkles,
  Star,
  Sun,
  Target,
  TrainFront,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import {
  BrickBreakerGame,
  SpaceShooterGame,
  SubwayRunnerGame,
  WhackAMoleGame,
} from './arcade/ActionGames';
import {
  ColorReflexGame,
  LuckyWheelGame,
  MinesQuestGame,
  RocketTimingGame,
  Star788ArcadeGame,
} from './arcade/Neon788Games';
import {
  CricketPremierGame,
  FruitSliceGame,
  HassanKingRunnerGame,
  HighwayCarRaceGame,
  PenaltySoccerGame,
} from './arcade/HassanPremiumGames';
import {
  RealCheckersGame,
  RealChessGame,
  RealLudoGame,
  RealMinesweeperGame,
} from './arcade/RealBoardGames';
import {
  RealAirHockeyGame,
  RealCarromGame,
  RealPoolGame,
  RealTetrisGame,
} from './arcade/RealPhysicsGames';
import {
  ConnectFourGame,
  GemMatch3Game,
  HangmanWordGame,
  OthelloReversiGame,
  SimonMemoryGame,
  SnakesAndLaddersGame,
} from './arcade/MoreClassicGames';
import { apiRequest } from '../lib/api';
import type { Language, UserProfile } from '../types/hassan';

interface GamesArcadeWorkspaceProps {
  language: Language;
  user?: UserProfile | null;
  onCreditsUpdated?: (credits: number) => void;
  onRequireAuth?: () => void;
}

type GameKey =
  | 'ludo'
  | 'snakesladders'
  | 'connect4'
  | 'reversi'
  | 'wordguess'
  | 'match3'
  | 'simon'
  | 'chess'
  | 'checkers'
  | 'pool'
  | 'carrom'
  | 'tetris'
  | 'minesweeper'
  | 'airhockey'
  | 'hassanking'
  | 'subway'
  | 'carrace'
  | 'cricket'
  | 'penalty'
  | 'fruitslice'
  | '788star'
  | 'rocket'
  | 'wheel'
  | 'mines'
  | 'brick'
  | 'space'
  | 'mole'
  | 'color'
  | 'snake'
  | 'tictactoe'
  | '2048'
  | 'memory'
  | 'skybird';

type GameCategory = 'all' | 'real' | 'action' | 'arcade788' | 'puzzle';

const REAL_SKILL_IDS = new Set<GameKey>([
  'ludo',
  'snakesladders',
  'connect4',
  'reversi',
  'wordguess',
  'match3',
  'simon',
  'chess',
  'checkers',
  'pool',
  'carrom',
  'tetris',
  'minesweeper',
  'airhockey',
]);

interface LedgerEntry {
  id: string;
  gameId: string;
  kind: string;
  delta: number;
  balanceAfter: number;
  note: string;
  createdAt: string;
}

const STORAGE_PREFIX = 'hassan_arcade_v1_';

function loadBest(key: string, fallback = 0): number {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    const num = Number(raw);
    return Number.isFinite(num) && num >= 0 ? num : fallback;
  } catch {
    return fallback;
  }
}

function saveBest(key: string, value: number) {
  try {
    localStorage.setItem(STORAGE_PREFIX + key, String(value));
  } catch {
    // ignore storage quota errors
  }
}

/* =========================================================================
   1. SNAKE CLASSIC (HTML5 Canvas + Keyboard + Swipe + Mobile D-Pad)
   ========================================================================= */
const SnakeGame: React.FC<{ isUr: boolean }> = ({ isUr }) => {
  const GRID = 18;
  const CELL = 20;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dirRef = useRef<{ x: number; y: number }>({ x: 1, y: 0 });
  const nextDirRef = useRef<{ x: number; y: number }>({ x: 1, y: 0 });
  const snakeRef = useRef<Array<{ x: number; y: number }>>([
    { x: 8, y: 9 },
    { x: 7, y: 9 },
    { x: 6, y: 9 },
  ]);
  const foodRef = useRef<{ x: number; y: number }>({ x: 13, y: 9 });
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => loadBest('snake_best', 0));
  const [status, setStatus] = useState<'ready' | 'playing' | 'paused' | 'over'>('ready');

  const placeFood = useCallback((body: Array<{ x: number; y: number }>) => {
    const taken = new Set(body.map((p) => `${p.x},${p.y}`));
    const open: Array<{ x: number; y: number }> = [];
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        if (!taken.has(`${x},${y}`)) open.push({ x, y });
      }
    }
    if (open.length === 0) return { x: 0, y: 0 };
    return open[Math.floor(Math.random() * open.length)];
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = GRID * CELL;
    ctx.fillStyle = '#070B19';
    ctx.fillRect(0, 0, size, size);

    // Subtle board grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let i = 1; i < GRID; i++) {
      ctx.beginPath();
      ctx.moveTo(i * CELL, 0);
      ctx.lineTo(i * CELL, size);
      ctx.moveTo(0, i * CELL);
      ctx.lineTo(size, i * CELL);
      ctx.stroke();
    }

    // Glowing food apple
    const f = foodRef.current;
    ctx.save();
    ctx.shadowColor = '#F43F5E';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#F43F5E';
    ctx.beginPath();
    ctx.arc(f.x * CELL + CELL / 2, f.y * CELL + CELL / 2, CELL * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Snake segments
    snakeRef.current.forEach((seg, idx) => {
      const isHead = idx === 0;
      ctx.fillStyle = isHead ? '#34D399' : idx % 2 === 0 ? '#10B981' : '#059669';
      const pad = isHead ? 1 : 2;
      ctx.beginPath();
      ctx.roundRect(seg.x * CELL + pad, seg.y * CELL + pad, CELL - pad * 2, CELL - pad * 2, isHead ? 6 : 4);
      ctx.fill();

      if (isHead) {
        const d = dirRef.current;
        const cx = seg.x * CELL + CELL / 2;
        const cy = seg.y * CELL + CELL / 2;
        ctx.fillStyle = '#06281E';
        const ex1 = cx + d.x * 4 - d.y * 4;
        const ey1 = cy + d.y * 4 + d.x * 4;
        const ex2 = cx + d.x * 4 + d.y * 4;
        const ey2 = cy + d.y * 4 - d.x * 4;
        ctx.beginPath();
        ctx.arc(ex1, ey1, 2, 0, Math.PI * 2);
        ctx.arc(ex2, ey2, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }, []);

  const resetGame = useCallback(() => {
    const startSnake = [
      { x: 8, y: 9 },
      { x: 7, y: 9 },
      { x: 6, y: 9 },
    ];
    snakeRef.current = startSnake;
    dirRef.current = { x: 1, y: 0 };
    nextDirRef.current = { x: 1, y: 0 };
    foodRef.current = placeFood(startSnake);
    setScore(0);
    setStatus('playing');
    draw();
  }, [draw, placeFood]);

  const setDirection = useCallback((nx: number, ny: number) => {
    const cur = dirRef.current;
    if (cur.x + nx === 0 && cur.y + ny === 0) return;
    nextDirRef.current = { x: nx, y: ny };
  }, []);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    if (status !== 'playing') return;
    const speedMs = Math.max(85, 165 - Math.floor(score / 3) * 8);
    const id = window.setInterval(() => {
      dirRef.current = nextDirRef.current;
      const head = snakeRef.current[0];
      const nextHead = { x: head.x + dirRef.current.x, y: head.y + dirRef.current.y };

      const hitWall = nextHead.x < 0 || nextHead.x >= GRID || nextHead.y < 0 || nextHead.y >= GRID;
      const hitSelf = snakeRef.current.some((s) => s.x === nextHead.x && s.y === nextHead.y);
      if (hitWall || hitSelf) {
        setStatus('over');
        return;
      }

      const nextBody = [nextHead, ...snakeRef.current];
      if (nextHead.x === foodRef.current.x && nextHead.y === foodRef.current.y) {
        setScore((prev) => {
          const updated = prev + 1;
          setBest((b) => {
            if (updated > b) {
              saveBest('snake_best', updated);
              return updated;
            }
            return b;
          });
          return updated;
        });
        foodRef.current = placeFood(nextBody);
      } else {
        nextBody.pop();
      }
      snakeRef.current = nextBody;
      draw();
    }, speedMs);

    return () => window.clearInterval(id);
  }, [status, score, draw, placeFood]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        if (status === 'playing') e.preventDefault();
      }
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') setDirection(0, -1);
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') setDirection(0, 1);
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') setDirection(-1, 0);
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') setDirection(1, 0);
      if (e.key === ' ' && (status === 'ready' || status === 'over')) resetGame();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [status, setDirection, resetGame]);

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-full max-w-[380px] flex items-center justify-between text-xs sm:text-sm font-mono">
        <span className="text-slate-700 dark:text-slate-200">
          {isUr ? 'اسکور: ' : 'Score: '}
          <strong className="text-emerald-500">{score}</strong>
        </span>
        <span className="inline-flex items-center gap-1 text-amber-500">
          <Trophy className="w-3.5 h-3.5" />
          <span>{best}</span>
        </span>
        <div className="flex items-center gap-1.5">
          {status === 'playing' && (
            <button
              type="button"
              onClick={() => setStatus('paused')}
              className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs cursor-pointer inline-flex items-center gap-1"
            >
              <Pause className="w-3 h-3" />
              <span>{isUr ? 'روکیں' : 'Pause'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={resetGame}
            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
          >
            {status === 'paused' ? <Play className="w-3 h-3" /> : <RotateCcw className="w-3 h-3" />}
            <span>
              {status === 'ready'
                ? isUr
                  ? 'شروع'
                  : 'Start'
                : isUr
                  ? 'نیا گیم'
                  : 'Restart'}
            </span>
          </button>
        </div>
      </div>

      <div
        className="relative rounded-2xl overflow-hidden border-2 border-slate-300 dark:border-slate-700 shadow-lg select-none touch-none"
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchStartRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          if (!touchStartRef.current) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - touchStartRef.current.x;
          const dy = t.clientY - touchStartRef.current.y;
          touchStartRef.current = null;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
          if (Math.abs(dx) > Math.abs(dy)) setDirection(dx > 0 ? 1 : -1, 0);
          else setDirection(0, dy > 0 ? 1 : -1);
        }}
      >
        <canvas ref={canvasRef} width={GRID * CELL} height={GRID * CELL} className="block w-[320px] h-[320px] sm:w-[360px] sm:h-[360px]" />
        {status !== 'playing' && (
          <div className="absolute inset-0 bg-[#060918]/75 flex flex-col items-center justify-center gap-3 p-4 text-center">
            <div className="text-lg font-bold text-white">
              {status === 'over'
                ? isUr
                  ? `گیم ختم! اسکور: ${score}`
                  : `Game Over · Score: ${score}`
                : status === 'paused'
                  ? isUr
                    ? 'گیم رکا ہوا ہے'
                    : 'Paused'
                  : isUr
                    ? 'سانپ گیم کھیلنے کے لیے تیار؟'
                    : 'Ready to play Snake?'}
            </div>
            <button
              type="button"
              onClick={() => (status === 'paused' ? setStatus('playing') : resetGame())}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold cursor-pointer inline-flex items-center gap-2"
            >
              <Play className="w-4 h-4" />
              <span>
                {status === 'paused'
                  ? isUr
                    ? 'جاری رکھیں'
                    : 'Resume'
                  : isUr
                    ? 'شروع کریں'
                    : 'Play Now'}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Mobile D-Pad */}
      <div className="grid grid-cols-3 gap-2 w-36 sm:hidden">
        <div />
        <button type="button" onClick={() => setDirection(0, -1)} className="h-11 rounded-xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center active:scale-95">
          <ArrowUp className="w-5 h-5" />
        </button>
        <div />
        <button type="button" onClick={() => setDirection(-1, 0)} className="h-11 rounded-xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center active:scale-95">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <button type="button" onClick={() => setDirection(0, 1)} className="h-11 rounded-xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center active:scale-95">
          <ArrowDown className="w-5 h-5" />
        </button>
        <button type="button" onClick={() => setDirection(1, 0)} className="h-11 rounded-xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center active:scale-95">
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
      <p className="text-[11px] text-slate-500">
        {isUr ? 'موبائل پر سوائپ کریں یا بٹن دبائیں · کمپیوٹر پر Arrow/WASD بٹن استعمال کریں' : 'Use Arrow/WASD keys, swipe on screen, or tap the D-Pad'}
      </p>
    </div>
  );
};

/* =========================================================================
   2. TIC-TAC-TOE (Smart AI Minimax or 2-Player Pass & Play)
   ========================================================================= */
const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkWinner(board: Array<'X' | 'O' | null>): { winner: 'X' | 'O' | 'draw' | null; line: number[] } {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every(Boolean)) return { winner: 'draw', line: [] };
  return { winner: null, line: [] };
}

function minimaxMove(board: Array<'X' | 'O' | null>): number {
  const scoreFor = (b: Array<'X' | 'O' | null>, isMax: boolean, depth: number): number => {
    const res = checkWinner(b);
    if (res.winner === 'O') return 10 - depth;
    if (res.winner === 'X') return depth - 10;
    if (res.winner === 'draw') return 0;

    let bestScore = isMax ? -Infinity : Infinity;
    for (let i = 0; i < 9; i++) {
      if (b[i]) continue;
      b[i] = isMax ? 'O' : 'X';
      const val = scoreFor(b, !isMax, depth + 1);
      b[i] = null;
      bestScore = isMax ? Math.max(bestScore, val) : Math.min(bestScore, val);
    }
    return bestScore;
  };

  let bestVal = -Infinity;
  let bestIdx = -1;
  for (let i = 0; i < 9; i++) {
    if (board[i]) continue;
    board[i] = 'O';
    const val = scoreFor(board, false, 0);
    board[i] = null;
    if (val > bestVal) {
      bestVal = val;
      bestIdx = i;
    }
  }
  return bestIdx;
}

const TicTacToeGame: React.FC<{ isUr: boolean }> = ({ isUr }) => {
  const [vsAi, setVsAi] = useState(true);
  const [board, setBoard] = useState<Array<'X' | 'O' | null>>(Array(9).fill(null));
  const [turn, setTurn] = useState<'X' | 'O'>('X');
  const [stats, setStats] = useState(() => ({
    xWins: loadBest('ttt_x', 0),
    oWins: loadBest('ttt_o', 0),
    draws: loadBest('ttt_d', 0),
  }));

  const { winner, line } = checkWinner(board);

  const recordResult = (w: 'X' | 'O' | 'draw') => {
    setStats((prev) => {
      const next = {
        xWins: prev.xWins + (w === 'X' ? 1 : 0),
        oWins: prev.oWins + (w === 'O' ? 1 : 0),
        draws: prev.draws + (w === 'draw' ? 1 : 0),
      };
      saveBest('ttt_x', next.xWins);
      saveBest('ttt_o', next.oWins);
      saveBest('ttt_d', next.draws);
      return next;
    });
  };

  const resetBoard = () => {
    setBoard(Array(9).fill(null));
    setTurn('X');
  };

  const handleCell = (idx: number) => {
    if (board[idx] || winner) return;
    if (vsAi && turn === 'O') return;
    const next = [...board];
    next[idx] = turn;
    setBoard(next);
    const outcome = checkWinner(next);
    if (outcome.winner) {
      recordResult(outcome.winner);
      return;
    }
    if (vsAi && turn === 'X') {
      setTurn('O');
      window.setTimeout(() => {
        const aiCopy = [...next];
        const move = minimaxMove(aiCopy);
        if (move >= 0) {
          aiCopy[move] = 'O';
          setBoard(aiCopy);
          const aiOutcome = checkWinner(aiCopy);
          if (aiOutcome.winner) recordResult(aiOutcome.winner);
          else setTurn('X');
        }
      }, 260);
    } else {
      setTurn(turn === 'X' ? 'O' : 'X');
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => {
            setVsAi(true);
            resetBoard();
          }}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
            vsAi
              ? 'border-indigo-600 bg-indigo-600 text-white'
              : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
          }`}
        >
          {isUr ? 'AI کے ساتھ کھیلیں' : 'vs Smart AI'}
        </button>
        <button
          type="button"
          onClick={() => {
            setVsAi(false);
            resetBoard();
          }}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
            !vsAi
              ? 'border-indigo-600 bg-indigo-600 text-white'
              : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
          }`}
        >
          {isUr ? 'دو کھلاڑی' : '2 Players'}
        </button>
      </div>

      <div className="flex items-center gap-5 text-xs font-mono">
        <span className="text-indigo-500 font-bold">X: {stats.xWins}</span>
        <span className="text-slate-500">{isUr ? 'برابر' : 'Draw'}: {stats.draws}</span>
        <span className="text-rose-500 font-bold">{vsAi ? 'AI' : 'O'}: {stats.oWins}</span>
      </div>

      <div className="grid grid-cols-3 gap-2.5 w-64 sm:w-72">
        {board.map((cell, idx) => {
          const isWinCell = line.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleCell(idx)}
              className={`h-20 sm:h-22 rounded-2xl border-2 text-3xl font-extrabold transition-all cursor-pointer active:scale-95 ${
                isWinCell
                  ? 'border-emerald-500 bg-emerald-500/20 text-emerald-500'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] hover:border-indigo-400'
              } ${cell === 'X' ? 'text-indigo-500' : 'text-rose-500'}`}
            >
              {cell}
            </button>
          );
        })}
      </div>

      <div className="text-sm font-semibold text-slate-800 dark:text-slate-100 min-h-[24px]">
        {winner === 'draw'
          ? isUr
            ? 'میچ برابر رہا!'
            : "It's a draw!"
          : winner
            ? isUr
              ? `${winner === 'O' && vsAi ? 'AI' : winner} جیت گیا!`
              : `${winner === 'O' && vsAi ? 'AI' : `Player ${winner}`} wins!`
            : isUr
              ? `باری: ${turn === 'O' && vsAi ? 'AI...' : turn}`
              : `Turn: ${turn === 'O' && vsAi ? 'AI thinking...' : turn}`}
      </div>

      <button
        type="button"
        onClick={resetBoard}
        className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        <span>{isUr ? 'دوبارہ کھیلیں' : 'New Round'}</span>
      </button>
    </div>
  );
};

/* =========================================================================
   3. 2048 TILE MERGE (Swipe + Arrow/WASD + Mobile Buttons)
   ========================================================================= */
function makeEmpty2048(): number[][] {
  return Array.from({ length: 4 }, () => [0, 0, 0, 0]);
}

function addRandomTile(grid: number[][]): number[][] {
  const copy = grid.map((r) => [...r]);
  const empty: Array<[number, number]> = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (copy[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return copy;
  const [rr, cc] = empty[Math.floor(Math.random() * empty.length)];
  copy[rr][cc] = Math.random() < 0.85 ? 2 : 4;
  return copy;
}

function slideRowLeft(row: number[]): { next: number[]; gained: number } {
  const nums = row.filter((n) => n !== 0);
  const out: number[] = [];
  let gained = 0;
  for (let i = 0; i < nums.length; i++) {
    if (nums[i] === nums[i + 1]) {
      const merged = nums[i] * 2;
      out.push(merged);
      gained += merged;
      i += 1;
    } else {
      out.push(nums[i]);
    }
  }
  while (out.length < 4) out.push(0);
  return { next: out, gained };
}

function moveGrid2048(grid: number[][], dir: 'left' | 'right' | 'up' | 'down'): { next: number[][]; gained: number; moved: boolean } {
  const clone = grid.map((r) => [...r]);
  let totalGained = 0;
  let moved = false;

  const rotate = (g: number[][]): number[][] =>
    g[0].map((_, c) => g.map((r) => r[c]).reverse());

  let rotCount = 0;
  if (dir === 'up') rotCount = 3;
  if (dir === 'right') rotCount = 2;
  if (dir === 'down') rotCount = 1;

  let working = clone;
  for (let i = 0; i < rotCount; i++) working = rotate(working);

  const slid = working.map((row) => {
    const { next, gained } = slideRowLeft(row);
    totalGained += gained;
    if (next.some((v, idx) => v !== row[idx])) moved = true;
    return next;
  });

  let restored = slid;
  for (let i = 0; i < (4 - rotCount) % 4; i++) restored = rotate(restored);

  return { next: moved ? addRandomTile(restored) : grid, gained: totalGained, moved };
}

function canMove2048(grid: number[][]): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === 0) return true;
      if (c < 3 && grid[r][c] === grid[r][c + 1]) return true;
      if (r < 3 && grid[r][c] === grid[r + 1][c]) return true;
    }
  }
  return false;
}

const TILE_COLORS: Record<number, string> = {
  0: 'bg-slate-200/70 dark:bg-slate-800/70 text-transparent',
  2: 'bg-slate-100 text-slate-800',
  4: 'bg-amber-100 text-slate-800',
  8: 'bg-orange-400 text-white',
  16: 'bg-orange-500 text-white',
  32: 'bg-rose-500 text-white',
  64: 'bg-rose-600 text-white',
  128: 'bg-amber-400 text-white',
  256: 'bg-amber-500 text-white',
  512: 'bg-emerald-500 text-white',
  1024: 'bg-indigo-500 text-white',
  2048: 'bg-violet-600 text-white',
};

const Game2048: React.FC<{ isUr: boolean }> = ({ isUr }) => {
  const [grid, setGrid] = useState<number[][]>(() => addRandomTile(addRandomTile(makeEmpty2048())));
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => loadBest('2048_best', 0));
  const touchRef = useRef<{ x: number; y: number } | null>(null);

  const gameOver = !canMove2048(grid);

  const applyMove = useCallback((dir: 'left' | 'right' | 'up' | 'down') => {
    setGrid((prev) => {
      const { next, gained, moved } = moveGrid2048(prev, dir);
      if (!moved) return prev;
      if (gained > 0) {
        setScore((s) => {
          const ns = s + gained;
          setBest((b) => {
            if (ns > b) {
              saveBest('2048_best', ns);
              return ns;
            }
            return b;
          });
          return ns;
        });
      }
      return next;
    });
  }, []);

  const restart = () => {
    setGrid(addRandomTile(addRandomTile(makeEmpty2048())));
    setScore(0);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') applyMove('left');
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') applyMove('right');
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') applyMove('up');
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') applyMove('down');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [applyMove]);

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-full max-w-[320px] flex items-center justify-between text-xs sm:text-sm font-mono">
        <span>
          {isUr ? 'اسکور: ' : 'Score: '}
          <strong className="text-indigo-500">{score}</strong>
        </span>
        <span className="inline-flex items-center gap-1 text-amber-500">
          <Trophy className="w-3.5 h-3.5" />
          <span>{best}</span>
        </span>
        <button
          type="button"
          onClick={restart}
          className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
        >
          <RotateCcw className="w-3 h-3" />
          <span>{isUr ? 'نیا' : 'New'}</span>
        </button>
      </div>

      <div
        className="relative grid grid-cols-4 gap-2 p-3 rounded-2xl bg-slate-300 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 w-[300px] sm:w-[320px] select-none touch-none"
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          if (!touchRef.current) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - touchRef.current.x;
          const dy = t.clientY - touchRef.current.y;
          touchRef.current = null;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
          if (Math.abs(dx) > Math.abs(dy)) applyMove(dx > 0 ? 'right' : 'left');
          else applyMove(dy > 0 ? 'down' : 'up');
        }}
      >
        {grid.flat().map((val, idx) => (
          <div
            key={idx}
            className={`h-15 sm:h-16 rounded-xl flex items-center justify-center font-extrabold font-mono text-lg sm:text-xl transition-colors ${
              TILE_COLORS[val] || 'bg-fuchsia-600 text-white'
            }`}
          >
            {val > 0 ? val : ''}
          </div>
        ))}
        {gameOver && (
          <div className="absolute inset-0 rounded-2xl bg-[#060918]/80 flex flex-col items-center justify-center gap-3 text-white">
            <div className="font-bold text-base">{isUr ? 'کوئی چال باقی نہیں!' : 'No more moves!'}</div>
            <button
              type="button"
              onClick={restart}
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
            >
              {isUr ? 'دوبارہ کھیلیں' : 'Play Again'}
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 w-36 sm:hidden">
        <div />
        <button type="button" onClick={() => applyMove('up')} className="h-10 rounded-xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center">
          <ArrowUp className="w-4 h-4" />
        </button>
        <div />
        <button type="button" onClick={() => applyMove('left')} className="h-10 rounded-xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => applyMove('down')} className="h-10 rounded-xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center">
          <ArrowDown className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => applyMove('right')} className="h-10 rounded-xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center">
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

/* =========================================================================
   4. MEMORY MATCH (Crisp Icon Pairs, Easy 12 / Hard 16)
   ========================================================================= */
const MEMORY_ICONS = [
  { id: 'star', icon: Star, color: 'text-amber-400' },
  { id: 'heart', icon: Heart, color: 'text-rose-500' },
  { id: 'zap', icon: Zap, color: 'text-yellow-400' },
  { id: 'flame', icon: Flame, color: 'text-orange-500' },
  { id: 'crown', icon: Crown, color: 'text-violet-400' },
  { id: 'sun', icon: Sun, color: 'text-emerald-400' },
  { id: 'award', icon: Award, color: 'text-sky-400' },
  { id: 'sparkles', icon: Sparkles, color: 'text-pink-400' },
];

interface MemCard {
  uid: number;
  iconId: string;
  flipped: boolean;
  matched: boolean;
}

function buildDeck(pairCount: number): MemCard[] {
  const chosen = MEMORY_ICONS.slice(0, pairCount);
  const doubled = [...chosen, ...chosen];
  for (let i = doubled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [doubled[i], doubled[j]] = [doubled[j], doubled[i]];
  }
  return doubled.map((item, idx) => ({ uid: idx, iconId: item.id, flipped: false, matched: false }));
}

const MemoryGame: React.FC<{ isUr: boolean }> = ({ isUr }) => {
  const [pairCount, setPairCount] = useState<6 | 8>(6);
  const [cards, setCards] = useState<MemCard[]>(() => buildDeck(6));
  const [flippedIds, setFlippedIds] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [bestMoves, setBestMoves] = useState(() => loadBest('mem_best_6', 0));
  const [locked, setLocked] = useState(false);

  const allMatched = cards.length > 0 && cards.every((c) => c.matched);

  const restart = (pairs: 6 | 8 = pairCount) => {
    setPairCount(pairs);
    setCards(buildDeck(pairs));
    setFlippedIds([]);
    setMoves(0);
    setLocked(false);
    setBestMoves(loadBest(`mem_best_${pairs}`, 0));
  };

  const handleFlip = (uid: number) => {
    if (locked) return;
    const card = cards.find((c) => c.uid === uid);
    if (!card || card.flipped || card.matched) return;

    const nextCards = cards.map((c) => (c.uid === uid ? { ...c, flipped: true } : c));
    const nextFlipped = [...flippedIds, uid];
    setCards(nextCards);
    setFlippedIds(nextFlipped);

    if (nextFlipped.length === 2) {
      setMoves((m) => {
        const nm = m + 1;
        const [a, b] = nextFlipped;
        const ca = nextCards.find((c) => c.uid === a)!;
        const cb = nextCards.find((c) => c.uid === b)!;
        if (ca.iconId === cb.iconId) {
          const matchedCards = nextCards.map((c) =>
            c.uid === a || c.uid === b ? { ...c, matched: true } : c
          );
          setCards(matchedCards);
          setFlippedIds([]);
          if (matchedCards.every((c) => c.matched)) {
            setBestMoves((prevBest) => {
              if (prevBest === 0 || nm < prevBest) {
                saveBest(`mem_best_${pairCount}`, nm);
                return nm;
              }
              return prevBest;
            });
          }
        } else {
          setLocked(true);
          window.setTimeout(() => {
            setCards((cur) =>
              cur.map((c) => (c.uid === a || c.uid === b ? { ...c, flipped: false } : c))
            );
            setFlippedIds([]);
            setLocked(false);
          }, 680);
        }
        return nm;
      });
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => restart(6)}
          className={`px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
            pairCount === 6
              ? 'border-indigo-600 bg-indigo-600 text-white'
              : 'border-slate-300 dark:border-slate-700'
          }`}
        >
          {isUr ? 'آسان (12 کارڈ)' : 'Easy (12)'}
        </button>
        <button
          type="button"
          onClick={() => restart(8)}
          className={`px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
            pairCount === 8
              ? 'border-indigo-600 bg-indigo-600 text-white'
              : 'border-slate-300 dark:border-slate-700'
          }`}
        >
          {isUr ? 'مشکل (16 کارڈ)' : 'Hard (16)'}
        </button>
      </div>

      <div className="flex items-center gap-5 text-xs font-mono">
        <span>
          {isUr ? 'چالیں: ' : 'Moves: '}
          <strong className="text-indigo-500">{moves}</strong>
        </span>
        {bestMoves > 0 && (
          <span className="inline-flex items-center gap-1 text-amber-500">
            <Trophy className="w-3.5 h-3.5" />
            <span>{bestMoves}</span>
          </span>
        )}
        <button
          type="button"
          onClick={() => restart(pairCount)}
          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
        >
          <RotateCcw className="w-3 h-3" />
          <span>{isUr ? 'نیا' : 'Reset'}</span>
        </button>
      </div>

      <div className="grid grid-cols-4 gap-2.5 w-[300px] sm:w-[340px]">
        {cards.map((card) => {
          const def = MEMORY_ICONS.find((i) => i.id === card.iconId)!;
          const Icon = def.icon;
          const show = card.flipped || card.matched;
          return (
            <button
              key={card.uid}
              type="button"
              onClick={() => handleFlip(card.uid)}
              className={`h-16 sm:h-18 rounded-2xl border-2 flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
                card.matched
                  ? 'border-emerald-500 bg-emerald-500/15'
                  : show
                    ? 'border-indigo-500 bg-white dark:bg-[#0D132D]'
                    : 'border-slate-300 dark:border-slate-700 bg-gradient-to-br from-indigo-600 to-violet-700 hover:brightness-110'
              }`}
            >
              {show ? <Icon className={`w-7 h-7 ${def.color}`} /> : <Brain className="w-5 h-5 text-white/40" />}
            </button>
          );
        })}
      </div>

      {allMatched && (
        <div className="text-sm font-bold text-emerald-500">
          {isUr ? `شاباش! آپ نے ${moves} چالوں میں مکمل کر لیا!` : `Awesome! Completed in ${moves} moves!`}
        </div>
      )}
    </div>
  );
};

/* =========================================================================
   5. SKY HOPPER (One-Tap Flappy-style Canvas Arcade)
   ========================================================================= */
const SkyHopperGame: React.FC<{ isUr: boolean }> = ({ isUr }) => {
  const W = 320;
  const H = 400;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const stateRef = useRef({
    birdY: 180,
    vel: 0,
    pipes: [] as Array<{ x: number; gapY: number; passed: boolean }>,
    score: 0,
    frame: 0,
  });

  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => loadBest('sky_best', 0));
  const [status, setStatus] = useState<'ready' | 'playing' | 'over'>('ready');

  const drawScene = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0F172A');
    sky.addColorStop(0.7, '#1E293B');
    sky.addColorStop(1, '#0F766E');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Distant stars
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      ctx.arc((i * 73) % W, (i * 41) % 210, (i % 2) + 1, 0, Math.PI * 2);
      ctx.fill();
    }

    const gapH = 112;
    const pipeW = 46;
    stateRef.current.pipes.forEach((p) => {
      ctx.fillStyle = '#10B981';
      ctx.fillRect(p.x, 0, pipeW, p.gapY);
      ctx.fillRect(p.x, p.gapY + gapH, pipeW, H - (p.gapY + gapH) - 24);
      ctx.fillStyle = '#34D399';
      ctx.fillRect(p.x - 3, p.gapY - 12, pipeW + 6, 12);
      ctx.fillRect(p.x - 3, p.gapY + gapH, pipeW + 6, 12);
    });

    // Ground
    ctx.fillStyle = '#064E3B';
    ctx.fillRect(0, H - 24, W, 24);
    ctx.fillStyle = '#34D399';
    ctx.fillRect(0, H - 24, W, 3);

    // Bird
    const by = stateRef.current.birdY;
    ctx.save();
    ctx.translate(82, by);
    ctx.rotate(Math.max(-0.45, Math.min(0.6, stateRef.current.vel * 0.08)));
    ctx.fillStyle = '#FBBF24';
    ctx.beginPath();
    ctx.ellipse(0, 0, 15, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.moveTo(12, -2);
    ctx.lineTo(21, 2);
    ctx.lineTo(12, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(5, -4, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(6.5, -4, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }, []);

  const stopLoop = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const startOrFlap = useCallback(() => {
    if (status === 'ready' || status === 'over') {
      stateRef.current = {
        birdY: 180,
        vel: -6.2,
        pipes: [{ x: W + 80, gapY: 100 + Math.random() * 120, passed: false }],
        score: 0,
        frame: 0,
      };
      setScore(0);
      setStatus('playing');
    } else {
      stateRef.current.vel = -6.2;
    }
  }, [status]);

  useEffect(() => {
    drawScene();
  }, [drawScene]);

  useEffect(() => {
    if (status !== 'playing') return;
    const gapH = 112;
    const pipeW = 46;
    const tick = () => {
      const s = stateRef.current;
      s.frame += 1;
      s.vel += 0.34;
      s.birdY += s.vel;

      if (s.frame % 92 === 0) {
        s.pipes.push({ x: W + 20, gapY: 60 + Math.random() * 165, passed: false });
      }
      s.pipes.forEach((p) => {
        p.x -= 2.3;
        if (!p.passed && p.x + pipeW < 82) {
          p.passed = true;
          s.score += 1;
          setScore(s.score);
          setBest((b) => {
            if (s.score > b) {
              saveBest('sky_best', s.score);
              return s.score;
            }
            return b;
          });
        }
      });
      s.pipes = s.pipes.filter((p) => p.x > -pipeW - 10);

      const hitGround = s.birdY + 12 >= H - 24 || s.birdY - 12 <= 0;
      const hitPipe = s.pipes.some(
        (p) =>
          82 + 12 > p.x &&
          82 - 12 < p.x + pipeW &&
          (s.birdY - 10 < p.gapY || s.birdY + 10 > p.gapY + gapH)
      );

      drawScene();
      if (hitGround || hitPipe) {
        setStatus('over');
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return stopLoop;
  }, [status, drawScene]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'ArrowUp') {
        e.preventDefault();
        startOrFlap();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [startOrFlap]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="w-[320px] flex items-center justify-between text-xs sm:text-sm font-mono">
        <span>
          {isUr ? 'اسکور: ' : 'Score: '}
          <strong className="text-amber-400">{score}</strong>
        </span>
        <span className="inline-flex items-center gap-1 text-amber-500">
          <Trophy className="w-3.5 h-3.5" />
          <span>{best}</span>
        </span>
      </div>

      <div
        onClick={startOrFlap}
        className="relative rounded-2xl overflow-hidden border-2 border-slate-300 dark:border-slate-700 cursor-pointer select-none touch-none"
      >
        <canvas ref={canvasRef} width={W} height={H} className="block w-[300px] h-[375px] sm:w-[320px] sm:h-[400px]" />
        {status !== 'playing' && (
          <div className="absolute inset-0 bg-[#060918]/70 flex flex-col items-center justify-center gap-3 text-center p-4">
            <div className="text-lg font-bold text-white">
              {status === 'over'
                ? isUr
                  ? `گیم ختم! اسکور: ${score}`
                  : `Game Over · Score: ${score}`
                : isUr
                  ? 'اسکائی برڈ اڑانے کے لیے ٹیپ کریں!'
                  : 'Tap or press Space to fly!'}
            </div>
            <button
              type="button"
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold cursor-pointer inline-flex items-center gap-2"
            >
              <Play className="w-4 h-4" />
              <span>{isUr ? 'شروع کریں' : 'Play'}</span>
            </button>
          </div>
        )}
      </div>
      <p className="text-[11px] text-slate-500">
        {isUr ? 'پرندہ اوپر اڑانے کے لیے اسکرین پر کلک/ٹیپ یا Space دبائیں' : 'Tap / click canvas or press Spacebar to flap'}
      </p>
    </div>
  );
};

/* =========================================================================
   MAIN 27-GAME ARCADE WORKSPACE (REAL ACCOUNT BALANCE SYNC + 8 REAL GAMES)
   ========================================================================= */
export const GamesArcadeWorkspace: React.FC<GamesArcadeWorkspaceProps> = ({
  language,
  user,
  onCreditsUpdated,
  onRequireAuth,
}) => {
  const isUr = language === 'ur';
  const realBalanceMode = Boolean(user);
  const [activeGame, setActiveGame] = useState<GameKey | null>(null);
  const [category, setCategory] = useState<GameCategory>('all');
  const [funCoins, setFunCoins] = useState<number>(() => loadBest('fun_coins', 1000));
  const [syncMsg, setSyncMsg] = useState<string>('');
  const [showLedger, setShowLedger] = useState(false);
  const [ledger, setLedger] = useState<{ dailyNet: number; dailyCap: number; entries: LedgerEntry[] }>({
    dailyNet: 0,
    dailyCap: 2000,
    entries: [],
  });
  const [skillStake, setSkillStake] = useState<number>(0);
  const [activeLockedStake, setActiveLockedStake] = useState<number>(0);
  const [gameInstanceKey, setGameInstanceKey] = useState<number>(0);

  const runnerBufferRef = useRef<number>(0);
  const balanceDisplay = user ? user.credits : funCoins;

  useEffect(() => {
    if (!activeGame) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveGame(null);
        setActiveLockedStake(0);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [activeGame]);

  const loadLedger = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiRequest<{
        creditsRemaining: number;
        dailyNet: number;
        dailyCap: number;
        entries: LedgerEntry[];
      }>('/api/games/ledger');
      setLedger({ dailyNet: data.dailyNet, dailyCap: data.dailyCap, entries: data.entries });
      onCreditsUpdated?.(data.creditsRemaining);
    } catch {
      // ignore transient error
    }
  }, [user, onCreditsUpdated]);

  useEffect(() => {
    if (showLedger && user) loadLedger();
  }, [showLedger, user, loadLedger]);

  const showToast = useCallback((msg: string) => {
    setSyncMsg(msg);
    window.setTimeout(() => setSyncMsg((cur) => (cur === msg ? '' : cur)), 3200);
  }, []);

  const settleServerDelta = useCallback(
    async (
      gameId: string,
      delta: number,
      kind: 'win' | 'loss' | 'stake' | 'refund' | 'reward',
      note = ''
    ): Promise<boolean> => {
      if (!user) {
        setFunCoins((prev) => {
          const next = Math.max(0, prev + delta);
          saveBest('fun_coins', next);
          return next;
        });
        return true;
      }
      if (delta === 0) return true;
      try {
        const res = await apiRequest<{
          appliedDelta: number;
          creditsRemaining: number;
          capped: boolean;
        }>('/api/games/settle', {
          method: 'POST',
          body: JSON.stringify({ gameId, delta, kind, note }),
        });
        onCreditsUpdated?.(res.creditsRemaining);
        if (res.capped) {
          showToast(isUr ? 'آج کی زیادہ سے زیادہ جیت کی حد مکمل ہو گئی۔' : 'Daily game reward cap reached.');
        }
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Balance sync error');
        return false;
      }
    },
    [user, onCreditsUpdated, isUr, showToast]
  );

  // Flush buffered runner coin pickups every 2.5s so live gameplay never spams API
  useEffect(() => {
    if (!user) return;
    const id = window.setInterval(() => {
      const pending = runnerBufferRef.current;
      if (pending >= 10) {
        const creditsToAward = Math.min(50, Math.floor(pending / 10));
        runnerBufferRef.current = pending - creditsToAward * 10;
        if (creditsToAward > 0 && activeGame) {
          void settleServerDelta(activeGame, creditsToAward, 'reward', `Runner coins (+${creditsToAward})`);
        }
      }
    }, 2500);
    return () => window.clearInterval(id);
  }, [user, activeGame, settleServerDelta]);

  const handleDeltaCoins = useCallback(
    (delta: number, note?: string) => {
      if (!user) {
        setFunCoins((prev) => {
          const next = Math.max(0, prev + delta);
          saveBest('fun_coins', next);
          return next;
        });
        return;
      }
      const gId = activeGame || '788star';
      void settleServerDelta(gId, delta, delta >= 0 ? 'win' : 'stake', note || `${gId} ${delta >= 0 ? '+' : ''}${delta}`);
    },
    [user, activeGame, settleServerDelta]
  );

  const handleRunnerEarnCoins = useCallback(
    (coinsCollected: number) => {
      if (!user) {
        setFunCoins((prev) => {
          const next = Math.max(0, prev + coinsCollected);
          saveBest('fun_coins', next);
          return next;
        });
        return;
      }
      runnerBufferRef.current += coinsCollected;
    },
    [user]
  );

  const handleServerSpin788 = useCallback(
    async (bet: number) => {
      try {
        const res = await apiRequest<{
          reels: [number, number, number];
          outcome: 'jackpot' | 'pair' | 'loss';
          payout: number;
          creditsRemaining: number;
          capped?: boolean;
        }>('/api/games/788-spin', {
          method: 'POST',
          body: JSON.stringify({ bet }),
        });
        onCreditsUpdated?.(res.creditsRemaining);
        return res;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Spin failed');
        return null;
      }
    },
    [onCreditsUpdated, showToast]
  );

  const handleServerSpinWheel = useCallback(async () => {
    try {
      const res = await apiRequest<{ sliceIndex: number; prize: number; creditsRemaining: number }>(
        '/api/games/wheel-spin',
        { method: 'POST', body: JSON.stringify({}) }
      );
      onCreditsUpdated?.(res.creditsRemaining);
      return res;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Spin failed');
      return null;
    }
  }, [onCreditsUpdated, showToast]);

  const startSkillMatchWithStake = async (stake: number) => {
    if (!activeGame) return;
    if (stake > 0) {
      if (balanceDisplay < stake) {
        showToast(isUr ? `بیلنس ناکافی ہے (${balanceDisplay})` : `Insufficient balance (${balanceDisplay}).`);
        return;
      }
      const ok = await settleServerDelta(activeGame, -stake, 'stake', `${activeGame} entry stake (-${stake})`);
      if (!ok) return;
      showToast(isUr ? `${stake} کریڈٹ شرط لگ گئی — جیت پر ${stake * 2} ملیں گے!` : `Staked ${stake} credits — win ${stake * 2}!`);
    }
    setSkillStake(stake);
    setActiveLockedStake(stake);
    setGameInstanceKey((k) => k + 1);
  };

  const handleRealGameOutcome = useCallback(
    (outcome: 'win' | 'loss' | 'draw') => {
      if (!activeGame || activeLockedStake <= 0) return;
      const stake = activeLockedStake;
      setActiveLockedStake(0);
      if (outcome === 'win') {
        const prize = stake * 2;
        void settleServerDelta(activeGame, prize, 'win', `${activeGame} WIN (+${prize})`);
        showToast(isUr ? `مبارک ہو! +${prize} کریڈٹ آپ کے بیلنس میں شامل!` : `Victory! +${prize} credits added to your balance!`);
      } else if (outcome === 'draw') {
        void settleServerDelta(activeGame, stake, 'refund', `${activeGame} Draw refund (+${stake})`);
        showToast(isUr ? `میچ برابر — ${stake} واپس مل گئے!` : `Draw — ${stake} credits refunded!`);
      } else {
        showToast(isUr ? `آپ ہار گئے (−${stake} کریڈٹ کٹ گئے)` : `Match lost (−${stake} credits deducted).`);
      }
    },
    [activeGame, activeLockedStake, settleServerDelta, showToast]
  );

  const games: Array<{
    id: GameKey;
    category: Exclude<GameCategory, 'all'>;
    nameEn: string;
    nameUr: string;
    descEn: string;
    descUr: string;
    icon: React.FC<{ className?: string }>;
    tone: string;
    badge?: string;
  }> = [
    {
      id: 'ludo',
      category: 'real',
      nameEn: 'Ludo Classic (AI / Friends)',
      nameUr: 'اصلی لوڈو (AI / دوست)',
      descEn: '2P/4P friends or vs 3 AI · real dice & captures',
      descUr: '2 یا 4 دوستوں یا AI کے ساتھ اصلی لوڈو',
      icon: Dices,
      tone: 'text-rose-400 bg-rose-500/20',
      badge: 'LUDO',
    },
    {
      id: 'snakesladders',
      category: 'real',
      nameEn: 'Snakes & Ladders',
      nameUr: 'سانپ سیڑھی',
      descEn: 'Classic 100-square board vs AI or 2P',
      descUr: 'اصلی 100 خانے سانپ سیڑھی — AI یا 2 دوست',
      icon: Dices,
      tone: 'text-emerald-400 bg-emerald-500/15',
      badge: 'NEW',
    },
    {
      id: 'connect4',
      category: 'real',
      nameEn: 'Connect Four',
      nameUr: 'کنیکٹ 4',
      descEn: 'Gravity disc drop — 4 in a row wins',
      descUr: '4 گوٹیاں سیدھی ملا کر جیتیں — AI / 2P',
      icon: Grid3X3,
      tone: 'text-sky-400 bg-sky-500/15',
      badge: 'NEW',
    },
    {
      id: 'reversi',
      category: 'real',
      nameEn: 'Othello / Reversi',
      nameUr: 'اوتھیلو (ریورسی)',
      descEn: '8-direction disc flipping vs Smart AI',
      descUr: 'گوٹیاں پلٹ کر بورڈ جیتیں',
      icon: CircleDot,
      tone: 'text-green-400 bg-green-500/15',
      badge: 'NEW',
    },
    {
      id: 'wordguess',
      category: 'real',
      nameEn: 'Word Guess',
      nameUr: 'ورڈ گیس (لفظ پزل)',
      descEn: 'Guess secret words with Urdu/EN hints',
      descUr: 'اشاروں سے چھپا ہوا لفظ پہچانیں',
      icon: Brain,
      tone: 'text-amber-400 bg-amber-500/15',
      badge: 'NEW',
    },
    {
      id: 'match3',
      category: 'real',
      nameEn: 'Gem Match-3',
      nameUr: 'جیم میچ-3',
      descEn: 'Swap gems, clear combos & hit 300',
      descUr: 'ایک جیسے 3 ہیرے ملا کر اسکور بنائیں',
      icon: Gem,
      tone: 'text-fuchsia-400 bg-fuchsia-500/15',
      badge: 'NEW',
    },
    {
      id: 'simon',
      category: 'real',
      nameEn: 'Simon Memory',
      nameUr: 'سائمن میموری',
      descEn: 'Repeat glowing light & tone sequence',
      descUr: 'روشنی اور آواز کی ترتیب دہرائیں',
      icon: Zap,
      tone: 'text-cyan-400 bg-cyan-500/15',
      badge: 'NEW',
    },
    {
      id: 'chess',
      category: 'real',
      nameEn: 'Real Chess',
      nameUr: 'اصلی شطرنج',
      descEn: 'Full legal rules, checkmate, castling & AI',
      descUr: 'مکمل اصلی قواعد، چیک میٹ، AI اور 2 کھلاڑی',
      icon: Crown,
      tone: 'text-amber-300 bg-amber-500/20',
      badge: 'REAL',
    },
    {
      id: 'checkers',
      category: 'real',
      nameEn: 'Real Checkers',
      nameUr: 'اصلی چیکرز',
      descEn: 'Mandatory jump, multi-jump & kings',
      descUr: 'جمپ لازمی، ڈبل جمپ اور کنگ پروموشن',
      icon: CircleDot,
      tone: 'text-rose-400 bg-rose-500/15',
      badge: 'REAL',
    },
    {
      id: 'pool',
      category: 'real',
      nameEn: '8-Ball Pool',
      nameUr: '8-بال پول',
      descEn: 'Real 2D physics cue stick & pockets',
      descUr: 'اصلی فزکس کیو اسٹک اور 15 گیندیں',
      icon: Target,
      tone: 'text-green-400 bg-green-500/15',
      badge: 'REAL',
    },
    {
      id: 'carrom',
      category: 'real',
      nameEn: 'Carrom Board',
      nameUr: 'کیرم بورڈ',
      descEn: 'Striker slider, flick shots & red Queen',
      descUr: 'اصلی کیرم، اسٹرائیکر اور سرخ کوئین',
      icon: Sparkles,
      tone: 'text-orange-400 bg-orange-500/15',
      badge: 'REAL',
    },
    {
      id: 'tetris',
      category: 'real',
      nameEn: 'Real Tetris',
      nameUr: 'اصلی ٹیٹرس',
      descEn: '7 tetrominoes, ghost drop & line clears',
      descUr: '7 بلاکس، روٹیشن اور لیول اسپیڈ',
      icon: Layers,
      tone: 'text-cyan-400 bg-cyan-500/15',
      badge: 'REAL',
    },
    {
      id: 'minesweeper',
      category: 'real',
      nameEn: 'Minesweeper',
      nameUr: 'مائن سویپر',
      descEn: 'Classic safe first-click bomb logic',
      descUr: 'کلاسک بم پزل، جھنڈا اور ٹائمر',
      icon: Bomb,
      tone: 'text-slate-300 bg-slate-500/20',
      badge: 'REAL',
    },
    {
      id: 'airhockey',
      category: 'real',
      nameEn: 'Air Hockey',
      nameUr: 'ایئر ہاکی',
      descEn: 'Real puck physics vs smart AI (to 7)',
      descUr: 'اصلی فزکس پک گیم — 7 گول پر جیت',
      icon: Flame,
      tone: 'text-sky-400 bg-sky-500/15',
      badge: 'REAL',
    },
    {
      id: 'hassanking',
      category: 'action',
      nameEn: 'Hassan King Runner',
      nameUr: 'حسان کنگ رنر',
      descEn: 'Signature royal runner with H-A-S-S-A-N turbo',
      descUr: 'حسان کا اپنا شاہی رنر — H-A-S-S-A-N ٹربو',
      icon: Crown,
      tone: 'text-emerald-300 bg-emerald-500/20',
      badge: 'HASSAN',
    },
    {
      id: 'subway',
      category: 'action',
      nameEn: 'Subway Surfer Real',
      nameUr: 'ریل سب وے سرفر',
      descEn: 'Daytime tracks, trains, magnet & hoverboard',
      descUr: 'دن کی روشنی میں ٹرینیں، میگنیٹ اور ہوور بورڈ',
      icon: TrainFront,
      tone: 'text-sky-400 bg-sky-500/15',
      badge: 'REAL',
    },
    {
      id: 'carrace',
      category: 'action',
      nameEn: 'Highway Car Race',
      nameUr: 'ہائی وے کار ریس',
      descEn: '4-lane traffic racer with nitro boost',
      descUr: '4 لین اسپورٹس کار ریس اور نائٹرو اسپیڈ',
      icon: Car,
      tone: 'text-rose-400 bg-rose-500/15',
      badge: 'REAL',
    },
    {
      id: 'cricket',
      category: 'action',
      nameEn: 'Cricket Premier',
      nameUr: 'کرکٹ پریمیئر',
      descEn: 'Time shots for 4s, SIXes & high runs',
      descUr: 'چوکے، چھکے اور شاندار بیٹنگ ٹائمنگ',
      icon: Trophy,
      tone: 'text-emerald-400 bg-emerald-500/15',
      badge: 'NEW',
    },
    {
      id: 'penalty',
      category: 'action',
      nameEn: 'Penalty Shootout',
      nameUr: 'فٹ بال پینلٹی',
      descEn: 'Beat the diving keeper in 5 shots',
      descUr: 'گول کیپر کو چکما دے کر گول کریں',
      icon: CircleDot,
      tone: 'text-amber-400 bg-amber-500/15',
      badge: 'NEW',
    },
    {
      id: 'fruitslice',
      category: 'action',
      nameEn: 'Fruit Slice Ninja',
      nameUr: 'فروٹ سلائس ننجا',
      descEn: 'Swipe to slice flying fruits, dodge bombs',
      descUr: 'سوائپ کر کے پھل کاٹیں، بم سے بچیں',
      icon: Swords,
      tone: 'text-orange-400 bg-orange-500/15',
      badge: 'NEW',
    },
    {
      id: '788star',
      category: 'arcade788',
      nameEn: '788 Star Arcade',
      nameUr: '788 اسٹار آرکیڈ',
      descEn: 'Original neon 3-reel fun game',
      descUr: 'نیا 788 نیون آرکیڈ گیم (مفت)',
      icon: Crown,
      tone: 'text-amber-400 bg-amber-500/15',
      badge: '788',
    },
    {
      id: 'rocket',
      category: 'arcade788',
      nameEn: 'Sky Rocket',
      nameUr: 'اسکائی راکٹ',
      descEn: 'Collect multiplier before burst',
      descUr: 'پھٹنے سے پہلے پوائنٹس جمع کریں',
      icon: Rocket,
      tone: 'text-indigo-400 bg-indigo-500/15',
      badge: '788',
    },
    {
      id: 'wheel',
      category: 'arcade788',
      nameEn: 'Lucky Spin Wheel',
      nameUr: 'لکی اسپن وہیل',
      descEn: 'Spin for free bonus points',
      descUr: 'مفت بونس پوائنٹس کے لیے گھمائیں',
      icon: Star,
      tone: 'text-yellow-400 bg-yellow-500/15',
      badge: '788',
    },
    {
      id: 'mines',
      category: 'arcade788',
      nameEn: 'Mines Quest',
      nameUr: 'مائنز پزل',
      descEn: 'Find diamonds, avoid bombs',
      descUr: 'ہیرے تلاش کریں، بم سے بچیں',
      icon: Gem,
      tone: 'text-cyan-400 bg-cyan-500/15',
      badge: '788',
    },
    {
      id: 'brick',
      category: 'action',
      nameEn: 'Brick Breaker',
      nameUr: 'برک بریکر',
      descEn: 'Smash neon bricks with paddle',
      descUr: 'گیند سے تمام اینٹیں توڑیں',
      icon: Layers,
      tone: 'text-sky-400 bg-sky-500/15',
    },
    {
      id: 'space',
      category: 'action',
      nameEn: 'Space Shooter',
      nameUr: 'اسپیس شوٹر',
      descEn: 'Dodge & blast meteors',
      descUr: 'شہاب ثاقب تباہ کریں',
      icon: Flame,
      tone: 'text-rose-400 bg-rose-500/15',
    },
    {
      id: 'mole',
      category: 'action',
      nameEn: 'Whack-a-Mole',
      nameUr: 'ہٹ دی مول',
      descEn: '30s fast reflex tapper',
      descUr: 'تیز رفتاری سے ہٹ کریں',
      icon: Target,
      tone: 'text-amber-500 bg-amber-500/15',
    },
    {
      id: 'color',
      category: 'puzzle',
      nameEn: 'Color Tap Reflex',
      nameUr: 'کلر ٹیپ چیلنج',
      descEn: 'Match the ink color fast',
      descUr: 'لفظ کے رنگ کو پہچانیں',
      icon: Palette,
      tone: 'text-fuchsia-400 bg-fuchsia-500/15',
    },
    {
      id: 'snake',
      category: 'action',
      nameEn: 'Snake Classic',
      nameUr: 'سانپ گیم',
      descEn: 'Eat apples & grow long',
      descUr: 'سیب کھائیں اور اسکور بڑھائیں',
      icon: Zap,
      tone: 'text-emerald-500 bg-emerald-500/15',
    },
    {
      id: 'skybird',
      category: 'action',
      nameEn: 'Sky Hopper',
      nameUr: 'اسکائی برڈ',
      descEn: 'Tap to fly through gates',
      descUr: 'ٹیپ کر کے رکاوٹیں پار کریں',
      icon: Sparkles,
      tone: 'text-amber-400 bg-amber-500/15',
    },
    {
      id: 'tictactoe',
      category: 'puzzle',
      nameEn: 'Tic-Tac-Toe',
      nameUr: 'ٹک ٹیک ٹو',
      descEn: 'Smart AI or 2 players',
      descUr: 'AI یا دوست کے ساتھ',
      icon: Grid3X3,
      tone: 'text-indigo-500 bg-indigo-500/15',
    },
    {
      id: '2048',
      category: 'puzzle',
      nameEn: '2048 Puzzle',
      nameUr: '2048 پزل',
      descEn: 'Slide & merge tiles',
      descUr: 'نمبرز ملا کر 2048 بنائیں',
      icon: Layers,
      tone: 'text-orange-500 bg-orange-500/15',
    },
    {
      id: 'memory',
      category: 'puzzle',
      nameEn: 'Memory Match',
      nameUr: 'میموری میچ',
      descEn: 'Match hidden icon pairs',
      descUr: 'ایک جیسے کارڈز ڈھونڈیں',
      icon: Brain,
      tone: 'text-violet-500 bg-violet-500/15',
    },
  ];

  const visibleGames = category === 'all' ? games : games.filter((g) => g.category === category);
  const activeMeta = activeGame ? games.find((g) => g.id === activeGame) || null : null;

  const filterTabs: Array<{ id: GameCategory; en: string; ur: string }> = [
    { id: 'all', en: `All (${games.length})`, ur: `سب (${games.length})` },
    { id: 'real', en: 'Real Skill (14)', ur: 'اصلی گیمیں (14)' },
    { id: 'action', en: 'Action', ur: 'ایکشن' },
    { id: 'arcade788', en: '788 Arcade', ur: '788 آرکیڈ' },
    { id: 'puzzle', en: 'Puzzle & Brain', ur: 'پزل' },
  ];

  return (
    <div className="space-y-5">
      {/* Header with Live Synced Account Credits Balance */}
      <div className="bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Gamepad2 className="w-5 h-5" />
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              {isUr ? 'گیمز زون (33 گیمیں)' : 'Games Zone (33 Games)'}
            </h1>
            <button
              type="button"
              onClick={() => {
                setActiveLockedStake(0);
                setSkillStake(0);
                setActiveGame('ludo');
              }}
              className="px-3 py-1 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow"
            >
              <Dices className="w-3.5 h-3.5" />
              <span>{isUr ? 'ابھی لوڈو کھیلیں' : 'Play Ludo Now'}</span>
            </button>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {realBalanceMode
              ? isUr
                ? 'جیتنے پر کوائنز آپ کے اصل اکاؤنٹ بیلنس میں شامل ہوں گے اور ہارنے پر کٹ جائیں گے (ایپ کریڈٹس، نکالنے کی نقد رقم نہیں)۔'
                : 'Synced with your real account credits balance — wins add credits and losses deduct them (app credits only, not withdrawable cash).'
              : isUr
                ? 'اصلی بیلنس کے ساتھ کھیلنے کے لیے لاگ ان کریں — مہمان موڈ میں مفت پریکٹس پوائنٹس دستیاب ہیں۔'
                : 'Sign in to play with your real account balance — guest mode uses free practice points.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center gap-2 text-xs sm:text-sm font-mono font-bold text-amber-600 dark:text-amber-300">
            <Coins className="w-4 h-4" />
            <span>{balanceDisplay.toLocaleString()}</span>
            <span className="text-[11px] font-sans font-normal opacity-80">
              {realBalanceMode ? (isUr ? 'اصل بیلنس' : 'Credits') : isUr ? 'پریکٹس' : 'Practice'}
            </span>
          </div>
          {realBalanceMode ? (
            <button
              type="button"
              onClick={() => setShowLedger((v) => !v)}
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-500/20 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span>{isUr ? 'جیت/ہار ہسٹری' : 'History'}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => handleDeltaCoins(500)}
                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>{isUr ? '+500' : '+500'}</span>
              </button>
              {onRequireAuth && (
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
                >
                  {isUr ? 'لاگ ان' : 'Sign In'}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {syncMsg && (
        <div className="rounded-xl bg-indigo-500/15 border border-indigo-500/30 px-4 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-200">
          {syncMsg}
        </div>
      )}

      {showLedger && realBalanceMode && (
        <div className="bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold">
            <span>{isUr ? 'آج کی گیم ٹرانزیکشنز' : "Today's Game Balance Ledger"}</span>
            <span className="font-mono text-amber-500">
              {isUr ? 'آج:' : 'Today:'} {ledger.dailyNet >= 0 ? `+${ledger.dailyNet}` : ledger.dailyNet} / +{ledger.dailyCap}
            </span>
          </div>
          {ledger.entries.length === 0 ? (
            <p className="text-xs text-slate-400">{isUr ? 'ابھی کوئی ریکارڈ نہیں ہے۔' : 'No game transactions yet.'}</p>
          ) : (
            <div className="max-h-48 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {ledger.entries.map((e) => (
                <div key={e.id} className="py-1.5 flex items-center justify-between gap-2 font-mono">
                  <span className="truncate text-slate-600 dark:text-slate-300 font-sans">
                    {e.note || e.gameId}
                  </span>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className={e.delta >= 0 ? 'text-emerald-500 font-bold' : 'text-rose-500 font-bold'}>
                      {e.delta >= 0 ? `+${e.delta}` : e.delta}
                    </span>
                    <span className="text-slate-400">{e.balanceAfter}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {filterTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setCategory(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
              category === t.id
                ? 'border-indigo-600 bg-indigo-600 text-white'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D132D] text-slate-600 dark:text-slate-300 hover:border-indigo-400'
            }`}
          >
            {isUr ? t.ur : t.en}
          </button>
        ))}
      </div>

      {/* 33-Game Selector Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-7 gap-2.5">
        {visibleGames.map((g) => {
          const Icon = g.icon;
          const active = activeGame === g.id;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => {
                setActiveLockedStake(0);
                setSkillStake(0);
                setActiveGame((cur) => (cur === g.id ? null : g.id));
              }}
              className={`text-start rounded-2xl border p-3 transition-all cursor-pointer space-y-1.5 ${
                active
                  ? 'border-indigo-600 bg-indigo-500/10 ring-2 ring-indigo-500/20'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D132D] hover:border-indigo-400'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${g.tone}`}>
                  <Icon className="w-4 h-4" />
                </div>
                {g.badge && (
                  <span className="text-[10px] font-bold font-mono text-amber-500">{g.badge}</span>
                )}
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                  {isUr ? g.nameUr : g.nameEn}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1">
                  {isUr ? g.descUr : g.descEn}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Game Stage with Prominent Close (X) Button */}
      {activeGame && activeMeta ? (
        <div className="bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3 mb-5">
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                {isUr ? activeMeta.nameUr : activeMeta.nameEn}
              </h2>
              <p className="text-[11px] text-slate-500">
                {isUr ? activeMeta.descUr : activeMeta.descEn}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveLockedStake(0);
                setSkillStake(0);
                setActiveGame(null);
              }}
              aria-label={isUr ? 'گیم بند کریں' : 'Close game'}
              className="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500 hover:text-white text-rose-600 dark:text-rose-400 border border-rose-500/30 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
              <span>{isUr ? 'بند کریں' : 'Close'}</span>
            </button>
          </div>

          {REAL_SKILL_IDS.has(activeGame) && (
            <div className="mb-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                {activeLockedStake > 0
                  ? isUr
                    ? `موجودہ شرط: ${activeLockedStake} کریڈٹ (جیتنے پر +${activeLockedStake * 2})`
                    : `Active stake: ${activeLockedStake} credits (Win: +${activeLockedStake * 2})`
                  : isUr
                    ? 'میچ شرط لگائیں (اختیاری):'
                    : 'Optional match stake:'}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {[0, 10, 25, 50].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => void startSkillMatchWithStake(v)}
                    className={`px-2.5 py-1 rounded-lg font-mono font-bold border cursor-pointer ${
                      (activeLockedStake === v && v > 0) || (activeLockedStake === 0 && skillStake === v)
                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                        : 'border-slate-300 dark:border-slate-700 hover:border-amber-400'
                    }`}
                  >
                    {v === 0 ? (isUr ? 'مفت' : 'Free') : `${v}`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeGame === 'chess' && (
            <RealChessGame key={`chess-${gameInstanceKey}`} isUr={isUr} onGameOutcome={handleRealGameOutcome} />
          )}
          {activeGame === 'checkers' && (
            <RealCheckersGame key={`checkers-${gameInstanceKey}`} isUr={isUr} onGameOutcome={handleRealGameOutcome} />
          )}
          {activeGame === 'ludo' && (
            <RealLudoGame key={`ludo-${gameInstanceKey}`} isUr={isUr} onGameOutcome={handleRealGameOutcome} />
          )}
          {activeGame === 'pool' && (
            <RealPoolGame key={`pool-${gameInstanceKey}`} isUr={isUr} onGameOutcome={handleRealGameOutcome} />
          )}
          {activeGame === 'carrom' && (
            <RealCarromGame key={`carrom-${gameInstanceKey}`} isUr={isUr} onGameOutcome={handleRealGameOutcome} />
          )}
          {activeGame === 'tetris' && (
            <RealTetrisGame key={`tetris-${gameInstanceKey}`} isUr={isUr} onGameOutcome={handleRealGameOutcome} />
          )}
          {activeGame === 'minesweeper' && (
            <RealMinesweeperGame key={`mine-${gameInstanceKey}`} isUr={isUr} onGameOutcome={handleRealGameOutcome} />
          )}
          {activeGame === 'airhockey' && (
            <RealAirHockeyGame key={`ah-${gameInstanceKey}`} isUr={isUr} onGameOutcome={handleRealGameOutcome} />
          )}
          {activeGame === 'snakesladders' && (
            <SnakesAndLaddersGame key={`sl-${gameInstanceKey}`} isUr={isUr} onGameOutcome={handleRealGameOutcome} />
          )}
          {activeGame === 'connect4' && (
            <ConnectFourGame key={`c4-${gameInstanceKey}`} isUr={isUr} onGameOutcome={handleRealGameOutcome} />
          )}
          {activeGame === 'reversi' && (
            <OthelloReversiGame key={`rev-${gameInstanceKey}`} isUr={isUr} onGameOutcome={handleRealGameOutcome} />
          )}
          {activeGame === 'wordguess' && (
            <HangmanWordGame key={`wg-${gameInstanceKey}`} isUr={isUr} onGameOutcome={handleRealGameOutcome} />
          )}
          {activeGame === 'match3' && (
            <GemMatch3Game key={`m3-${gameInstanceKey}`} isUr={isUr} onGameOutcome={handleRealGameOutcome} />
          )}
          {activeGame === 'simon' && (
            <SimonMemoryGame key={`sim-${gameInstanceKey}`} isUr={isUr} onGameOutcome={handleRealGameOutcome} />
          )}
          {activeGame === 'hassanking' && <HassanKingRunnerGame isUr={isUr} onEarnCoins={handleRunnerEarnCoins} />}
          {activeGame === 'subway' && <SubwayRunnerGame isUr={isUr} onEarnCoins={handleRunnerEarnCoins} />}
          {activeGame === 'carrace' && <HighwayCarRaceGame isUr={isUr} />}
          {activeGame === 'cricket' && <CricketPremierGame isUr={isUr} />}
          {activeGame === 'penalty' && <PenaltySoccerGame isUr={isUr} />}
          {activeGame === 'fruitslice' && <FruitSliceGame isUr={isUr} />}
          {activeGame === '788star' && (
            <Star788ArcadeGame
              isUr={isUr}
              coins={balanceDisplay}
              realBalanceMode={realBalanceMode}
              onDeltaCoins={handleDeltaCoins}
              onServerSpin788={handleServerSpin788}
            />
          )}
          {activeGame === 'rocket' && (
            <RocketTimingGame isUr={isUr} coins={balanceDisplay} onDeltaCoins={handleDeltaCoins} />
          )}
          {activeGame === 'wheel' && (
            <LuckyWheelGame
              isUr={isUr}
              coins={balanceDisplay}
              realBalanceMode={realBalanceMode}
              onDeltaCoins={handleDeltaCoins}
              onServerSpinWheel={handleServerSpinWheel}
            />
          )}
          {activeGame === 'mines' && (
            <MinesQuestGame isUr={isUr} coins={balanceDisplay} onDeltaCoins={handleDeltaCoins} />
          )}
          {activeGame === 'brick' && <BrickBreakerGame isUr={isUr} />}
          {activeGame === 'space' && <SpaceShooterGame isUr={isUr} />}
          {activeGame === 'mole' && <WhackAMoleGame isUr={isUr} />}
          {activeGame === 'color' && <ColorReflexGame isUr={isUr} />}
          {activeGame === 'snake' && <SnakeGame isUr={isUr} />}
          {activeGame === 'tictactoe' && <TicTacToeGame isUr={isUr} />}
          {activeGame === '2048' && <Game2048 isUr={isUr} />}
          {activeGame === 'memory' && <MemoryGame isUr={isUr} />}
          {activeGame === 'skybird' && <SkyHopperGame isUr={isUr} />}
        </div>
      ) : (
        <div className="bg-white dark:bg-[#0D132D] border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-6 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          {isUr
            ? 'کھیلنے کے لیے اوپر سے کسی بھی گیم پر کلک کریں۔ گیم کھلنے کے بعد اوپر والے کراس (×) بٹن سے بند کر سکتے ہیں۔'
            : 'Tap any game above to play. Use the Close (×) button or press Esc anytime to close the game.'}
        </div>
      )}
    </div>
  );
};
