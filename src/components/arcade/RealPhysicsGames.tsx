import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  RotateCcw,
  RotateCw,
  Trophy,
} from 'lucide-react';
import type { RealGameProps } from './RealBoardGames';

/* =========================================================================
   5. REAL 8-BALL POOL (2D Elastic Collisions, Friction, Cue Aim & Power)
   ========================================================================= */
interface PoolBall {
  id: number; // 0 = cue, 1..7 solid, 8 = eight, 9..15 stripe
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  stripe: boolean;
  pocketed: boolean;
}

const POOL_W = 540;
const POOL_H = 290;
const RAIL = 22;
const BR = 9.5;
const POCKETS: [number, number][] = [
  [RAIL, RAIL],
  [POOL_W / 2, RAIL - 2],
  [POOL_W - RAIL, RAIL],
  [RAIL, POOL_H - RAIL],
  [POOL_W / 2, POOL_H - RAIL + 2],
  [POOL_W - RAIL, POOL_H - RAIL],
];

function createPoolRack(): PoolBall[] {
  const colors = ['#eab308', '#2563eb', '#dc2626', '#7c3aed', '#f97316', '#16a34a', '#991b1b'];
  const balls: PoolBall[] = [
    { id: 0, x: 145, y: POOL_H / 2, vx: 0, vy: 0, color: '#ffffff', stripe: false, pocketed: false },
  ];
  const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15];
  let idx = 0;
  const startX = 365;
  const dx = BR * 1.78;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col <= row; col++) {
      const id = order[idx++];
      const isStripe = id >= 9;
      const color = id === 8 ? '#111827' : colors[(id - 1) % 7];
      balls.push({
        id,
        x: startX + row * dx,
        y: POOL_H / 2 + (col - row / 2) * (BR * 2.06),
        vx: 0,
        vy: 0,
        color,
        stripe: isStripe,
        pocketed: false,
      });
    }
  }
  return balls;
}

