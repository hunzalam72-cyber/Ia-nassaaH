import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Crown, Dices, Flag, RotateCcw, Trophy, Undo2 } from 'lucide-react';

export interface RealGameProps {
  isUr: boolean;
  onGameOutcome?: (outcome: 'win' | 'loss' | 'draw') => void;
}

/* =========================================================================
   1. REAL CHESS (Full Legal Moves, Check/Checkmate/Stalemate, Castling,
      En Passant, Promotion, Undo, Smart Minimax AI & 2-Player Mode)
   ========================================================================= */
type PieceColor = 'w' | 'b';
type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
interface ChessPiece {
  color: PieceColor;
  type: PieceType;
}
interface CastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}
interface ChessState {
  board: (ChessPiece | null)[][];
  turn: PieceColor;
  castling: CastlingRights;
  enPassant: [number, number] | null;
  capturedW: PieceType[];
  capturedB: PieceType[];
}
interface ChessMove {
  fr: number;
  fc: number;
  tr: number;
  tc: number;
  promo?: PieceType;
  castle?: 'K' | 'Q';
  ep?: boolean;
}

const PIECE_UNICODE: Record<PieceColor, Record<PieceType, string>> = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
};
const PIECE_VAL: Record<PieceType, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

function createInitialChess(): ChessState {
  const back: PieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  const board: (ChessPiece | null)[][] = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let c = 0; c < 8; c++) {
    board[0][c] = { color: 'b', type: back[c] };
    board[1][c] = { color: 'b', type: 'p' };
    board[6][c] = { color: 'w', type: 'p' };
    board[7][c] = { color: 'w', type: back[c] };
  }
  return {
    board,
    turn: 'w',
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    enPassant: null,
    capturedW: [],
    capturedB: [],
  };
}

function cloneBoard(b: (ChessPiece | null)[][]): (ChessPiece | null)[][] {
  return b.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

function isSquareAttacked(board: (ChessPiece | null)[][], tr: number, tc: number, by: PieceColor): boolean {
  const pawnDir = by === 'w' ? 1 : -1;
  const pr = tr + pawnDir;
  if (pr >= 0 && pr < 8) {
    for (const dc of [-1, 1]) {
      const pc = tc + dc;
      if (pc >= 0 && pc < 8) {
        const p = board[pr][pc];
        if (p && p.color === by && p.type === 'p') return true;
      }
    }
  }
  const knightD = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  for (const [dr, dc] of knightD) {
    const r = tr + dr;
    const c = tc + dc;
    if (r >= 0 && r < 8 && c >= 0 && c < 8) {
      const p = board[r][c];
      if (p && p.color === by && p.type === 'n') return true;
    }
  }
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = tr + dr;
      const c = tc + dc;
      if (r >= 0 && r < 8 && c >= 0 && c < 8) {
        const p = board[r][c];
        if (p && p.color === by && p.type === 'k') return true;
      }
    }
  }
  const ortho = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of ortho) {
    let r = tr + dr;
    let c = tc + dc;
    while (r >= 0 && r < 8 && c >= 0 && c < 8) {
      const p = board[r][c];
      if (p) {
        if (p.color === by && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }
  const diag = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  for (const [dr, dc] of diag) {
    let r = tr + dr;
    let c = tc + dc;
    while (r >= 0 && r < 8 && c >= 0 && c < 8) {
      const p = board[r][c];
      if (p) {
        if (p.color === by && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }
  return false;
}

function findKing(board: (ChessPiece | null)[][], color: PieceColor): [number, number] | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.type === 'k') return [r, c];
    }
  }
  return null;
}

function isInCheck(board: (ChessPiece | null)[][], color: PieceColor): boolean {
  const king = findKing(board, color);
  if (!king) return false;
  return isSquareAttacked(board, king[0], king[1], color === 'w' ? 'b' : 'w');
}

function applyChessMove(state: ChessState, mv: ChessMove): ChessState {
  const board = cloneBoard(state.board);
  const piece = board[mv.fr][mv.fc]!;
  const capturedW = [...state.capturedW];
  const capturedB = [...state.capturedB];
  const castling = { ...state.castling };
  let enPassant: [number, number] | null = null;

  const target = board[mv.tr][mv.tc];
  if (target) {
    if (target.color === 'w') capturedW.push(target.type);
    else capturedB.push(target.type);
  }
  if (mv.ep) {
    const capRow = mv.fr;
    const capP = board[capRow][mv.tc];
    if (capP) {
      if (capP.color === 'w') capturedW.push(capP.type);
      else capturedB.push(capP.type);
      board[capRow][mv.tc] = null;
    }
  }

  board[mv.tr][mv.tc] = mv.promo ? { color: piece.color, type: mv.promo } : piece;
  board[mv.fr][mv.fc] = null;

  if (mv.castle === 'K') {
    board[mv.tr][5] = board[mv.tr][7];
    board[mv.tr][7] = null;
  } else if (mv.castle === 'Q') {
    board[mv.tr][3] = board[mv.tr][0];
    board[mv.tr][0] = null;
  }

  if (piece.type === 'p' && Math.abs(mv.tr - mv.fr) === 2) {
    enPassant = [(mv.fr + mv.tr) / 2, mv.fc];
  }
  if (piece.type === 'k') {
    if (piece.color === 'w') {
      castling.wK = false;
      castling.wQ = false;
    } else {
      castling.bK = false;
      castling.bQ = false;
    }
  }
  if (mv.fr === 7 && mv.fc === 0) castling.wQ = false;
  if (mv.fr === 7 && mv.fc === 7) castling.wK = false;
  if (mv.fr === 0 && mv.fc === 0) castling.bQ = false;
  if (mv.fr === 0 && mv.fc === 7) castling.bK = false;
  if (mv.tr === 7 && mv.tc === 0) castling.wQ = false;
  if (mv.tr === 7 && mv.tc === 7) castling.wK = false;
  if (mv.tr === 0 && mv.tc === 0) castling.bQ = false;
  if (mv.tr === 0 && mv.tc === 7) castling.bK = false;

  return {
    board,
    turn: state.turn === 'w' ? 'b' : 'w',
    castling,
    enPassant,
    capturedW,
    capturedB,
  };
}

function getLegalMoves(state: ChessState, color: PieceColor): ChessMove[] {
  const pseudo: ChessMove[] = [];
  const enemy: PieceColor = color === 'w' ? 'b' : 'w';
  const b = state.board;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = b[r][c];
      if (!p || p.color !== color) continue;
      if (p.type === 'p') {
        const dir = color === 'w' ? -1 : 1;
        const startRow = color === 'w' ? 6 : 1;
        const promoRow = color === 'w' ? 0 : 7;
        const nr = r + dir;
        if (nr >= 0 && nr < 8 && !b[nr][c]) {
          pseudo.push({ fr: r, fc: c, tr: nr, tc: c, promo: nr === promoRow ? 'q' : undefined });
          if (r === startRow && !b[r + dir * 2][c]) {
            pseudo.push({ fr: r, fc: c, tr: r + dir * 2, tc: c });
          }
        }
        for (const dc of [-1, 1]) {
          const nc = c + dc;
          if (nc >= 0 && nc < 8 && nr >= 0 && nr < 8) {
            if (b[nr][nc] && b[nr][nc]!.color === enemy) {
              pseudo.push({ fr: r, fc: c, tr: nr, tc: nc, promo: nr === promoRow ? 'q' : undefined });
            } else if (state.enPassant && state.enPassant[0] === nr && state.enPassant[1] === nc) {
              pseudo.push({ fr: r, fc: c, tr: nr, tc: nc, ep: true });
            }
          }
        }
      } else if (p.type === 'n') {
        const ds = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
        for (const [dr, dc] of ds) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && b[nr][nc]?.color !== color) {
            pseudo.push({ fr: r, fc: c, tr: nr, tc: nc });
          }
        }
      } else if (p.type === 'k') {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && b[nr][nc]?.color !== color) {
              pseudo.push({ fr: r, fc: c, tr: nr, tc: nc });
            }
          }
        }
        const homeRow = color === 'w' ? 7 : 0;
        if (r === homeRow && c === 4 && !isInCheck(b, color)) {
          const canK = color === 'w' ? state.castling.wK : state.castling.bK;
          const canQ = color === 'w' ? state.castling.wQ : state.castling.bQ;
          if (
            canK &&
            !b[homeRow][5] &&
            !b[homeRow][6] &&
            !isSquareAttacked(b, homeRow, 5, enemy) &&
            !isSquareAttacked(b, homeRow, 6, enemy)
          ) {
            pseudo.push({ fr: r, fc: c, tr: homeRow, tc: 6, castle: 'K' });
          }
          if (
            canQ &&
            !b[homeRow][3] &&
            !b[homeRow][2] &&
            !b[homeRow][1] &&
            !isSquareAttacked(b, homeRow, 3, enemy) &&
            !isSquareAttacked(b, homeRow, 2, enemy)
          ) {
            pseudo.push({ fr: r, fc: c, tr: homeRow, tc: 2, castle: 'Q' });
          }
        }
      } else {
        const dirs: number[][] = [];
        if (p.type === 'b' || p.type === 'q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
        if (p.type === 'r' || p.type === 'q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
        for (const [dr, dc] of dirs) {
          let nr = r + dr;
          let nc = c + dc;
          while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
            const target = b[nr][nc];
            if (!target) {
              pseudo.push({ fr: r, fc: c, tr: nr, tc: nc });
            } else {
              if (target.color === enemy) pseudo.push({ fr: r, fc: c, tr: nr, tc: nc });
              break;
            }
            nr += dr;
            nc += dc;
          }
        }
      }
    }
  }

  return pseudo.filter((mv) => {
    const next = applyChessMove(state, mv);
    return !isInCheck(next.board, color);
  });
}

