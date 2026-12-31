import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import type { RealGameProps } from './RealBoardGames';

const DICE_FACES = ['🎲', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

/* =========================================================================
   1. SNAKES & LADDERS (سانپ سیڑھی — Classic 10×10 Board, Drawn Snakes & Ladders)
   ========================================================================= */
const LADDERS: Record<number, number> = {
  4: 25,
  13: 46,
  33: 49,
  42: 63,
  50: 69,
  62: 81,
  74: 92,
};
const SNAKES: Record<number, number> = {
  27: 5,
  40: 3,
  43: 18,
  54: 31,
  66: 45,
  76: 58,
  89: 53,
  99: 41,
};

function cellCenter(num: number): [number, number] {
  const zero = num - 1;
  const rowFromBottom = Math.floor(zero / 10);
  const colRaw = zero % 10;
  const col = rowFromBottom % 2 === 0 ? colRaw : 9 - colRaw;
  const rowFromTop = 9 - rowFromBottom;
  return [col * 10 + 5, rowFromTop * 10 + 5];
}

export const SnakesAndLaddersGame: React.FC<RealGameProps> = ({ isUr, onGameOutcome }) => {
  const [vsAi, setVsAi] = useState(true);
  const [pos, setPos] = useState<[number, number]>([1, 1]);
  const [turn, setTurn] = useState<0 | 1>(0);
  const [dice, setDice] = useState<number | null>(null);
  const [rolling, setRolling] = useState(false);
  const [winner, setWinner] = useState<0 | 1 | null>(null);
  const [msg, setMsg] = useState(isUr ? 'ڈائس پھینکیں — 100 پر پہنچنے والا جیتے گا!' : 'Roll the dice — first to 100 wins!');

  const reset = () => {
    setPos([1, 1]);
    setTurn(0);
    setDice(null);
    setRolling(false);
    setWinner(null);
    setMsg(isUr ? 'ڈائس پھینکیں!' : 'Roll the dice!');
  };

  const rollFor = useCallback(
    (p: 0 | 1) => {
      if (rolling || winner !== null) return;
      setRolling(true);
      window.setTimeout(() => {
        const d = Math.floor(Math.random() * 6) + 1;
        setDice(d);
        setRolling(false);
        setPos((prev) => {
          const next: [number, number] = [prev[0], prev[1]];
          let dest = prev[p] + d;
          let eventText = '';
          if (dest > 100) {
            dest = prev[p];
            eventText = isUr ? ' — 100 سے زیادہ نہیں!' : ' — exact roll needed!';
          } else if (LADDERS[dest]) {
            const top = LADDERS[dest];
            eventText = isUr ? ` — سیڑھی! ${dest}→${top}` : ` — Ladder! ${dest}→${top}`;
            dest = top;
          } else if (SNAKES[dest]) {
            const tail = SNAKES[dest];
            eventText = isUr ? ` — سانپ نے کاٹا! ${dest}→${tail}` : ` — Snake! ${dest}→${tail}`;
            dest = tail;
          }
          next[p] = dest;
          const pName = p === 0 ? (isUr ? 'آپ (سرخ)' : 'P1 (Red)') : vsAi ? 'AI' : isUr ? 'دوست (نیلا)' : 'P2 (Blue)';
          if (dest === 100) {
            setWinner(p);
            setMsg(isUr ? `${pName} جیت گئے!` : `${pName} wins!`);
            onGameOutcome?.(p === 0 ? 'win' : 'loss');
          } else {
            setMsg(`${DICE_FACES[d]} ${pName}: ${d}${eventText}`);
            if (d !== 6) setTurn(p === 0 ? 1 : 0);
          }
          return next;
        });
      }, 280);
    },
    [rolling, winner, isUr, vsAi, onGameOutcome]
  );

  useEffect(() => {
    if (vsAi && turn === 1 && winner === null && !rolling) {
      const t = window.setTimeout(() => rollFor(1), 650);
      return () => window.clearTimeout(t);
    }
  }, [vsAi, turn, winner, rolling, rollFor]);

  const cells: number[] = [];
  for (let r = 9; r >= 0; r--) {
    const row: number[] = [];
    for (let c = 0; c < 10; c++) row.push(r * 10 + c + 1);
    if (r % 2 === 1) row.reverse();
    cells.push(...row);
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
        <button
          type="button"
          onClick={() => {
            setVsAi(true);
            reset();
          }}
          className={`px-3 py-1 rounded-lg font-semibold border cursor-pointer ${
            vsAi ? 'bg-indigo-600 text-white border-indigo-500' : 'border-slate-300 dark:border-slate-700'
          }`}
        >
          {isUr ? 'AI کے خلاف' : 'vs AI'}
        </button>
        <button
          type="button"
          onClick={() => {
            setVsAi(false);
            reset();
          }}
          className={`px-3 py-1 rounded-lg font-semibold border cursor-pointer ${
            !vsAi ? 'bg-indigo-600 text-white border-indigo-500' : 'border-slate-300 dark:border-slate-700'
          }`}
        >
          {isUr ? '2 کھلاڑی' : '2 Players'}
        </button>
        <button
          type="button"
          disabled={(vsAi && turn === 1) || rolling || winner !== null}
          onClick={() => rollFor(turn)}
          className={`px-4 py-1.5 rounded-xl text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
            turn === 0 ? 'bg-rose-600' : 'bg-sky-600'
          }`}
        >
          <span className="text-lg leading-none">{rolling ? '🎲' : dice ? DICE_FACES[dice] : '🎲'}</span>
          <span>{isUr ? 'ڈائس' : 'Roll'}</span>
        </button>
        <button
          type="button"
          onClick={reset}
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="text-xs font-bold text-center min-h-[20px]">{msg}</div>

      <div dir="ltr" className="relative w-[310px] h-[310px] sm:w-[370px] sm:h-[370px] rounded-xl overflow-hidden border-4 border-amber-900 shadow-2xl select-none">
        <div className="grid grid-cols-10 w-full h-full">
          {cells.map((num, idx) => (
            <div
              key={num}
              className={`relative border-[0.5px] border-amber-900/20 flex items-start justify-start p-0.5 text-[8px] sm:text-[9px] font-mono font-bold ${
                num === 100
                  ? 'bg-amber-400 text-slate-950'
                  : idx % 2 === 0
                    ? 'bg-[#fef3c7] text-amber-900'
                    : 'bg-[#fde68a] text-amber-900'
              }`}
            >
              {num}
            </div>
          ))}
        </div>
        {/* Drawn Ladders & Snakes SVG Overlay */}
        <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full pointer-events-none">
          {Object.entries(LADDERS).map(([a, b]) => {
            const [x1, y1] = cellCenter(Number(a));
            const [x2, y2] = cellCenter(b);
            return (
              <g key={a} opacity="0.82">
                <line x1={x1 - 1.2} y1={y1} x2={x2 - 1.2} y2={y2} stroke="#059669" strokeWidth="1.1" />
                <line x1={x1 + 1.2} y1={y1} x2={x2 + 1.2} y2={y2} stroke="#059669" strokeWidth="1.1" />
              </g>
            );
          })}
          {Object.entries(SNAKES).map(([a, b]) => {
            const [x1, y1] = cellCenter(Number(a));
            const [x2, y2] = cellCenter(b);
            const mx = (x1 + x2) / 2 + (x1 > x2 ? 5 : -5);
            const my = (y1 + y2) / 2;
            return (
              <g key={a} opacity="0.82">
                <path
                  d={`M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`}
                  fill="none"
                  stroke="#dc2626"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                <circle cx={x1} cy={y1} r="1.9" fill="#991b1b" />
              </g>
            );
          })}
          {/* Player tokens */}
          {[0, 1].map((p) => {
            const [cx, cy] = cellCenter(pos[p]);
            return (
              <circle
                key={p}
                cx={cx + (p === 0 ? -1.8 : 1.8)}
                cy={cy}
                r="2.8"
                fill={p === 0 ? '#e11d48' : '#0284c7'}
                stroke="#ffffff"
                strokeWidth="0.9"
              />
            );
          })}
        </svg>
      </div>
      <div className="flex items-center gap-4 text-[11px] font-mono">
        <span className="text-rose-500 font-bold">● {isUr ? 'آپ' : 'P1'}: {pos[0]}</span>
        <span className="text-sky-500 font-bold">● {vsAi ? 'AI' : isUr ? 'دوست' : 'P2'}: {pos[1]}</span>
      </div>
    </div>
  );
};

/* =========================================================================
   2. CONNECT FOUR (کنیکٹ 4 — Real Gravity Drop, Win Highlight, AI & 2P)
   ========================================================================= */
const C4_ROWS = 6;
const C4_COLS = 7;

function findC4Winner(b: number[][]): { winner: number; cells: [number, number][] } | null {
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (let r = 0; r < C4_ROWS; r++) {
    for (let c = 0; c < C4_COLS; c++) {
      const p = b[r][c];
      if (!p) continue;
      for (const [dr, dc] of dirs) {
        const line: [number, number][] = [[r, c]];
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= C4_ROWS || nc < 0 || nc >= C4_COLS || b[nr][nc] !== p) break;
          line.push([nr, nc]);
        }
        if (line.length === 4) return { winner: p, cells: line };
      }
    }
  }
  return null;
}