export const RealPoolGame: React.FC<RealGameProps> = ({ isUr, onGameOutcome }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ballsRef = useRef<PoolBall[]>(createPoolRack());
  const aimRef = useRef<{ active: boolean; x: number; y: number; power: number }>({
    active: false,
    x: 0,
    y: 0,
    power: 0,
  });
  const [pocketedIds, setPocketedIds] = useState<number[]>([]);
  const [shots, setShots] = useState(0);
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');
  const [msg, setMsg] = useState(isUr ? 'سفید گیند پر ڈریگ کر کے شاٹ ماریں!' : 'Drag from cue ball (aim & pull back) to shoot!');

  const reset = () => {
    ballsRef.current = createPoolRack();
    aimRef.current = { active: false, x: 0, y: 0, power: 0 };
    setPocketedIds([]);
    setShots(0);
    setStatus('playing');
    setMsg(isUr ? 'سفید گیند پر ڈریگ کر کے شاٹ ماریں!' : 'Drag from anywhere to aim & shoot!');
  };

  const ballsMoving = () => ballsRef.current.some((b) => !b.pocketed && Math.hypot(b.vx, b.vy) > 0.08);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * POOL_W,
      y: ((e.clientY - rect.top) / rect.height) * POOL_H,
    };
  };

  useEffect(() => {
    let raf = 0;
    const step = () => {
      const balls = ballsRef.current;
      let newlyPocketed: number[] = [];

      // Physics substeps for crisp elastic collisions
      for (let sub = 0; sub < 2; sub++) {
        for (const b of balls) {
          if (b.pocketed) continue;
          b.x += b.vx * 0.5;
          b.y += b.vy * 0.5;
          b.vx *= 0.992;
          b.vy *= 0.992;
          if (Math.hypot(b.vx, b.vy) < 0.04) {
            b.vx = 0;
            b.vy = 0;
          }
          // Cushion bounce
          if (b.x < RAIL + BR) { b.x = RAIL + BR; b.vx = Math.abs(b.vx) * 0.85; }
          if (b.x > POOL_W - RAIL - BR) { b.x = POOL_W - RAIL - BR; b.vx = -Math.abs(b.vx) * 0.85; }
          if (b.y < RAIL + BR) { b.y = RAIL + BR; b.vy = Math.abs(b.vy) * 0.85; }
          if (b.y > POOL_H - RAIL - BR) { b.y = POOL_H - RAIL - BR; b.vy = -Math.abs(b.vy) * 0.85; }
        }

        // Elastic ball-to-ball collisions
        for (let i = 0; i < balls.length; i++) {
          const a = balls[i];
          if (a.pocketed) continue;
          for (let j = i + 1; j < balls.length; j++) {
            const b = balls[j];
            if (b.pocketed) continue;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy);
            const minD = BR * 2;
            if (dist > 0 && dist < minD) {
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = (minD - dist) * 0.5;
              a.x -= nx * overlap;
              a.y -= ny * overlap;
              b.x += nx * overlap;
              b.y += ny * overlap;
              const dvx = a.vx - b.vx;
              const dvy = a.vy - b.vy;
              const rel = dvx * nx + dvy * ny;
              if (rel > 0) {
                const imp = rel * 0.96;
                a.vx -= imp * nx;
                a.vy -= imp * ny;
                b.vx += imp * nx;
                b.vy += imp * ny;
              }
            }
          }
        }

        // Pocket detection
        for (const b of balls) {
          if (b.pocketed) continue;
          for (const [px, py] of POCKETS) {
            if (Math.hypot(b.x - px, b.y - py) < 16) {
              if (b.id === 0) {
                // Scratch — respawn cue ball
                b.x = 145;
                b.y = POOL_H / 2;
                b.vx = 0;
                b.vy = 0;
              } else {
                b.pocketed = true;
                b.vx = 0;
                b.vy = 0;
                newlyPocketed.push(b.id);
              }
              break;
            }
          }
        }
      }

      if (newlyPocketed.length > 0) {
        setPocketedIds((prev) => {
          const merged = [...prev, ...newlyPocketed];
          const remainingOthers = balls.filter((x) => x.id !== 0 && x.id !== 8 && !x.pocketed).length;
          if (newlyPocketed.includes(8)) {
            if (remainingOthers === 0) {
              setStatus('won');
              setMsg(isUr ? 'شاندار! آپ 8-بال پول جیت گئے!' : 'You sank the 8-ball and WON!');
              onGameOutcome?.('win');
            } else {
              setStatus('lost');
              setMsg(isUr ? '8-بال وقت سے پہلے گر گئی!' : '8-ball sank early — Game Over!');
              onGameOutcome?.('loss');
            }
          }
          return merged;
        });
      }

      // Render table
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          // Wood rail
          ctx.fillStyle = '#5c3317';
          ctx.fillRect(0, 0, POOL_W, POOL_H);
          // Felt
          const grad = ctx.createRadialGradient(POOL_W / 2, POOL_H / 2, 40, POOL_W / 2, POOL_H / 2, POOL_W / 1.5);
          grad.addColorStop(0, '#0f8a52');
          grad.addColorStop(1, '#085936');
          ctx.fillStyle = grad;
          ctx.fillRect(RAIL, RAIL, POOL_W - RAIL * 2, POOL_H - RAIL * 2);

          // Break line
          ctx.strokeStyle = 'rgba(255,255,255,0.18)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(145, RAIL);
          ctx.lineTo(145, POOL_H - RAIL);
          ctx.stroke();

          // Pockets
          ctx.fillStyle = '#09090b';
          for (const [px, py] of POCKETS) {
            ctx.beginPath();
            ctx.arc(px, py, 14, 0, Math.PI * 2);
            ctx.fill();
          }

          // Balls
          for (const b of balls) {
            if (b.pocketed) continue;
            ctx.save();
            ctx.shadowColor = 'rgba(0,0,0,0.45)';
            ctx.shadowBlur = 4;
            ctx.shadowOffsetY = 2;
            ctx.fillStyle = b.stripe ? '#f8fafc' : b.color;
            ctx.beginPath();
            ctx.arc(b.x, b.y, BR, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            if (b.stripe) {
              ctx.fillStyle = b.color;
              ctx.fillRect(b.x - BR * 0.85, b.y - BR * 0.42, BR * 1.7, BR * 0.84);
            }
            if (b.id > 0) {
              ctx.fillStyle = '#ffffff';
              ctx.beginPath();
              ctx.arc(b.x, b.y, 4.3, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#0f172a';
              ctx.font = 'bold 6.5px monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(String(b.id), b.x, b.y + 0.3);
            }
          }

          // Aim line & cue stick
          const cue = balls[0];
          const aim = aimRef.current;
          if (aim.active && !cue.pocketed && !ballsMoving()) {
            const dx = cue.x - aim.x;
            const dy = cue.y - aim.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 6) {
              const nx = dx / dist;
              const ny = dy / dist;
              const pwr = Math.min(1, dist / 120);
              ctx.setLineDash([5, 5]);
              ctx.strokeStyle = 'rgba(255,255,255,0.65)';
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.moveTo(cue.x, cue.y);
              ctx.lineTo(cue.x + nx * 130, cue.y + ny * 130);
              ctx.stroke();
              ctx.setLineDash([]);

              // Stick
              const pull = 16 + pwr * 42;
              ctx.strokeStyle = '#d4a373';
              ctx.lineWidth = 5;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(cue.x - nx * pull, cue.y - ny * pull);
              ctx.lineTo(cue.x - nx * (pull + 95), cue.y - ny * (pull + 95));
              ctx.stroke();
            }
          }
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [isUr, onGameOutcome]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-3 text-xs">
        <span className="font-semibold">{msg}</span>
        <span className="font-mono px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">
          {isUr ? 'شاٹس:' : 'Shots:'} {shots} · {pocketedIds.length}/15
        </span>
        <button
          type="button"
          onClick={reset}
          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{isUr ? 'نیا ریک' : 'Re-rack'}</span>
        </button>
      </div>

      <canvas
        ref={canvasRef}
        width={POOL_W}
        height={POOL_H}
        onPointerDown={(e) => {
          if (status !== 'playing' || ballsMoving()) return;
          const p = getPos(e);
          aimRef.current = { active: true, x: p.x, y: p.y, power: 0 };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!aimRef.current.active) return;
          const p = getPos(e);
          aimRef.current.x = p.x;
          aimRef.current.y = p.y;
        }}
        onPointerUp={() => {
          const aim = aimRef.current;
          if (!aim.active) return;
          aim.active = false;
          const cue = ballsRef.current[0];
          const dx = cue.x - aim.x;
          const dy = cue.y - aim.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 8) {
            const pwr = Math.min(1, dist / 120);
            const speed = 3.5 + pwr * 12.5;
            cue.vx = (dx / dist) * speed;
            cue.vy = (dy / dist) * speed;
            setShots((s) => s + 1);
          }
        }}
        className="w-full max-w-[540px] aspect-[540/290] rounded-xl shadow-2xl border-2 border-amber-900 touch-none cursor-crosshair"
      />
      <p className="text-[11px] text-slate-500">
        {isUr ? 'پیچھے کھینچ کر نشانہ لگائیں اور چھوڑیں — 8-بال آخر میں ڈالیں' : 'Click/touch, pull back to aim & set power, then release to shoot. Sink 8-ball last!'}
      </p>
    </div>
  );
};