function evalChess(state: ChessState): number {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p) continue;
      const centerBonus = (3.5 - Math.abs(r - 3.5) + (3.5 - Math.abs(c - 3.5))) * 5;
      const v = PIECE_VAL[p.type] + (p.type === 'k' ? 0 : centerBonus);
      score += p.color === 'b' ? v : -v;
    }
  }
  return score;
}

function pickAiChessMove(state: ChessState): ChessMove | null {
  const moves = getLegalMoves(state, 'b');
  if (moves.length === 0) return null;
  let bestScore = -Infinity;
  let bestMoves: ChessMove[] = [];
  for (const mv of moves) {
    const afterB = applyChessMove(state, mv);
    const wMoves = getLegalMoves(afterB, 'w');
    let worst = Infinity;
    if (wMoves.length === 0) {
      worst = isInCheck(afterB.board, 'w') ? 100000 : 0;
    } else {
      // Sample top captures + normal replies for fast responsive AI
      for (const wm of wMoves) {
        const afterW = applyChessMove(afterB, wm);
        const s = evalChess(afterW);
        if (s < worst) worst = s;
      }
    }
    if (worst > bestScore) {
      bestScore = worst;
      bestMoves = [mv];
    } else if (worst === bestScore) {
      bestMoves.push(mv);
    }
  }
  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}