export const ConnectFourGame: React.FC<RealGameProps> = ({ isUr, onGameOutcome }) => {
  const empty = () => Array.from({ length: C4_ROWS }, () => Array(C4_COLS).fill(0));
  const [board, setBoard] = useState<number[][]>(empty);
  const [turn, setTurn] = useState<1 | 2>(1);
  const [vsAi, setVsAi] = useState(true);
  const [result, setResult] = useState<{ winner: number; cells: [number, number][] } | null>(null);
  const [draw, setDraw] = useState(false);

  const reset = () => {
    setBoard(empty());
    setTurn(1);
    setResult(null);
    setDraw(false);
  };

  const dropCol = useCallback(
    (col: number, p: 1 | 2, cur: number[][]) => {
      let row = -1;
      for (let r = C4_ROWS - 1; r >= 0; r--) {
        if (cur[r][col] === 0) {
          row = r;
          break;
        }
      }
      if (row === -1) return false;
      const next = cur.map((arr) => [...arr]);
      next[row][col] = p;
      setBoard(next);
      const win = findC4Winner(next);
      if (win) {
        setResult(win);
        onGameOutcome?.(win.winner === 1 ? 'win' : 'loss');
      } else if (next.every((r) => r.every(Boolean))) {
        setDraw(true);
        onGameOutcome?.('draw');
      } else {
        setTurn(p === 1 ? 2 : 1);
      }
      return true;
    },
    [onGameOutcome]
  );

  useEffect(() => {
    if (!vsAi || turn !== 2 || result || draw) return;
    const t = window.setTimeout(() => {
      const valid: number[] = [];
      for (let c = 0; c < C4_COLS; c++) if (board[0][c] === 0) valid.push(c);
      if (valid.length === 0) return;
      // Check immediate win, then immediate block, else center-biased
      const pickBest = (): number => {
        for (const p of [2, 1]) {
          for (const c of valid) {
            const copy = board.map((arr) => [...arr]);
            for (let r = C4_ROWS - 1; r >= 0; r--) {
              if (copy[r][c] === 0) {
                copy[r][c] = p;
                break;
              }
            }
            if (findC4Winner(copy)) return c;
          }
        }
        return valid.sort((a, b) => Math.abs(a - 3) - Math.abs(b - 3) + (Math.random() - 0.5) * 2)[0];
      };
      dropCol(pickBest(), 2, board);
    }, 300);
    return () => window.clearTimeout(t);
  }, [vsAi, turn, result, draw, board, dropCol]);

  const winSet = useMemo(() => new Set((result?.cells || []).map(([r, c]) => `${r},${c}`)), [result]);

  return (
    <div className="flex flex-col items-center gap-3.5">
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
        <button
          type="button"
          onClick={() => { setVsAi(true); reset(); }}
          className={`px-3 py-1 rounded-lg font-semibold border cursor-pointer ${
            vsAi ? 'bg-indigo-600 text-white border-indigo-500' : 'border-slate-300 dark:border-slate-700'
          }`}
        >
          {isUr ? 'AI کے خلاف' : 'vs Smart AI'}
        </button>
        <button
          type="button"
          onClick={() => { setVsAi(false); reset(); }}
          className={`px-3 py-1 rounded-lg font-semibold border cursor-pointer ${
            !vsAi ? 'bg-indigo-600 text-white border-indigo-500' : 'border-slate-300 dark:border-slate-700'
          }`}
        >
          {isUr ? '2 کھلاڑی' : '2 Players'}
        </button>
        <button type="button" onClick={reset} className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer inline-flex items-center gap-1">
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{isUr ? 'نیا' : 'Reset'}</span>
        </button>
      </div>

      <div className="text-xs sm:text-sm font-bold">
        {result
          ? result.winner === 1
            ? isUr ? 'سرخ (آپ) جیت گئے!' : 'Red Wins!'
            : isUr ? 'پیلا (AI) جیت گیا!' : 'Yellow Wins!'
          : draw
            ? isUr ? 'میچ برابر!' : 'Draw!'
            : turn === 1
              ? isUr ? 'باری: سرخ (آپ)' : 'Turn: Red'
              : isUr ? 'باری: پیلا' : 'Turn: Yellow'}
      </div>

      <div dir="ltr" className="grid grid-cols-7 gap-1.5 p-2.5 rounded-2xl bg-blue-700 border-4 border-blue-900 shadow-2xl">
        {board.map((row, r) =>
          row.map((val, c) => (
            <button
              key={`${r}-${c}`}
              type="button"
              onClick={() => {
                if (result || draw || (vsAi && turn === 2)) return;
                dropCol(c, turn, board);
              }}
              className={`w-9 h-9 sm:w-11 sm:h-11 rounded-full transition-all cursor-pointer border-2 ${
                winSet.has(`${r},${c}`) ? 'ring-4 ring-white scale-105' : ''
              } ${
                val === 1
                  ? 'bg-rose-500 border-rose-200'
                  : val === 2
                    ? 'bg-amber-400 border-amber-100'
                    : 'bg-[#081024] border-blue-900 hover:bg-slate-800'
              }`}
            />
          ))
        )}
      </div>
    </div>
  );
};