/* =========================================================================
   6. REAL CARROM BOARD (Wooden Board, Striker Slider, Flick Physics, Queen)
   ========================================================================= */
const CARROM_S = 360;
const C_PAD = 24;
const C_R = 9;
const S_R = 12;
const C_POCKETS: [number, number][] = [
  [C_PAD + 8, C_PAD + 8],
  [CARROM_S - C_PAD - 8, C_PAD + 8],
  [C_PAD + 8, CARROM_S - C_PAD - 8],
  [CARROM_S - C_PAD - 8, CARROM_S - C_PAD - 8],
];

interface CarromCoin {
  id: number;
  kind: 'w' | 'b' | 'q' | 's';
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  out: boolean;
}

function initCarromCoins(strikerX: number): CarromCoin[] {
  const cx = CARROM_S / 2;
  const cy = CARROM_S / 2;
  const coins: CarromCoin[] = [
    { id: 0, kind: 's', x: strikerX, y: CARROM_S - C_PAD - 46, vx: 0, vy: 0, r: S_R, out: false },
    { id: 1, kind: 'q', x: cx, y: cy, vx: 0, vy: 0, r: C_R, out: false },
  ];
  let id = 2;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    coins.push({
      id: id++,
      kind: i % 2 === 0 ? 'w' : 'b',
      x: cx + Math.cos(a) * 21,
      y: cy + Math.sin(a) * 21,
      vx: 0,
      vy: 0,
      r: C_R,
      out: false,
    });
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI * 2) / 12;
    coins.push({
      id: id++,
      kind: i % 2 === 0 ? 'w' : 'b',
      x: cx + Math.cos(a) * 41,
      y: cy + Math.sin(a) * 41,
      vx: 0,
      vy: 0,
      r: C_R,
      out: false,
    });
  }
  return coins;
}