export const RealChessGame: React.FC<RealGameProps> = ({ isUr, onGameOutcome }) => {
  const [history, setHistory] = useState<ChessState[]>([createInitialChess()]);
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [lastMove, setLastMove] = useState<[number, number, number, number] | null>(null);
  const [vsAi, setVsAi] = useState(true);
  const [reported, setReported] = useState(false);

  const state = history[history.length - 1];
  const legalMoves = useMemo(() => getLegalMoves(state, state.turn), [state]);
  const inCheck = useMemo(() => isInCheck(state.board, state.turn), [state]);
  const status = useMemo<'playing' | 'checkmate' | 'stalemate'>(() => {
    if (legalMoves.length > 0) return 'playing';
    return inCheck ? 'checkmate' : 'stalemate';
  }, [legalMoves, inCheck]);

  useEffect(() => {
    if (status === 'playing' || reported) return;
    setReported(true);
    if (status === 'stalemate') onGameOutcome?.('draw');
    else onGameOutcome?.(state.turn === 'b' ? 'win' : 'loss');
  }, [status, state.turn, reported, onGameOutcome]);

  useEffect(() => {
    if (!vsAi || state.turn !== 'b' || status !== 'playing') return;
    const t = window.setTimeout(() => {
      const mv = pickAiChessMove(state);
      if (mv) {
        setHistory((h) => [...h, applyChessMove(state, mv)]);
        setLastMove([mv.fr, mv.fc, mv.tr, mv.tc]);
      }
    }, 280);
    return () => window.clearTimeout(t);
  }, [vsAi, state, status]);

  const selectedMoves = useMemo(() => {
    if (!selected) return [];
    return legalMoves.filter((m) => m.fr === selected[0] && m.fc === selected[1]);
  }, [selected, legalMoves]);

  const reset = () => {
    setHistory([createInitialChess()]);
    setSelected(null);
    setLastMove(null);
    setReported(false);
  };

  const handleSquare = (r: number, c: number) => {
    if (status !== 'playing') return;
    if (vsAi && state.turn === 'b') return;
    const move = selectedMoves.find((m) => m.tr === r && m.tc === c);
    if (move) {
      setHistory((h) => [...h, applyChessMove(state, move)]);
      setLastMove([move.fr, move.fc, move.tr, move.tc]);
      setSelected(null);
      return;
    }
    const piece = state.board[r][c];
    if (piece && piece.color === state.turn) {
      setSelected([r, c]);
    } else {
      setSelected(null);
    }
  };

  return (
    <div className="flex flex-col items-center gap-3.5">
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
        <button
          type="button"
          onClick={() => {
            setVsAi(true);
            reset();
          }}
          className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
            vsAi ? 'bg-indigo-600 text-white border-indigo-500' : 'border-slate-300 dark:border-slate-700'
          }`}
        >
          {isUr ? 'AI کے خلاف' : 'vs Smart AI'}
        </button>
        <button
          type="button"
          onClick={() => {
            setVsAi(false);
            reset();
          }}
          className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
            !vsAi ? 'bg-indigo-600 text-white border-indigo-500' : 'border-slate-300 dark:border-slate-700'
          }`}
        >
          {isUr ? '2 کھلاڑی' : '2 Players'}
        </button>
        <button
          type="button"
          disabled={history.length < 2}
          onClick={() => {
            const steps = vsAi && state.turn === 'w' && history.length > 2 ? 2 : 1;
            setHistory((h) => h.slice(0, -steps));
            setSelected(null);
          }}
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
        >
          <Undo2 className="w-3.5 h-3.5" />
          <span>{isUr ? 'واپس' : 'Undo'}</span>
        </button>
        <button
          type="button"
          onClick={reset}
          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{isUr ? 'نیا میچ' : 'New'}</span>
        </button>
      </div>

      <div className="text-xs sm:text-sm font-bold min-h-[22px] text-center">
        {status === 'checkmate' ? (
          <span className="text-emerald-500">
            {state.turn === 'b'
              ? isUr
                ? 'چیک میٹ! سفید (آپ) جیت گئے!'
                : 'Checkmate! White wins!'
              : isUr
                ? 'چیک میٹ! سیاہ (AI) جیت گیا!'
                : 'Checkmate! Black wins!'}
          </span>
        ) : status === 'stalemate' ? (
          <span className="text-amber-500">{isUr ? 'اسٹیل میٹ — میچ برابر!' : 'Stalemate — Draw!'}</span>
        ) : (
          <span className={inCheck ? 'text-rose-500' : 'text-slate-700 dark:text-slate-200'}>
            {state.turn === 'w'
              ? isUr
                ? 'باری: سفید (آپ)'
                : 'Turn: White'
              : isUr
                ? vsAi
                  ? 'AI سوچ رہا ہے...'
                  : 'باری: سیاہ'
                : vsAi
                  ? 'AI thinking...'
                  : 'Turn: Black'}
            {inCheck ? (isUr ? ' · چیک!' : ' · CHECK!') : ''}
          </span>
        )}
      </div>

      <div className="w-full max-w-[360px] text-xs min-h-[18px] flex justify-between px-1 text-slate-500">
        <span>{state.capturedW.map((p) => PIECE_UNICODE.w[p]).join(' ')}</span>
      </div>

      <div
        dir="ltr"
        className="grid grid-cols-8 w-[312px] h-[312px] sm:w-[368px] sm:h-[368px] rounded-xl overflow-hidden border-4 border-[#5a3b22] shadow-xl select-none"
      >
        {state.board.map((row, r) =>
          row.map((cell, c) => {
            const isLight = (r + c) % 2 === 0;
            const isSel = selected?.[0] === r && selected?.[1] === c;
            const isTarget = selectedMoves.some((m) => m.tr === r && m.tc === c);
            const isLast =
              lastMove && ((lastMove[0] === r && lastMove[1] === c) || (lastMove[2] === r && lastMove[3] === c));
            const isKingCheck = inCheck && cell?.type === 'k' && cell?.color === state.turn;
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                onClick={() => handleSquare(r, c)}
                className={`relative flex items-center justify-center text-2xl sm:text-3xl leading-none cursor-pointer transition-colors ${
                  isKingCheck
                    ? 'bg-rose-500/80'
                    : isSel
                      ? 'bg-amber-400/90'
                      : isLast
                        ? isLight
                          ? 'bg-lime-200'
                          : 'bg-lime-600/80'
                        : isLight
                          ? 'bg-[#f0d9b5]'
                          : 'bg-[#b58863]'
                }`}
              >
                {cell && (
                  <span
                    className={
                      cell.color === 'w'
                        ? 'text-white drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.95)]'
                        : 'text-[#111827] drop-shadow-[0_1px_0.5px_rgba(255,255,255,0.25)]'
                    }
                  >
                    {PIECE_UNICODE[cell.color][cell.type]}
                  </span>
                )}
                {isTarget && (
                  <span
                    className={`absolute rounded-full pointer-events-none ${
                      cell
                        ? 'inset-1 border-4 border-emerald-500/80'
                        : 'w-3 h-3 bg-slate-900/35'
                    }`}
                  />
                )}
              </button>
            );
          })
        )}
      </div>

      <div className="w-full max-w-[360px] text-xs min-h-[18px] flex justify-between px-1 text-slate-500">
        <span>{state.capturedB.map((p) => PIECE_UNICODE.b[p]).join(' ')}</span>
      </div>
    </div>
  );
};