/* =========================================================================
   3. OTHELLO / REVERSI (اوتھیلو — Real 8-Direction Disc Flipping vs AI)
   ========================================================================= */
const REV_DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

function initReversi(): number[][] {
  const b = Array.from({ length: 8 }, () => Array(8).fill(0));
  b[3][3] = 2; b[3][4] = 1;
  b[4][3] = 1; b[4][4] = 2;
  return b;
}

function getFlips(b: number[][], r: number, c: number, p: number): [number, number][] {
  if (b[r][c] !== 0) return [];
  const opp = p === 1 ? 2 : 1;
  const flips: [number, number][] = [];
  for (const [dr, dc] of REV_DIRS) {
    const temp: [number, number][] = [];
    let nr = r + dr; let nc = c + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && b[nr][nc] === opp) {
      temp.push([nr, nc]);
      nr += dr; nc += dc;
    }
    if (temp.length > 0 && nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && b[nr][nc] === p) {
      flips.push(...temp);
    }
  }
  return flips;
}

function validRevMoves(b: number[][], p: number): Array<{ r: number; c: number; flips: [number, number][] }> {
  const out: Array<{ r: number; c: number; flips: [number, number][] }> = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const f = getFlips(b, r, c, p);
      if (f.length > 0) out.push({ r, c, flips: f });
    }
  }
  return out;
}