export const RealCarromGame: React.FC<RealGameProps> = ({ isUr, onGameOutcome }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [strikerX, setStrikerX] = useState(CARROM_S / 2);
  const coinsRef = useRef<CarromCoin[]>(initCarromCoins(CARROM_S / 2));
  const aimRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });
  const [score, setScore] = useState(0);
  const [strikes, setStrikes] = useState(0);
  const [won, setWon] = useState(false);

  const isMoving = () => coinsRef.current.some((c) => !c.out && Math.hypot(c.vx, c.vy) > 0.08);

  useEffect(() => {
    const s = coinsRef.current[0];
    if (!isMoving()) {
      s.x = strikerX;
      s.y = CARROM_S - C_PAD - 46;
    }
  }, [strikerX]);

  const reset = () => {
    setStrikerX(CARROM_S / 2);
    coinsRef.current = initCarromCoins(CARROM_S / 2);
    setScore(0);
    setStrikes(0);
    setWon(false);
  };

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const coins = coinsRef.current;
      let pts = 0;
      for (const c of coins) {
        if (c.out) continue;
        c.x += c.vx;
        c.y += c.vy;
        c.vx *= 0.978;
        c.vy *= 0.978;
        if (Math.hypot(c.vx, c.vy) < 0.05) { c.vx = 0; c.vy = 0; }
        if (c.x < C_PAD + c.r) { c.x = C_PAD + c.r; c.vx = Math.abs(c.vx) * 0.85; }
        if (c.x > CARROM_S - C_PAD - c.r) { c.x = CARROM_S - C_PAD - c.r; c.vx = -Math.abs(c.vx) * 0.85; }
        if (c.y < C_PAD + c.r) { c.y = C_PAD + c.r; c.vy = Math.abs(c.vy) * 0.85; }
        if (c.y > CARROM_S - C_PAD - c.r) { c.y = CARROM_S - C_PAD - c.r; c.vy = -Math.abs(c.vy) * 0.85; }
      }
      for (let i = 0; i < coins.length; i++) {
        const a = coins[i];
        if (a.out) continue;
        for (let j = i + 1; j < coins.length; j++) {
          const b = coins[j];
          if (b.out) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy);
          const minD = a.r + b.r;
          if (d > 0 && d < minD) {
            const nx = dx / d;
            const ny = dy / d;
            const ov = (minD - d) * 0.5;
            a.x -= nx * ov; a.y -= ny * ov;
            b.x += nx * ov; b.y += ny * ov;
            const dvx = a.vx - b.vx;
            const dvy = a.vy - b.vy;
            const rel = dvx * nx + dvy * ny;
            if (rel > 0) {
              const imp = rel * 0.94;
              a.vx -= imp * nx; a.vy -= imp * ny;
              b.vx += imp * nx; b.vy += imp * ny;
            }
          }
        }
      }
      for (const c of coins) {
        if (c.out) continue;
        for (const [px, py] of C_POCKETS) {
          if (Math.hypot(c.x - px, c.y - py) < 17) {
            if (c.kind === 's') {
              c.vx = 0; c.vy = 0;
              c.x = CARROM_S / 2; c.y = CARROM_S - C_PAD - 46;
            } else {
              c.out = true;
              pts += c.kind === 'q' ? 50 : c.kind === 'w' ? 20 : 10;
            }
            break;
          }
        }
      }
      if (pts > 0) {
        setScore((s) => {
          const ns = s + pts;
          if (coins.filter((x) => x.kind !== 's' && !x.out).length === 0 && !won) {
            setWon(true);
            onGameOutcome?.('win');
          }
          return ns;
        });
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#5c3317';
          ctx.fillRect(0, 0, CARROM_S, CARROM_S);
          ctx.fillStyle = '#f2d8b1';
          ctx.fillRect(C_PAD, C_PAD, CARROM_S - C_PAD * 2, CARROM_S - C_PAD * 2);

          // Center circle
          ctx.strokeStyle = '#991b1b';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(CARROM_S / 2, CARROM_S / 2, 48, 0, Math.PI * 2);
          ctx.stroke();

          // Baseline
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(C_PAD + 48, CARROM_S - C_PAD - 46);
          ctx.lineTo(CARROM_S - C_PAD - 48, CARROM_S - C_PAD - 46);
          ctx.stroke();

          // Pockets
          ctx.fillStyle = '#111827';
          for (const [px, py] of C_POCKETS) {
            ctx.beginPath();
            ctx.arc(px, py, 16, 0, Math.PI * 2);
            ctx.fill();
          }

          // Coins
          for (const c of coins) {
            if (c.out) continue;
            ctx.fillStyle =
              c.kind === 's' ? '#38bdf8' : c.kind === 'q' ? '#dc2626' : c.kind === 'w' ? '#fef9c3' : '#1f2937';
            ctx.strokeStyle = c.kind === 's' ? '#0c4a6e' : '#78350f';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }

          const s = coins[0];
          const aim = aimRef.current;
          if (aim.active && !isMoving()) {
            const dx = s.x - aim.x;
            const dy = s.y - aim.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 6) {
              ctx.setLineDash([4, 4]);
              ctx.strokeStyle = '#0f172a';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(s.x, s.y);
              ctx.lineTo(s.x + (dx / dist) * Math.min(120, dist * 1.4), s.y + (dy / dist) * Math.min(120, dist * 1.4));
              ctx.stroke();
              ctx.setLineDash([]);
            }
          }
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [won, onGameOutcome]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-3 text-xs">
        <span className="font-mono font-bold text-amber-500">
          {isUr ? 'اسکور:' : 'Score:'} {score} · {isUr ? 'شاٹس:' : 'Strikes:'} {strikes}
        </span>
        {won && (
          <span className="font-bold text-emerald-500 inline-flex items-center gap-1">
            <Trophy className="w-4 h-4" />
            {isUr ? 'بورڈ صاف! آپ جیت گئے!' : 'Board Cleared!'}
          </span>
        )}
        <button
          type="button"
          onClick={reset}
          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{isUr ? 'نیا بورڈ' : 'Reset'}</span>
        </button>
      </div>

      <canvas
        ref={canvasRef}
        width={CARROM_S}
        height={CARROM_S}
        onPointerDown={(e) => {
          if (isMoving()) return;
          const rect = e.currentTarget.getBoundingClientRect();
          aimRef.current = {
            active: true,
            x: ((e.clientX - rect.left) / rect.width) * CARROM_S,
            y: ((e.clientY - rect.top) / rect.height) * CARROM_S,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!aimRef.current.active) return;
          const rect = e.currentTarget.getBoundingClientRect();
          aimRef.current.x = ((e.clientX - rect.left) / rect.width) * CARROM_S;
          aimRef.current.y = ((e.clientY - rect.top) / rect.height) * CARROM_S;
        }}
        onPointerUp={() => {
          if (!aimRef.current.active) return;
          const s = coinsRef.current[0];
          const dx = s.x - aimRef.current.x;
          const dy = s.y - aimRef.current.y;
          aimRef.current.active = false;
          const d = Math.hypot(dx, dy);
          if (d > 8) {
            const speed = Math.min(16, d * 0.14);
            s.vx = (dx / d) * speed;
            s.vy = (dy / d) * speed;
            setStrikes((st) => st + 1);
          }
        }}
        className="w-[310px] h-[310px] sm:w-[360px] sm:h-[360px] rounded-xl shadow-2xl border-2 border-amber-900 touch-none cursor-crosshair"
      />

      <div className="w-[300px] sm:w-[340px] flex items-center gap-3 text-xs">
        <span className="text-slate-500 shrink-0">{isUr ? 'اسٹرائیکر:' : 'Striker:'}</span>
        <input
          type="range"
          min={C_PAD + 50}
          max={CARROM_S - C_PAD - 50}
          value={strikerX}
          onChange={(e) => setStrikerX(Number(e.target.value))}
          className="w-full accent-sky-500"
        />
      </div>
    </div>
  );
};