/* =========================================================================
   2. REAL CHECKERS / DRAUGHTS (Mandatory Jump, Multi-Jump, Kings, AI/2P)
   ========================================================================= */
type ChkColor = 'r' | 'b';
interface ChkPiece {
  color: ChkColor;
  king: boolean;
}
interface ChkMove {
  fr: number;
  fc: number;
  tr: number;
  tc: number;
  capture?: [number, number];
}

function initCheckers(): (ChkPiece | null)[][] {
  const b: (ChkPiece | null)[][] = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 1) b[r][c] = { color: 'b', king: false };
    }
  }
  for (let r = 5; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 1) b[r][c] = { color: 'r', king: false };
    }
  }
  return b;
}

function getChkMovesFor(b: (ChkPiece | null)[][], r: number, c: number): { jumps: ChkMove[]; simple: ChkMove[] } {
  const p = b[r][c];
  if (!p) return { jumps: [], simple: [] };
  const dirs = p.king ? [-1, 1] : p.color === 'r' ? [-1] : [1];
  const jumps: ChkMove[] = [];
  const simple: ChkMove[] = [];
  for (const dr of dirs) {
    for (const dc of [-1, 1]) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) continue;
      if (!b[nr][nc]) {
        simple.push({ fr: r, fc: c, tr: nr, tc: nc });
      } else if (b[nr][nc]!.color !== p.color) {
        const jr = r + dr * 2;
        const jc = c + dc * 2;
        if (jr >= 0 && jr < 8 && jc >= 0 && jc < 8 && !b[jr][jc]) {
          jumps.push({ fr: r, fc: c, tr: jr, tc: jc, capture: [nr, nc] });
        }
      }
    }
  }
  return { jumps, simple };
}

function getAllChkMoves(b: (ChkPiece | null)[][], color: ChkColor, mustFrom: [number, number] | null): ChkMove[] {
  let jumps: ChkMove[] = [];
  let simple: ChkMove[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (mustFrom && (r !== mustFrom[0] || c !== mustFrom[1])) continue;
      if (b[r][c]?.color !== color) continue;
      const m = getChkMovesFor(b, r, c);
      jumps = jumps.concat(m.jumps);
      if (!mustFrom) simple = simple.concat(m.simple);
    }
  }
  return jumps.length > 0 ? jumps : simple;
}