export const OthelloReversiGame: React.FC<RealGameProps> = ({ isUr, onGameOutcome }) => {
  const [board, setBoard] = useState<number[][]>(initReversi);
  const [turn, setTurn] = useState<1 | 2>(1);
  const [gameOver, setGameOver] = useState(false);

  const moves = useMemo(() => validRevMoves(board, turn), [board, turn]);
  const counts = useMemo(() => {
    const flat = board.flat();
    return { b: flat.filter((x) => x === 1).length, w: flat.filter((x) => x === 2).length };
  }, [board]);

  const applyMove = useCallback(
    (cur: number[][], r: number, c: number, p: 1 | 2) => {
      const flips = getFlips(cur, r, c, p);
      if (flips.length === 0) return;
      const nb = cur.map((arr) => [...arr]);
      nb[r][c] = p;
      flips.forEach(([fr, fc]) => { nb[fr][fc] = p; });
      setBoard(nb);

      const opp: 1 | 2 = p === 1 ? 2 : 1;
      if (validRevMoves(nb, opp).length > 0) {
        setTurn(opp);
      } else if (validRevMoves(nb, p).length > 0) {
        setTurn(p);
      } else {
        setGameOver(true);
        const flat = nb.flat();
        const bCnt = flat.filter((x) => x === 1).length;
        const wCnt = flat.filter((x) => x === 2).length;
        onGameOutcome?.(bCnt > wCnt ? 'win' : bCnt < wCnt ? 'loss' : 'draw');
      }
    },
    [onGameOutcome]
  );

  useEffect(() => {
    if (turn !== 2 || gameOver) return;
    const t = window.setTimeout(() => {
      const ms = validRevMoves(board, 2);
      if (ms.length === 0) return;
      // AI strongly prefers corners, avoids edges near corners, maximizes flips
      const scored = ms.map((m) => {
        const corner = (m.r === 0 || m.r === 7) && (m.c === 0 || m.c === 7) ? 50 : 0;
        return { ...m, score: corner + m.flips.length * 2 + Math.random() };
      });
      scored.sort((a, b) => b.score - a.score);
      applyMove(board, scored[0].r, scored[0].c, 2);
    }, 340);
    return () => window.clearTimeout(t);
  }, [turn, gameOver, board, applyMove]);

  const reset = () => {
    setBoard(initReversi());
    setTurn(1);
    setGameOver(false);
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-4 text-xs font-mono font-bold">
        <span>⚫ {isUr ? 'آپ:' : 'You:'} {counts.b}</span>
        <span>⚪ AI: {counts.w}</span>
        <button type="button" onClick={reset} className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-sans cursor-pointer">
          {isUr ? 'نیا میچ' : 'New'}
        </button>
      </div>
      {gameOver && (
        <div className="text-sm font-bold text-emerald-500">
          {counts.b > counts.w
            ? isUr ? 'آپ جیت گئے!' : 'You Win!'
            : counts.b < counts.w
              ? isUr ? 'AI جیت گیا!' : 'AI Wins!'
              : isUr ? 'برابر!' : 'Draw!'}
        </div>
      )}
      <div dir="ltr" className="grid grid-cols-8 w-[312px] h-[312px] sm:w-[352px] sm:h-[352px] gap-0.5 p-1.5 rounded-xl bg-emerald-950 border-4 border-emerald-900 shadow-2xl">
        {board.map((row, r) =>
          row.map((val, c) => {
            const isValid = turn === 1 && moves.some((m) => m.r === r && m.c === c);
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                onClick={() => isValid && applyMove(board, r, c, 1)}
                className="bg-emerald-700 hover:bg-emerald-600 rounded-sm flex items-center justify-center relative cursor-pointer"
              >
                {val > 0 && (
                  <span
                    className={`w-[78%] h-[78%] rounded-full shadow-md ${
                      val === 1 ? 'bg-slate-950 border border-slate-600' : 'bg-white border border-slate-300'
                    }`}
                  />
                )}
                {isValid && <span className="w-2.5 h-2.5 rounded-full bg-amber-300/75" />}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

/* =========================================================================
   4. WORD GUESS / HANGMAN (ورڈ گیس — Real Category Words & Keyboard)
   ========================================================================= */
const WORD_LIST = [
  { word: 'PAKISTAN', hintEn: 'Our homeland', hintUr: 'ہمارا پیارا وطن' },
  { word: 'CRICKET', hintEn: 'Popular bat & ball sport', hintUr: 'بلا گیند کا مشہور کھیل' },
  { word: 'LAHORE', hintEn: 'City of gardens', hintUr: 'باغوں کا شہر' },
  { word: 'KARACHI', hintEn: 'City of lights', hintUr: 'روشنیوں کا شہر' },
  { word: 'ROCKET', hintEn: 'Flies to space', hintUr: 'خلا میں جانے والا' },
  { word: 'DIAMOND', hintEn: 'Precious shiny gem', hintUr: 'قیمتی ہیرا' },
  { word: 'SUBWAY', hintEn: 'Underground train', hintUr: 'زیر زمین ٹرین' },
  { word: 'PYTHON', hintEn: 'Coding language & snake', hintUr: 'پروگرامنگ زبان' },
  { word: 'MANGO', hintEn: 'King of fruits', hintUr: 'پھلوں کا بادشاہ' },
  { word: 'HASSAN', hintEn: 'Your AI platform name', hintUr: 'آپ کی ایپ کا نام' },
];
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export const HangmanWordGame: React.FC<RealGameProps> = ({ isUr, onGameOutcome }) => {
  const pickWord = () => WORD_LIST[Math.floor(Math.random() * WORD_LIST.length)];
  const [item, setItem] = useState(pickWord);
  const [guessed, setGuessed] = useState<Set<string>>(new Set());
  const [streak, setStreak] = useState(0);

  const wrongCount = [...guessed].filter((ch) => !item.word.includes(ch)).length;
  const maxWrong = 6;
  const won = item.word.split('').every((ch) => guessed.has(ch));
  const lost = wrongCount >= maxWrong;

  const guess = (ch: string) => {
    if (won || lost || guessed.has(ch)) return;
    const next = new Set(guessed);
    next.add(ch);
    setGuessed(next);
    const nowWon = item.word.split('').every((c) => next.has(c));
    const nowWrong = [...next].filter((c) => !item.word.includes(c)).length;
    if (nowWon) {
      setStreak((s) => s + 1);
      onGameOutcome?.('win');
    } else if (nowWrong >= maxWrong) {
      setStreak(0);
      onGameOutcome?.('loss');
    }
  };

  const reset = () => {
    setItem(pickWord());
    setGuessed(new Set());
  };

  return (
    <div className="flex flex-col items-center gap-4 max-w-md mx-auto">
      <div className="flex items-center gap-4 text-xs font-mono">
        <span>{isUr ? 'اسٹریک:' : 'Streak:'} <strong className="text-emerald-400">{streak}</strong></span>
        <span>{isUr ? 'غلط:' : 'Wrong:'} <strong className="text-rose-400">{wrongCount}/{maxWrong}</strong></span>
      </div>
      <div className="text-xs px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-500 font-semibold">
        {isUr ? `اشارہ: ${item.hintUr}` : `Hint: ${item.hintEn}`}
      </div>
      <div dir="ltr" className="flex flex-wrap justify-center gap-2">
        {item.word.split('').map((ch, idx) => (
          <span
            key={idx}
            className="w-8 h-10 sm:w-9 sm:h-11 rounded-lg border-b-4 border-indigo-500 bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-mono font-extrabold text-lg"
          >
            {guessed.has(ch) || lost ? ch : ''}
          </span>
        ))}
      </div>
      {(won || lost) && (
        <div className="flex items-center gap-3">
          <span className={`text-sm font-bold ${won ? 'text-emerald-500' : 'text-rose-500'}`}>
            {won ? (isUr ? 'شاباش! درست جواب!' : 'Awesome! You guessed it!') : isUr ? `ہار گئے: ${item.word}` : `Answer: ${item.word}`}
          </span>
          <button type="button" onClick={reset} className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer">
            {isUr ? 'اگلا لفظ' : 'Next'}
          </button>
        </div>
      )}
      <div dir="ltr" className="grid grid-cols-7 sm:grid-cols-9 gap-1.5 w-full">
        {ALPHA.map((ch) => {
          const used = guessed.has(ch);
          const ok = item.word.includes(ch);
          return (
            <button
              key={ch}
              type="button"
              disabled={used || won || lost}
              onClick={() => guess(ch)}
              className={`h-9 rounded-lg font-mono font-bold text-xs cursor-pointer transition-colors ${
                used
                  ? ok
                    ? 'bg-emerald-600 text-white'
                    : 'bg-rose-500/40 text-slate-400'
                  : 'bg-slate-200 dark:bg-slate-800 hover:bg-indigo-500 hover:text-white'
              }`}
            >
              {ch}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* =========================================================================
   5. GEM MATCH-3 PUZZLE (جیم میچ-3 — Swap, Cascade Clear & Target Score)
   ========================================================================= */
const M3_SIZE = 7;
const M3_GEMS = ['💎', '🔥', '⭐', '🍀', '🍇', '🧡'];

function makeM3Grid(): number[][] {
  return Array.from({ length: M3_SIZE }, () =>
    Array.from({ length: M3_SIZE }, () => Math.floor(Math.random() * M3_GEMS.length))
  );
}

function findMatches(g: number[][]): Set<string> {
  const hits = new Set<string>();
  for (let r = 0; r < M3_SIZE; r++) {
    for (let c = 0; c < M3_SIZE - 2; c++) {
      if (g[r][c] === g[r][c + 1] && g[r][c] === g[r][c + 2]) {
        hits.add(`${r},${c}`); hits.add(`${r},${c + 1}`); hits.add(`${r},${c + 2}`);
      }
    }
  }
  for (let c = 0; c < M3_SIZE; c++) {
    for (let r = 0; r < M3_SIZE - 2; r++) {
      if (g[r][c] === g[r + 1][c] && g[r][c] === g[r + 2][c]) {
        hits.add(`${r},${c}`); hits.add(`${r + 1},${c}`); hits.add(`${r + 2},${c}`);
      }
    }
  }
  return hits;
}

export const GemMatch3Game: React.FC<RealGameProps> = ({ isUr, onGameOutcome }) => {
  const [grid, setGrid] = useState<number[][]>(makeM3Grid);
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [score, setScore] = useState(0);
  const [movesLeft, setMovesLeft] = useState(20);
  const [done, setDone] = useState(false);
  const TARGET = 300;

  const clearAndRefill = (g: number[][]): { next: number[][]; cleared: number } => {
    const copy = g.map((row) => [...row]);
    let total = 0;
    for (let iter = 0; iter < 5; iter++) {
      const m = findMatches(copy);
      if (m.size === 0) break;
      total += m.size;
      m.forEach((k) => {
        const [r, c] = k.split(',').map(Number);
        copy[r][c] = -1;
      });
      for (let c = 0; c < M3_SIZE; c++) {
        const col = [];
        for (let r = M3_SIZE - 1; r >= 0; r--) if (copy[r][c] !== -1) col.push(copy[r][c]);
        while (col.length < M3_SIZE) col.push(Math.floor(Math.random() * M3_GEMS.length));
        for (let r = M3_SIZE - 1; r >= 0; r--) copy[r][c] = col[M3_SIZE - 1 - r];
      }
    }
    return { next: copy, cleared: total };
  };

  const handleTap = (r: number, c: number) => {
    if (done) return;
    if (!selected) { setSelected([r, c]); return; }
    const [sr, sc] = selected;
    if (sr === r && sc === c) { setSelected(null); return; }
    if (Math.abs(sr - r) + Math.abs(sc - c) !== 1) { setSelected([r, c]); return; }

    const swapped = grid.map((row) => [...row]);
    [swapped[sr][sc], swapped[r][c]] = [swapped[r][c], swapped[sr][sc]];
    const { next, cleared } = clearAndRefill(swapped);
    setSelected(null);
    if (cleared === 0) return;

    setGrid(next);
    const ns = score + cleared * 15;
    const nm = movesLeft - 1;
    setScore(ns);
    setMovesLeft(nm);
    if (ns >= TARGET) {
      setDone(true);
      onGameOutcome?.('win');
    } else if (nm <= 0) {
      setDone(true);
      onGameOutcome?.('loss');
    }
  };

  const reset = () => {
    setGrid(makeM3Grid());
    setSelected(null);
    setScore(0);
    setMovesLeft(20);
    setDone(false);
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-mono">
        <span>Score: <strong className="text-amber-400">{score}/{TARGET}</strong></span>
        <span>Moves: <strong className="text-sky-400">{movesLeft}</strong></span>
        <button type="button" onClick={reset} className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-sans cursor-pointer">
          {isUr ? 'نیا' : 'Reset'}
        </button>
      </div>
      {done && (
        <div className={`text-sm font-bold ${score >= TARGET ? 'text-emerald-500' : 'text-rose-500'} inline-flex items-center gap-1`}>
          <Trophy className="w-4 h-4" />
          <span>{score >= TARGET ? (isUr ? 'ٹارگٹ مکمل! جیت گئے!' : 'Target reached! You Win!') : isUr ? 'چالیں ختم!' : 'Out of moves!'}</span>
        </div>
      )}
      <div dir="ltr" className="grid grid-cols-7 gap-1 p-2 rounded-2xl bg-[#0b1224] border-2 border-indigo-500/40 shadow-2xl">
        {grid.map((row, r) =>
          row.map((val, c) => {
            const sel = selected?.[0] === r && selected?.[1] === c;
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                onClick={() => handleTap(r, c)}
                className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl text-xl flex items-center justify-center cursor-pointer transition-transform ${
                  sel ? 'bg-amber-400/40 scale-110 ring-2 ring-amber-300' : 'bg-slate-800/80 hover:bg-slate-700'
                }`}
              >
                {M3_GEMS[val] || '💎'}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

/* =========================================================================
   6. SIMON SAYS (سائمن میموری — Real Musical Tones & Sequence Challenge)
   ========================================================================= */
const SIMON_PADS = [
  { id: 0, off: 'bg-emerald-700', on: 'bg-emerald-300 shadow-[0_0_25px_#34d399]', freq: 329.63 },
  { id: 1, off: 'bg-rose-700', on: 'bg-rose-300 shadow-[0_0_25px_#fb7185]', freq: 261.63 },
  { id: 2, off: 'bg-amber-600', on: 'bg-amber-200 shadow-[0_0_25px_#fcd34d]', freq: 392.0 },
  { id: 3, off: 'bg-sky-700', on: 'bg-sky-300 shadow-[0_0_25px_#38bdf8]', freq: 440.0 },
];

export const SimonMemoryGame: React.FC<RealGameProps> = ({ isUr, onGameOutcome }) => {
  const [seq, setSeq] = useState<number[]>([]);
  const [inputIdx, setInputIdx] = useState(0);
  const [lit, setLit] = useState<number | null>(null);
  const [playingSeq, setPlayingSeq] = useState(false);
  const [status, setStatus] = useState<'ready' | 'playing' | 'over'>('ready');
  const audioRef = useRef<AudioContext | null>(null);

  const playTone = (freq: number) => {
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      if (!audioRef.current) audioRef.current = new AC();
      const ctx = audioRef.current;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.08, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.28);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 0.3);
    } catch {
      // ignore audio errors
    }
  };

  const flashSeq = (target: number[]) => {
    setPlayingSeq(true);
    target.forEach((pad, idx) => {
      window.setTimeout(() => {
        setLit(pad);
        playTone(SIMON_PADS[pad].freq);
        window.setTimeout(() => setLit(null), 320);
      }, idx * 540 + 300);
    });
    window.setTimeout(() => setPlayingSeq(false), target.length * 540 + 360);
  };

  const start = () => {
    const first = [Math.floor(Math.random() * 4)];
    setSeq(first);
    setInputIdx(0);
    setStatus('playing');
    flashSeq(first);
  };

  const tapPad = (pad: number) => {
    if (status !== 'playing' || playingSeq) return;
    setLit(pad);
    playTone(SIMON_PADS[pad].freq);
    window.setTimeout(() => setLit(null), 200);
    if (pad !== seq[inputIdx]) {
      setStatus('over');
      onGameOutcome?.(seq.length >= 6 ? 'win' : 'loss');
      return;
    }
    if (inputIdx + 1 === seq.length) {
      const next = [...seq, Math.floor(Math.random() * 4)];
      setSeq(next);
      setInputIdx(0);
      if (next.length === 8) onGameOutcome?.('win');
      flashSeq(next);
    } else {
      setInputIdx((i) => i + 1);
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex items-center gap-3 text-xs font-mono">
        <span>{isUr ? 'راؤنڈ:' : 'Round:'} <strong className="text-amber-400">{seq.length}</strong></span>
        <button type="button" onClick={start} className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-sans font-bold cursor-pointer">
          {status === 'playing' ? (isUr ? 'نیا' : 'Restart') : isUr ? 'شروع کریں' : 'Start'}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3 w-64 h-64 sm:w-72 sm:h-72 p-3 rounded-full bg-slate-900 border-4 border-slate-700 shadow-2xl">
        {SIMON_PADS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => tapPad(p.id)}
            className={`rounded-3xl transition-all cursor-pointer active:scale-95 ${lit === p.id ? p.on : p.off}`}
          />
        ))}
      </div>
      <p className="text-xs text-slate-500">
        {status === 'over'
          ? isUr ? `غلط بٹن! راؤنڈ ${seq.length} تک پہنچے۔` : `Wrong pad! Reached Round ${seq.length}.`
          : playingSeq
            ? isUr ? 'ترتیب دیکھیں...' : 'Watch the pattern...'
            : isUr ? 'اسی ترتیب سے بٹن دبائیں!' : 'Repeat the exact sequence!'}
      </p>
    </div>
  );
};