/* =========================================================================
   7. REAL TETRIS (All 7 Tetrominoes, Rotation, Ghost, Next, Line Clears)
   ========================================================================= */
const T_COLS = 10;
const T_ROWS = 20;
const SHAPES: Array<{ color: string; matrix: number[][] }> = [
  { color: '#06b6d4', matrix: [[1, 1, 1, 1]] }, // I
  { color: '#eab308', matrix: [[1, 1], [1, 1]] }, // O
  { color: '#a855f7', matrix: [[0, 1, 0], [1, 1, 1]] }, // T
  { color: '#22c55e', matrix: [[0, 1, 1], [1, 1, 0]] }, // S
  { color: '#ef4444', matrix: [[1, 1, 0], [0, 1, 1]] }, // Z
  { color: '#3b82f6', matrix: [[1, 0, 0], [1, 1, 1]] }, // J
  { color: '#f97316', matrix: [[0, 0, 1], [1, 1, 1]] }, // L
];

function rotateMatrix(m: number[][]): number[][] {
  return m[0].map((_, i) => m.map((row) => row[i]).reverse());
}

export const RealTetrisGame: React.FC<RealGameProps> = ({ isUr, onGameOutcome }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [score, setScore] = useState(0);
  const [lines, setLines] = useState(0);
  const [level, setLevel] = useState(1);
  const [status, setStatus] = useState<'ready' | 'playing' | 'over'>('ready');
  const gridRef = useRef<(string | null)[][]>(Array.from({ length: T_ROWS }, () => Array(T_COLS).fill(null)));
  const curRef = useRef<{ x: number; y: number; color: string; matrix: number[][] }>({
    x: 3,
    y: 0,
    ...SHAPES[0],
  });
  const nextRef = useRef(SHAPES[Math.floor(Math.random() * SHAPES.length)]);

  const collides = (mx: number, my: number, mat: number[][]) => {
    for (let r = 0; r < mat.length; r++) {
      for (let c = 0; c < mat[r].length; c++) {
        if (!mat[r][c]) continue;
        const nx = mx + c;
        const ny = my + r;
        if (nx < 0 || nx >= T_COLS || ny >= T_ROWS) return true;
        if (ny >= 0 && gridRef.current[ny][nx]) return true;
      }
    }
    return false;
  };

  const spawn = useCallback(() => {
    const p = nextRef.current;
    nextRef.current = SHAPES[Math.floor(Math.random() * SHAPES.length)];
    curRef.current = { x: Math.floor((T_COLS - p.matrix[0].length) / 2), y: 0, color: p.color, matrix: p.matrix };
    if (collides(curRef.current.x, curRef.current.y, curRef.current.matrix)) {
      setStatus('over');
      onGameOutcome?.('loss');
    }
  }, [onGameOutcome]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const BS = 22;
    ctx.fillStyle = '#070b18';
    ctx.fillRect(0, 0, T_COLS * BS, T_ROWS * BS);
    ctx.strokeStyle = 'rgba(148,163,184,0.09)';
    for (let r = 0; r <= T_ROWS; r++) {
      ctx.beginPath(); ctx.moveTo(0, r * BS); ctx.lineTo(T_COLS * BS, r * BS); ctx.stroke();
    }
    for (let c = 0; c <= T_COLS; c++) {
      ctx.beginPath(); ctx.moveTo(c * BS, 0); ctx.lineTo(c * BS, T_ROWS * BS); ctx.stroke();
    }
    for (let r = 0; r < T_ROWS; r++) {
      for (let c = 0; c < T_COLS; c++) {
        const col = gridRef.current[r][c];
        if (col) {
          ctx.fillStyle = col;
          ctx.fillRect(c * BS + 1, r * BS + 1, BS - 2, BS - 2);
        }
      }
    }
    // Ghost piece
    const cur = curRef.current;
    let gy = cur.y;
    while (!collides(cur.x, gy + 1, cur.matrix)) gy++;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    for (let r = 0; r < cur.matrix.length; r++) {
      for (let c = 0; c < cur.matrix[r].length; c++) {
        if (cur.matrix[r][c]) ctx.fillRect((cur.x + c) * BS + 2, (gy + r) * BS + 2, BS - 4, BS - 4);
      }
    }
    // Active piece
    ctx.fillStyle = cur.color;
    for (let r = 0; r < cur.matrix.length; r++) {
      for (let c = 0; c < cur.matrix[r].length; c++) {
        if (cur.matrix[r][c]) ctx.fillRect((cur.x + c) * BS + 1, (cur.y + r) * BS + 1, BS - 2, BS - 2);
      }
    }
  }, []);

  const lockPiece = useCallback(() => {
    const cur = curRef.current;
    for (let r = 0; r < cur.matrix.length; r++) {
      for (let c = 0; c < cur.matrix[r].length; c++) {
        if (cur.matrix[r][c] && cur.y + r >= 0) {
          gridRef.current[cur.y + r][cur.x + c] = cur.color;
        }
      }
    }
    let cleared = 0;
    for (let r = T_ROWS - 1; r >= 0; r--) {
      if (gridRef.current[r].every(Boolean)) {
        gridRef.current.splice(r, 1);
        gridRef.current.unshift(Array(T_COLS).fill(null));
        cleared++;
        r++;
      }
    }
    if (cleared > 0) {
      const pts = [0, 100, 300, 500, 800][cleared] || 800;
      setScore((s) => s + pts * level);
      setLines((l) => {
        const nl = l + cleared;
        setLevel(1 + Math.floor(nl / 8));
        if (nl >= 10 && status === 'playing') onGameOutcome?.('win');
        return nl;
      });
    }
    spawn();
    draw();
  }, [draw, level, spawn, onGameOutcome, status]);

  const move = useCallback(
    (dx: number) => {
      if (status !== 'playing') return;
      if (!collides(curRef.current.x + dx, curRef.current.y, curRef.current.matrix)) {
        curRef.current.x += dx;
        draw();
      }
    },
    [draw, status]
  );

  const rotate = useCallback(() => {
    if (status !== 'playing') return;
    const rot = rotateMatrix(curRef.current.matrix);
    for (const kick of [0, -1, 1, -2, 2]) {
      if (!collides(curRef.current.x + kick, curRef.current.y, rot)) {
        curRef.current.x += kick;
        curRef.current.matrix = rot;
        draw();
        return;
      }
    }
  }, [draw, status]);

  const stepDown = useCallback(() => {
    if (status !== 'playing') return;
    if (!collides(curRef.current.x, curRef.current.y + 1, curRef.current.matrix)) {
      curRef.current.y += 1;
      draw();
    } else {
      lockPiece();
    }
  }, [draw, lockPiece, status]);

  const hardDrop = useCallback(() => {
    if (status !== 'playing') return;
    while (!collides(curRef.current.x, curRef.current.y + 1, curRef.current.matrix)) {
      curRef.current.y += 1;
    }
    lockPiece();
  }, [lockPiece, status]);

  const start = () => {
    gridRef.current = Array.from({ length: T_ROWS }, () => Array(T_COLS).fill(null));
    setScore(0);
    setLines(0);
    setLevel(1);
    setStatus('playing');
    nextRef.current = SHAPES[Math.floor(Math.random() * SHAPES.length)];
    spawn();
    draw();
  };

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    if (status !== 'playing') return;
    const speed = Math.max(110, 620 - (level - 1) * 55);
    const id = window.setInterval(stepDown, speed);
    return () => window.clearInterval(id);
  }, [status, level, stepDown]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (status !== 'playing') return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', ' '].includes(e.key)) e.preventDefault();
      if (e.key === 'ArrowLeft') move(-1);
      if (e.key === 'ArrowRight') move(1);
      if (e.key === 'ArrowDown') stepDown();
      if (e.key === 'ArrowUp') rotate();
      if (e.key === ' ') hardDrop();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [status, move, stepDown, rotate, hardDrop]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-mono">
        <span>Score: <strong className="text-cyan-400">{score}</strong></span>
        <span>Lines: <strong className="text-emerald-400">{lines}</strong></span>
        <span>Lv: <strong className="text-amber-400">{level}</strong></span>
        <button
          type="button"
          onClick={start}
          className="px-3 py-1 rounded-lg bg-indigo-600 text-white font-sans font-semibold cursor-pointer"
        >
          {status === 'playing' ? (isUr ? 'نیا' : 'Restart') : isUr ? 'شروع' : 'Play'}
        </button>
      </div>

      <div className="relative rounded-xl overflow-hidden border-2 border-slate-700 shadow-2xl">
        <canvas ref={canvasRef} width={T_COLS * 22} height={T_ROWS * 22} className="block" />
        {status !== 'playing' && (
          <div className="absolute inset-0 bg-[#060918]/75 flex flex-col items-center justify-center gap-3 text-white">
            <div className="font-bold text-base">
              {status === 'over' ? (isUr ? `گیم ختم! ${score}` : `Game Over · ${score}`) : 'TETRIS'}
            </div>
            <button
              type="button"
              onClick={start}
              className="px-5 py-2 rounded-xl bg-emerald-600 text-white font-bold text-xs cursor-pointer"
            >
              {isUr ? 'شروع کریں' : 'Start'}
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button type="button" onClick={() => move(-1)} className="w-11 h-11 rounded-xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center cursor-pointer">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <button type="button" onClick={rotate} className="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center cursor-pointer">
          <RotateCw className="w-5 h-5" />
        </button>
        <button type="button" onClick={stepDown} className="w-11 h-11 rounded-xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center cursor-pointer">
          <ArrowDown className="w-5 h-5" />
        </button>
        <button type="button" onClick={hardDrop} className="w-11 h-11 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs flex items-center justify-center cursor-pointer">
          <ArrowUp className="w-5 h-5 rotate-180" />
        </button>
        <button type="button" onClick={() => move(1)} className="w-11 h-11 rounded-xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center cursor-pointer">
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};

/* =========================================================================
   8. REAL AIR HOCKEY (Physics Mallet-Puck Transfer vs Smart AI, First to 7)
   ========================================================================= */
const AH_W = 320;
const AH_H = 460;
const GOAL_W = 110;

export const RealAirHockeyGame: React.FC<RealGameProps> = ({ isUr, onGameOutcome }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [scores, setScores] = useState({ you: 0, ai: 0 });
  const [winner, setWinner] = useState<'you' | 'ai' | null>(null);
  const sRef = useRef({
    px: AH_W / 2, py: AH_H / 2, pvx: 3, pvy: 3,
    ux: AH_W / 2, uy: AH_H - 60, uvx: 0, uvy: 0,
    ax: AH_W / 2, ay: 60,
  });

  const reset = () => {
    setScores({ you: 0, ai: 0 });
    setWinner(null);
    sRef.current = { px: AH_W / 2, py: AH_H / 2, pvx: 2.5, pvy: 3, ux: AH_W / 2, uy: AH_H - 60, uvx: 0, uvy: 0, ax: AH_W / 2, ay: 60 };
  };

  useEffect(() => {
    let raf = 0;
    const PR = 12;
    const MR = 21;

    const bounceMallet = (mx: number, my: number, mvx: number, mvy: number) => {
      const st = sRef.current;
      const dx = st.px - mx;
      const dy = st.py - my;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < PR + MR) {
        const nx = dx / d;
        const ny = dy / d;
        st.px = mx + nx * (PR + MR + 1);
        st.py = my + ny * (PR + MR + 1);
        const speed = Math.max(6.5, Math.min(13, Math.hypot(st.pvx, st.pvy) * 1.05 + Math.hypot(mvx, mvy) * 0.45));
        st.pvx = nx * speed + mvx * 0.2;
        st.pvy = ny * speed + mvy * 0.2;
      }
    };

    const tick = () => {
      const st = sRef.current;
      if (!winner) {
        // AI tracking
        const targetX = st.py < AH_H / 2 ? st.px : AH_W / 2;
        const targetY = st.py < AH_H / 2 ? Math.min(AH_H / 2 - 40, Math.max(38, st.py - 12)) : 65;
        const adx = targetX - st.ax;
        const ady = targetY - st.ay;
        const amx = Math.max(-4.3, Math.min(4.3, adx * 0.12));
        const amy = Math.max(-3.6, Math.min(3.6, ady * 0.12));
        st.ax += amx;
        st.ay += amy;

        st.px += st.pvx;
        st.py += st.pvy;
        st.pvx *= 0.996;
        st.pvy *= 0.996;

        bounceMallet(st.ux, st.uy, st.uvx, st.uvy);
        bounceMallet(st.ax, st.ay, amx, amy);

        // Walls
        if (st.px < PR) { st.px = PR; st.pvx = Math.abs(st.pvx); }
        if (st.px > AH_W - PR) { st.px = AH_W - PR; st.pvx = -Math.abs(st.pvx); }

        const inGoalX = st.px > (AH_W - GOAL_W) / 2 && st.px < (AH_W + GOAL_W) / 2;
        if (st.py < PR) {
          if (inGoalX) {
            st.px = AH_W / 2; st.py = AH_H / 2; st.pvx = (Math.random() - 0.5) * 4; st.pvy = 3.5;
            setScores((sc) => {
              const next = { ...sc, you: sc.you + 1 };
              if (next.you >= 7) { setWinner('you'); onGameOutcome?.('win'); }
              return next;
            });
          } else {
            st.py = PR; st.pvy = Math.abs(st.pvy);
          }
        }
        if (st.py > AH_H - PR) {
          if (inGoalX) {
            st.px = AH_W / 2; st.py = AH_H / 2; st.pvx = (Math.random() - 0.5) * 4; st.pvy = -3.5;
            setScores((sc) => {
              const next = { ...sc, ai: sc.ai + 1 };
              if (next.ai >= 7) { setWinner('ai'); onGameOutcome?.('loss'); }
              return next;
            });
          } else {
            st.py = AH_H - PR; st.pvy = -Math.abs(st.pvy);
          }
        }
        st.uvx *= 0.5;
        st.uvy *= 0.5;
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#081229';
          ctx.fillRect(0, 0, AH_W, AH_H);
          ctx.strokeStyle = 'rgba(56,189,248,0.4)';
          ctx.lineWidth = 3;
          ctx.strokeRect(2, 2, AH_W - 4, AH_H - 4);
          ctx.beginPath(); ctx.moveTo(0, AH_H / 2); ctx.lineTo(AH_W, AH_H / 2); ctx.stroke();
          ctx.beginPath(); ctx.arc(AH_W / 2, AH_H / 2, 42, 0, Math.PI * 2); ctx.stroke();

          // Goals
          ctx.fillStyle = '#f43f5e';
          ctx.fillRect((AH_W - GOAL_W) / 2, 0, GOAL_W, 8);
          ctx.fillStyle = '#10b981';
          ctx.fillRect((AH_W - GOAL_W) / 2, AH_H - 8, GOAL_W, 8);

          // AI Mallet
          ctx.fillStyle = '#f43f5e';
          ctx.beginPath(); ctx.arc(st.ax, st.ay, MR, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fda4af';
          ctx.beginPath(); ctx.arc(st.ax, st.ay, 9, 0, Math.PI * 2); ctx.fill();

          // User Mallet
          ctx.fillStyle = '#10b981';
          ctx.beginPath(); ctx.arc(st.ux, st.uy, MR, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#6ee7b7';
          ctx.beginPath(); ctx.arc(st.ux, st.uy, 9, 0, Math.PI * 2); ctx.fill();

          // Puck
          ctx.save();
          ctx.shadowColor = '#38bdf8';
          ctx.shadowBlur = 14;
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath(); ctx.arc(st.px, st.py, PR, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [winner, onGameOutcome]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-4 text-sm font-mono font-bold">
        <span className="text-rose-400">AI: {scores.ai}</span>
        <span className="text-slate-500">—</span>
        <span className="text-emerald-400">{isUr ? 'آپ:' : 'You:'} {scores.you}</span>
        <button
          type="button"
          onClick={reset}
          className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-sans cursor-pointer"
        >
          {isUr ? 'نیا میچ' : 'Reset'}
        </button>
      </div>
      {winner && (
        <div className={`text-sm font-bold ${winner === 'you' ? 'text-emerald-500' : 'text-rose-500'}`}>
          {winner === 'you'
            ? isUr
              ? 'مبارک ہو! آپ 7 گول کر کے جیت گئے!'
              : 'You Win! First to 7!'
            : isUr
              ? 'AI جیت گیا! دوبارہ کھیلیں۔'
              : 'AI Wins! Rematch?'}
        </div>
      )}
      <canvas
        ref={canvasRef}
        width={AH_W}
        height={AH_H}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const nx = ((e.clientX - rect.left) / rect.width) * AH_W;
          const ny = ((e.clientY - rect.top) / rect.height) * AH_H;
          const st = sRef.current;
          const clampedX = Math.max(22, Math.min(AH_W - 22, nx));
          const clampedY = Math.max(AH_H / 2 + 24, Math.min(AH_H - 22, ny));
          st.uvx = clampedX - st.ux;
          st.uvy = clampedY - st.uy;
          st.ux = clampedX;
          st.uy = clampedY;
        }}
        className="w-[290px] sm:w-[320px] aspect-[320/460] rounded-2xl shadow-2xl border-2 border-sky-500/40 touch-none cursor-none"
      />
      <p className="text-[11px] text-slate-500">
        {isUr ? 'انگلی یا ماؤس سے سبز اسٹرائیکر چلائیں — پہلے 7 گول والا جیتے گا' : 'Move mouse or drag finger to hit the puck — first to 7 goals wins!'}
      </p>
    </div>
  );
};