export const RealCheckersGame: React.FC<RealGameProps> = ({ isUr, onGameOutcome }) => {
  const [board, setBoard] = useState<(ChkPiece | null)[][]>(initCheckers);
  const [turn, setTurn] = useState<ChkColor>('r');
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [mustFrom, setMustFrom] = useState<[number, number] | null>(null);
  const [vsAi, setVsAi] = useState(true);
  const [winner, setWinner] = useState<ChkColor | null>(null);

  const moves = useMemo(() => getAllChkMoves(board, turn, mustFrom), [board, turn, mustFrom]);

  const applyMove = useCallback(
    (b: (ChkPiece | null)[][], mv: ChkMove, activeColor: ChkColor) => {
      const nb = b.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
      const p = { ...nb[mv.fr][mv.fc]! };
      nb[mv.fr][mv.fc] = null;
      if (mv.capture) nb[mv.capture[0]][mv.capture[1]] = null;
      let promoted = false;
      if ((p.color === 'r' && mv.tr === 0) || (p.color === 'b' && mv.tr === 7)) {
        if (!p.king) {
          p.king = true;
          promoted = true;
        }
      }
      nb[mv.tr][mv.tc] = p;
      const nextJumps = mv.capture && !promoted ? getChkMovesFor(nb, mv.tr, mv.tc).jumps : [];
      setBoard(nb);

      if (nextJumps.length > 0) {
        setMustFrom([mv.tr, mv.tc]);
        setSelected([mv.tr, mv.tc]);
        return;
      }

      const nextTurn: ChkColor = activeColor === 'r' ? 'b' : 'r';
      setMustFrom(null);
      setSelected(null);
      const nextLegal = getAllChkMoves(nb, nextTurn, null);
      if (nextLegal.length === 0) {
        setWinner(activeColor);
        onGameOutcome?.(activeColor === 'r' ? 'win' : 'loss');
      } else {
        setTurn(nextTurn);
      }
    },
    [onGameOutcome]
  );

  useEffect(() => {
    if (!vsAi || turn !== 'b' || winner) return;
    const t = window.setTimeout(() => {
      const legal = getAllChkMoves(board, 'b', mustFrom);
      if (legal.length === 0) {
        setWinner('r');
        onGameOutcome?.('win');
        return;
      }
      // Prefer jumps & kings
      const scored = legal.map((mv) => ({
        mv,
        score: (mv.capture ? 50 : 0) + (mv.tr === 7 ? 20 : 0) + Math.random() * 6,
      }));
      scored.sort((a, b) => b.score - a.score);
      applyMove(board, scored[0].mv, 'b');
    }, 320);
    return () => window.clearTimeout(t);
  }, [vsAi, turn, winner, board, mustFrom, applyMove, onGameOutcome]);

  const reset = () => {
    setBoard(initCheckers());
    setTurn('r');
    setSelected(null);
    setMustFrom(null);
    setWinner(null);
  };

  const selMoves = selected ? moves.filter((m) => m.fr === selected[0] && m.fc === selected[1]) : [];

  return (
    <div className="flex flex-col items-center gap-3.5">
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
        <button
          type="button"
          onClick={() => {
            setVsAi(true);
            reset();
          }}
          className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
            vsAi ? 'bg-indigo-600 text-white border-indigo-500' : 'border-slate-300 dark:border-slate-700'
          }`}
        >
          {isUr ? 'AI کے خلاف' : 'vs Smart AI'}
        </button>
        <button
          type="button"
          onClick={() => {
            setVsAi(false);
            reset();
          }}
          className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
            !vsAi ? 'bg-indigo-600 text-white border-indigo-500' : 'border-slate-300 dark:border-slate-700'
          }`}
        >
          {isUr ? '2 کھلاڑی' : '2 Players'}
        </button>
        <button
          type="button"
          onClick={reset}
          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{isUr ? 'نیا میچ' : 'New'}</span>
        </button>
      </div>

      <div className="text-xs sm:text-sm font-bold">
        {winner
          ? winner === 'r'
            ? isUr
              ? 'سرخ (آپ) جیت گئے!'
              : 'Red Wins!'
            : isUr
              ? 'سیاہ (AI) جیت گیا!'
              : 'Black Wins!'
          : turn === 'r'
            ? isUr
              ? 'باری: سرخ (آپ)'
              : 'Turn: Red (You)'
            : isUr
              ? 'باری: سیاہ'
              : 'Turn: Black'}
        {!winner && moves.some((m) => m.capture) && (
          <span className="ml-2 text-amber-500 text-xs">{isUr ? '(جمپ لازمی)' : '(Jump required)'}</span>
        )}
      </div>

      <div
        dir="ltr"
        className="grid grid-cols-8 w-[312px] h-[312px] sm:w-[368px] sm:h-[368px] rounded-xl overflow-hidden border-4 border-[#4d331d] shadow-xl select-none"
      >
        {board.map((row, r) =>
          row.map((cell, c) => {
            const dark = (r + c) % 2 === 1;
            const isSel = selected?.[0] === r && selected?.[1] === c;
            const isTarget = selMoves.some((m) => m.tr === r && m.tc === c);
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                onClick={() => {
                  if (winner || (vsAi && turn === 'b')) return;
                  const mv = selMoves.find((m) => m.tr === r && m.tc === c);
                  if (mv) {
                    applyMove(board, mv, turn);
                    return;
                  }
                  if (cell && cell.color === turn && moves.some((m) => m.fr === r && m.fc === c)) {
                    setSelected([r, c]);
                  }
                }}
                className={`relative flex items-center justify-center cursor-pointer ${
                  isSel ? 'bg-amber-500/80' : dark ? 'bg-[#3b4b3e]' : 'bg-[#e8dcc8]'
                }`}
              >
                {cell && (
                  <div
                    className={`w-[74%] h-[74%] rounded-full border-2 shadow-md flex items-center justify-center ${
                      cell.color === 'r'
                        ? 'bg-gradient-to-br from-rose-400 to-rose-700 border-rose-200'
                        : 'bg-gradient-to-br from-slate-600 to-slate-950 border-slate-400'
                    }`}
                  >
                    {cell.king && <Crown className="w-4 h-4 text-amber-300" />}
                  </div>
                )}
                {isTarget && <span className="absolute w-3.5 h-3.5 rounded-full bg-amber-300/90 ring-2 ring-white" />}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

/* =========================================================================
   3. REAL LUDO CLASSIC (Authentic 15×15 Cross Track, Safe Stars, Dice 1-6,
      Captures, Extra Turn on 6/Capture, You vs 3 AI Players)
   ========================================================================= */
const LUDO_PATH: [number, number][] = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7],
  [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14],
  [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7],
  [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0], [6, 0],
];
const LUDO_SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
const LUDO_START = [0, 13, 26, 39];
const LUDO_HOMES: [number, number][][] = [
  [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]], // Red (You)
  [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]], // Green
  [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]], // Yellow
  [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]], // Blue
];
const LUDO_YARDS: [number, number][][] = [
  [[2, 2], [2, 3], [3, 2], [3, 3]],
  [[2, 11], [2, 12], [3, 11], [3, 12]],
  [[11, 11], [11, 12], [12, 11], [12, 12]],
  [[11, 2], [11, 3], [12, 2], [12, 3]],
];
const LUDO_COLORS = ['#ef4444', '#10b981', '#eab308', '#3b82f6'];
const LUDO_NAMES_EN = ['Red (You)', 'Green AI', 'Yellow AI', 'Blue AI'];
const LUDO_NAMES_UR = ['سرخ (آپ)', 'سبز AI', 'پیلا AI', 'نیلا AI'];

// Token step: -1 = yard, 0..50 = main track relative, 51..55 = home stretch, 56 = FINISHED
function tokenCoord(player: number, step: number, tidx: number): [number, number] {
  if (step === -1) return LUDO_YARDS[player][tidx];
  if (step >= 56) return [7, 7];
  if (step >= 51) return LUDO_HOMES[player][step - 51];
  return LUDO_PATH[(LUDO_START[player] + step) % 52];
}

const DICE_FACES = ['🎲', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

export const RealLudoGame: React.FC<RealGameProps> = ({ isUr, onGameOutcome }) => {
  const [mode, setMode] = useState<'ai4' | 'p2' | 'p4'>('ai4');
  const [tokens, setTokens] = useState<number[][]>([
    [-1, -1, -1, -1],
    [-1, -1, -1, -1],
    [-1, -1, -1, -1],
    [-1, -1, -1, -1],
  ]);
  const [turn, setTurn] = useState(0);
  const [dice, setDice] = useState<number | null>(null);
  const [rolling, setRolling] = useState(false);
  const [winner, setWinner] = useState<number | null>(null);
  const [note, setNote] = useState(isUr ? 'ڈائس پھینکیں!' : 'Roll the dice!');

  const activePlayers = mode === 'p2' ? [0, 2] : [0, 1, 2, 3];
  const isHumanTurn = (p: number) => (mode === 'ai4' ? p === 0 : true);
  const nextActivePlayer = useCallback(
    (cur: number) => {
      const idx = activePlayers.indexOf(cur);
      return activePlayers[(idx + 1) % activePlayers.length];
    },
    [mode]
  );

  const playerLabel = useCallback(
    (p: number) => {
      if (mode === 'ai4') return isUr ? LUDO_NAMES_UR[p] : LUDO_NAMES_EN[p];
      const ur = ['سرخ (P1)', 'سبز (P2)', 'پیلا (P3)', 'نیلا (P4)'];
      const en = ['Red (P1)', 'Green (P2)', 'Yellow (P3)', 'Blue (P4)'];
      if (mode === 'p2' && p === 2) return isUr ? 'پیلا (P2)' : 'Yellow (P2)';
      return isUr ? ur[p] : en[p];
    },
    [mode, isUr]
  );

  const canMoveToken = (step: number, d: number) => {
    if (step === 56) return false;
    if (step === -1) return d === 6;
    return step + d <= 56;
  };

  const reset = (nextMode: 'ai4' | 'p2' | 'p4' = mode) => {
    setMode(nextMode);
    setTokens([
      [-1, -1, -1, -1],
      [-1, -1, -1, -1],
      [-1, -1, -1, -1],
      [-1, -1, -1, -1],
    ]);
    setTurn(0);
    setDice(null);
    setRolling(false);
    setWinner(null);
    setNote(isUr ? 'ڈائس پھینکیں!' : 'Roll the dice!');
  };

  const executeMove = useCallback(
    (p: number, tidx: number, d: number, curTokens: number[][]) => {
      const next = curTokens.map((arr) => [...arr]);
      const oldStep = next[p][tidx];
      const newStep = oldStep === -1 ? 0 : oldStep + d;
      next[p][tidx] = newStep;

      let captured = false;
      if (newStep >= 0 && newStep <= 50) {
        const absIdx = (LUDO_START[p] + newStep) % 52;
        if (!LUDO_SAFE.has(absIdx)) {
          for (const op of activePlayers) {
            if (op === p) continue;
            for (let oi = 0; oi < 4; oi++) {
              const os = next[op][oi];
              if (os >= 0 && os <= 50 && (LUDO_START[op] + os) % 52 === absIdx) {
                next[op][oi] = -1;
                captured = true;
              }
            }
          }
        }
      }

      setTokens(next);
      setDice(null);

      if (next[p].every((s) => s === 56)) {
        setWinner(p);
        if (mode === 'ai4') onGameOutcome?.(p === 0 ? 'win' : 'loss');
        else onGameOutcome?.('win');
        setNote(isUr ? `${playerLabel(p)} جیت گئے!` : `${playerLabel(p)} won the match!`);
        return;
      }

      if (d === 6 || captured || newStep === 56) {
        setNote(
          captured
            ? isUr
              ? 'گوٹی مار دی! دوبارہ باری!'
              : 'Capture! Bonus turn!'
            : isUr
              ? '6 آیا — دوبارہ باری!'
              : 'Bonus turn!'
        );
      } else {
        const nt = nextActivePlayer(p);
        setTurn(nt);
        setNote(isUr ? `باری: ${playerLabel(nt)}` : `Turn: ${playerLabel(nt)}`);
      }
    },
    [isUr, onGameOutcome, mode, activePlayers, nextActivePlayer, playerLabel]
  );

  const rollDice = useCallback(
    (player: number) => {
      if (rolling || dice !== null || winner !== null) return;
      setRolling(true);
      window.setTimeout(() => {
        const val = Math.floor(Math.random() * 6) + 1;
        setRolling(false);
        const movable = tokens[player].map((s, i) => (canMoveToken(s, val) ? i : -1)).filter((i) => i >= 0);
        if (movable.length === 0) {
          setDice(null);
          const nt = nextActivePlayer(player);
          setTurn(nt);
          setNote(
            isUr
              ? `${val} آیا — کوئی چال نہیں، اگلی باری: ${playerLabel(nt)}`
              : `Rolled ${val} — no valid move`
          );
          return;
        }
        setDice(val);
        if (!isHumanTurn(player)) {
          window.setTimeout(() => {
            let bestIdx = movable[0];
            let bestScore = -1;
            for (const i of movable) {
              const s = tokens[player][i];
              const sc = s === -1 ? 80 : s + val === 56 ? 120 : s + val;
              if (sc > bestScore) {
                bestScore = sc;
                bestIdx = i;
              }
            }
            executeMove(player, bestIdx, val, tokens);
          }, 360);
        } else {
          setNote(
            isUr
              ? `${DICE_FACES[val]} ${val} آیا — چمکنے والی گوٹی دبائیں!`
              : `${DICE_FACES[val]} Rolled ${val} — tap highlighted token!`
          );
        }
      }, 260);
    },
    [rolling, dice, winner, tokens, executeMove, isUr, nextActivePlayer, playerLabel, mode]
  );

  useEffect(() => {
    if (!isHumanTurn(turn) && winner === null && dice === null && !rolling) {
      const t = window.setTimeout(() => rollDice(turn), 460);
      return () => window.clearTimeout(t);
    }
  }, [turn, winner, dice, rolling, rollDice, mode]);

  const tokenBuckets = useMemo(() => {
    const map = new Map<string, Array<{ p: number; i: number }>>();
    for (const p of activePlayers) {
      for (let i = 0; i < 4; i++) {
        const [r, c] = tokenCoord(p, tokens[p][i], i);
        const key = `${r},${c}`;
        const list = map.get(key) || [];
        list.push({ p, i });
        map.set(key, list);
      }
    }
    return map;
  }, [tokens, mode]);

  const cellBg = (r: number, c: number) => {
    if (r < 6 && c < 6) return 'bg-rose-500/80';
    if (r < 6 && c > 8) return 'bg-emerald-500/80';
    if (r > 8 && c > 8) return 'bg-amber-400/90';
    if (r > 8 && c < 6) return 'bg-sky-500/80';
    if (r === 7 && c >= 1 && c <= 5) return 'bg-rose-500/85';
    if (c === 7 && r >= 1 && r <= 5) return 'bg-emerald-500/85';
    if (r === 7 && c >= 9 && c <= 13) return 'bg-amber-400/90';
    if (c === 7 && r >= 9 && r <= 13) return 'bg-sky-500/85';
    if (r === 6 && c === 1) return 'bg-rose-500';
    if (r === 1 && c === 8) return 'bg-emerald-500';
    if (r === 8 && c === 13) return 'bg-amber-400';
    if (r === 13 && c === 6) return 'bg-sky-500';
    if (r >= 6 && r <= 8 && c >= 6 && c <= 8) return 'bg-gradient-to-br from-rose-500 via-amber-400 to-sky-500';
    return 'bg-white';
  };

  const safeCoords = useMemo(() => {
    const s = new Set<string>();
    LUDO_SAFE.forEach((idx) => {
      const [r, c] = LUDO_PATH[idx];
      s.add(`${r},${c}`);
    });
    return s;
  }, []);

  return (
    <div className="flex flex-col items-center gap-3.5">
      {/* Mode Switcher: AI vs Friends Pass & Play */}
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
        <button
          type="button"
          onClick={() => reset('ai4')}
          className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
            mode === 'ai4' ? 'bg-indigo-600 text-white border-indigo-500' : 'border-slate-300 dark:border-slate-700'
          }`}
        >
          {isUr ? 'AI کے خلاف (4)' : 'vs 3 AI'}
        </button>
        <button
          type="button"
          onClick={() => reset('p2')}
          className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
            mode === 'p2' ? 'bg-indigo-600 text-white border-indigo-500' : 'border-slate-300 dark:border-slate-700'
          }`}
        >
          {isUr ? '2 دوست' : '2 Players'}
        </button>
        <button
          type="button"
          onClick={() => reset('p4')}
          className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
            mode === 'p4' ? 'bg-indigo-600 text-white border-indigo-500' : 'border-slate-300 dark:border-slate-700'
          }`}
        >
          {isUr ? '4 دوست' : '4 Players'}
        </button>
        <button
          type="button"
          onClick={() => reset(mode)}
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer inline-flex items-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{isUr ? 'نیا' : 'New'}</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 text-xs">
        <span className="font-bold px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800">{note}</span>
        <button
          type="button"
          disabled={!isHumanTurn(turn) || dice !== null || rolling || winner !== null}
          onClick={() => rollDice(turn)}
          style={{ backgroundColor: LUDO_COLORS[turn] }}
          className="px-4 py-2 rounded-xl disabled:opacity-50 text-white font-bold inline-flex items-center gap-2 cursor-pointer shadow-lg text-sm active:scale-95 transition-transform"
        >
          <span className="text-xl leading-none">{rolling ? '🎲' : dice ? DICE_FACES[dice] : '🎲'}</span>
          <span>
            {rolling
              ? '...'
              : dice
                ? `${dice}`
                : isUr
                  ? `${playerLabel(turn)} ڈائس`
                  : `Roll (${playerLabel(turn)})`}
          </span>
        </button>
      </div>

      <div
        dir="ltr"
        className="grid grid-cols-15 w-[315px] h-[315px] sm:w-[390px] sm:h-[390px] rounded-xl overflow-hidden border-4 border-slate-800 shadow-xl select-none"
      >
        {Array.from({ length: 15 }).map((_, r) =>
          Array.from({ length: 15 }).map((__, c) => {
            const key = `${r},${c}`;
            const list = tokenBuckets.get(key) || [];
            const isStar = safeCoords.has(key);
            return (
              <div
                key={key}
                className={`relative border-[0.5px] border-slate-300/60 flex items-center justify-center ${cellBg(r, c)}`}
              >
                {isStar && list.length === 0 && (
                  <span className="text-[9px] sm:text-[11px] text-slate-700/70">★</span>
                )}
                {list.map(({ p, i }, idx) => {
                  const movable =
                    isHumanTurn(turn) && p === turn && dice !== null && canMoveToken(tokens[turn][i], dice);
                  return (
                    <button
                      key={`${p}-${i}`}
                      type="button"
                      disabled={!movable}
                      onClick={() => movable && dice !== null && executeMove(turn, i, dice, tokens)}
                      className={`absolute w-[78%] h-[78%] rounded-full border-2 border-white shadow-md transition-transform ${
                        movable ? 'animate-bounce ring-2 ring-amber-300 cursor-pointer z-20 scale-110' : 'z-10'
                      }`}
                      style={{
                        backgroundColor: LUDO_COLORS[p],
                        transform: idx > 0 ? `translate(${idx * 2}px, -${idx * 2}px)` : undefined,
                      }}
                    />
                  );
                })}
              </div>
            );
          })
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 text-[11px]">
        {activePlayers.map((p) => (
          <span
            key={p}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${
              turn === p ? 'border-amber-400 font-bold bg-amber-500/10' : 'border-slate-200 dark:border-slate-800 opacity-75'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: LUDO_COLORS[p] }} />
            <span>
              {playerLabel(p)} ({tokens[p].filter((s) => s === 56).length}/4)
            </span>
          </span>
        ))}
      </div>
    </div>
  );
};

/* =========================================================================
   4. REAL MINESWEEPER (Safe First Click, Flood-Fill, Flag Toggle, Timer)
   ========================================================================= */
interface MineCell {
  mine: boolean;
  revealed: boolean;
  flagged: boolean;
  adj: number;
}
const NUM_COLORS = ['', 'text-blue-600', 'text-emerald-600', 'text-rose-600', 'text-indigo-700', 'text-amber-700', 'text-cyan-600', 'text-slate-900', 'text-slate-500'];

export const RealMinesweeperGame: React.FC<RealGameProps> = ({ isUr, onGameOutcome }) => {
  const [preset, setPreset] = useState<'easy' | 'med' | 'hard'>('easy');
  const size = preset === 'easy' ? 9 : preset === 'med' ? 10 : 12;
  const mineTotal = preset === 'easy' ? 10 : preset === 'med' ? 18 : 28;

  const makeEmpty = (n: number): MineCell[][] =>
    Array.from({ length: n }, () =>
      Array.from({ length: n }, () => ({ mine: false, revealed: false, flagged: false, adj: 0 }))
    );

  const [grid, setGrid] = useState<MineCell[][]>(() => makeEmpty(9));
  const [started, setStarted] = useState(false);
  const [state, setState] = useState<'ready' | 'playing' | 'won' | 'lost'>('ready');
  const [flagMode, setFlagMode] = useState(false);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (state !== 'playing') return;
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [state]);

  const reset = (p: 'easy' | 'med' | 'hard' = preset) => {
    setPreset(p);
    const n = p === 'easy' ? 9 : p === 'med' ? 10 : 12;
    setGrid(makeEmpty(n));
    setStarted(false);
    setState('ready');
    setSeconds(0);
  };

  const populateMines = (n: number, mines: number, safeR: number, safeC: number): MineCell[][] => {
    const g = makeEmpty(n);
    let placed = 0;
    while (placed < mines) {
      const r = Math.floor(Math.random() * n);
      const c = Math.floor(Math.random() * n);
      if (g[r][c].mine || (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1)) continue;
      g[r][c].mine = true;
      placed++;
    }
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (g[r][c].mine) continue;
        let cnt = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < n && nc >= 0 && nc < n && g[nr][nc].mine) cnt++;
          }
        }
        g[r][c].adj = cnt;
      }
    }
    return g;
  };

  const floodReveal = (g: MineCell[][], r: number, c: number) => {
    const n = g.length;
    const stack: [number, number][] = [[r, c]];
    while (stack.length) {
      const [cr, cc] = stack.pop()!;
      const cell = g[cr][cc];
      if (cell.revealed || cell.flagged) continue;
      cell.revealed = true;
      if (cell.adj === 0 && !cell.mine) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = cr + dr;
            const nc = cc + dc;
            if (nr >= 0 && nr < n && nc >= 0 && nc < n && !g[nr][nc].revealed) stack.push([nr, nc]);
          }
        }
      }
    }
  };

  const handleCellClick = (r: number, c: number, forceFlag = false) => {
    if (state === 'won' || state === 'lost') return;
    if (flagMode || forceFlag) {
      const next = grid.map((row) => row.map((cell) => ({ ...cell })));
      if (!next[r][c].revealed) next[r][c].flagged = !next[r][c].flagged;
      setGrid(next);
      return;
    }
    let cur = started
      ? grid.map((row) => row.map((cell) => ({ ...cell })))
      : populateMines(size, mineTotal, r, c);
    if (!started) {
      setStarted(true);
      setState('playing');
    }
    if (cur[r][c].flagged || cur[r][c].revealed) return;
    if (cur[r][c].mine) {
      cur.forEach((row) => row.forEach((cell) => { if (cell.mine) cell.revealed = true; }));
      setGrid(cur);
      setState('lost');
      onGameOutcome?.('loss');
      return;
    }
    floodReveal(cur, r, c);
    const unrevealedSafe = cur.flat().filter((cell) => !cell.mine && !cell.revealed).length;
    setGrid(cur);
    if (unrevealedSafe === 0) {
      setState('won');
      onGameOutcome?.('win');
    }
  };

  const flagsCount = grid.flat().filter((c) => c.flagged).length;

  return (
    <div className="flex flex-col items-center gap-3.5">
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
        {(['easy', 'med', 'hard'] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => reset(p)}
            className={`px-2.5 py-1 rounded-lg font-semibold border cursor-pointer ${
              preset === p ? 'bg-indigo-600 text-white border-indigo-500' : 'border-slate-300 dark:border-slate-700'
            }`}
          >
            {p === 'easy' ? '9×9' : p === 'med' ? '10×10' : '12×12'}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setFlagMode((v) => !v)}
          className={`px-2.5 py-1 rounded-lg font-semibold border inline-flex items-center gap-1 cursor-pointer ${
            flagMode ? 'bg-rose-600 text-white border-rose-500' : 'border-slate-300 dark:border-slate-700'
          }`}
        >
          <Flag className="w-3.5 h-3.5" />
          <span>{isUr ? (flagMode ? 'جھنڈا آن' : 'جھنڈا') : flagMode ? 'Flag ON' : 'Flag'}</span>
        </button>
        <span className="font-mono px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          💣 {Math.max(0, mineTotal - flagsCount)} · ⏱ {seconds}s
        </span>
        <button
          type="button"
          onClick={() => reset(preset)}
          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {state === 'won' && (
        <div className="text-sm font-bold text-emerald-500 inline-flex items-center gap-1.5">
          <Trophy className="w-4 h-4" />
          <span>{isUr ? `جیت گئے! ${seconds} سیکنڈ میں!` : `Victory! Cleared in ${seconds}s!`}</span>
        </div>
      )}
      {state === 'lost' && (
        <div className="text-sm font-bold text-rose-500">
          {isUr ? 'بم پھٹ گیا! دوبارہ کھیلیں۔' : 'Boom! You hit a mine.'}
        </div>
      )}

      <div
        dir="ltr"
        className="inline-grid gap-0.5 p-2 rounded-xl bg-slate-400 dark:bg-slate-700 shadow-xl select-none"
        style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
      >
        {grid.map((row, r) =>
          row.map((cell, c) => (
            <button
              key={`${r}-${c}`}
              type="button"
              onClick={() => handleCellClick(r, c)}
              onContextMenu={(e) => {
                e.preventDefault();
                handleCellClick(r, c, true);
              }}
              className={`w-7 h-7 sm:w-8 sm:h-8 rounded-sm font-extrabold font-mono text-xs sm:text-sm flex items-center justify-center cursor-pointer transition-colors ${
                cell.revealed
                  ? cell.mine
                    ? 'bg-rose-500 text-white'
                    : 'bg-slate-200 dark:bg-slate-900'
                  : 'bg-slate-100 hover:bg-white dark:bg-slate-600 dark:hover:bg-slate-500 shadow-inner border border-slate-300 dark:border-slate-500'
              }`}
            >
              {cell.revealed ? (
                cell.mine ? (
                  '💣'
                ) : cell.adj > 0 ? (
                  <span className={NUM_COLORS[cell.adj]}>{cell.adj}</span>
                ) : (
                  ''
                )
              ) : cell.flagged ? (
                '🚩'
              ) : (
                ''
              )}
            </button>
          ))
        )}
      </div>
    </div>
  );
};
