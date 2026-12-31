import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Crown,
  Flame,
  Play,
  RotateCcw,
  Trophy,
  Zap,
} from 'lucide-react';

function loadBest(key: string, fallback = 0): number {
  try {
    const raw = localStorage.getItem('hassan_arcade_v1_' + key);
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  } catch {
    return fallback;
  }
}

function saveBest(key: string, value: number) {
  try {
    localStorage.setItem('hassan_arcade_v1_' + key, String(value));
  } catch {
    // ignore storage errors
  }
}

/* =========================================================================
   1. HASSAN KING RUNNER (Signature Brand-New Game Named After HASSAN)
   ========================================================================= */
const HASSAN_LETTERS = ['H', 'A', 'S', 'S', 'A', 'N'];

export const HassanKingRunnerGame: React.FC<{ isUr: boolean; onEarnCoins?: (n: number) => void }> = ({
  isUr,
  onEarnCoins,
}) => {
  const W = 360;
  const H = 360;
  const GROUND_Y = 290;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const stRef = useRef({
    py: GROUND_Y,
    vy: 0,
    jumpsLeft: 2,
    speed: 250,
    scroll: 0,
    score: 0,
    letterIdx: 0,
    boostT: 0,
    obs: [] as Array<{ x: number; w: number; h: number; kind: 'hurdle' | 'car' | 'coin' | 'letter'; label?: string; hit?: boolean }>,
    particles: [] as Array<{ x: number; y: number; vx: number; vy: number; color: string; life: number }>,
    spawnT: 0.7,
    letterT: 2.2,
    lastTs: 0,
  });

  const [score, setScore] = useState(0);
  const [collected, setCollected] = useState(0);
  const [best, setBest] = useState(() => loadBest('hassan_king_best', 0));
  const [status, setStatus] = useState<'ready' | 'playing' | 'over'>('ready');

  const jump = useCallback(() => {
    const s = stRef.current;
    if (status !== 'playing') return;
    if (s.jumpsLeft > 0) {
      s.vy = s.jumpsLeft === 2 ? -510 : -460;
      s.jumpsLeft -= 1;
      for (let i = 0; i < 6; i++) {
        s.particles.push({
          x: 76,
          y: s.py,
          vx: -60 - Math.random() * 80,
          vy: (Math.random() - 0.5) * 60,
          color: '#FDE047',
          life: 0.35,
        });
      }
    }
  }, [status]);

  const draw = useCallback((ctx: CanvasRenderingContext2D) => {
    const s = stRef.current;
    // Royal twilight gradient
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, '#09152E');
    sky.addColorStop(0.6, '#133A4A');
    sky.addColorStop(1, '#F59E0B33');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, GROUND_Y);

    // Golden sun halo
    const sun = ctx.createRadialGradient(270, 96, 12, 270, 96, 95);
    sun.addColorStop(0, '#FEF08A');
    sun.addColorStop(0.35, 'rgba(245, 158, 11, 0.55)');
    sun.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(160, 0, 200, 220);

    // Parallax city minarets & towers
    ctx.fillStyle = '#0B1D36';
    for (let i = 0; i < 10; i++) {
      const bx = ((i * 58 - s.scroll * 0.25) % (W + 100) + W + 100) % (W + 100) - 50;
      const bh = 55 + (i % 4) * 26;
      ctx.fillRect(bx, GROUND_Y - bh, 40, bh);
      ctx.fillStyle = 'rgba(52, 211, 153, 0.25)';
      ctx.fillRect(bx + 8, GROUND_Y - bh + 12, 6, 8);
      ctx.fillRect(bx + 22, GROUND_Y - bh + 28, 6, 8);
      ctx.fillStyle = '#0B1D36';
    }

    // Highway ground strip
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(0, GROUND_Y, W, 4);
    ctx.fillStyle = '#334155';
    for (let i = 0; i < 12; i++) {
      const dx = ((i * 48 - s.scroll) % (W + 48) + W + 48) % (W + 48) - 24;
      ctx.fillRect(dx, GROUND_Y + 32, 26, 4);
    }

    // Obstacles & collectibles
    s.obs.forEach((o) => {
      if (o.hit) return;
      if (o.kind === 'hurdle') {
        ctx.fillStyle = '#EF4444';
        ctx.beginPath();
        ctx.roundRect(o.x, GROUND_Y - o.h, o.w, o.h, 4);
        ctx.fill();
        ctx.fillStyle = '#FEE2E2';
        ctx.fillRect(o.x, GROUND_Y - o.h + 6, o.w, 6);
      } else if (o.kind === 'car') {
        ctx.fillStyle = '#3B82F6';
        ctx.beginPath();
        ctx.roundRect(o.x, GROUND_Y - o.h, o.w, o.h - 6, 7);
        ctx.fill();
        ctx.fillStyle = '#BAE6FD';
        ctx.fillRect(o.x + 8, GROUND_Y - o.h + 5, o.w - 18, 12);
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(o.x + 12, GROUND_Y - 5, 6, 0, Math.PI * 2);
        ctx.arc(o.x + o.w - 12, GROUND_Y - 5, 6, 0, Math.PI * 2);
        ctx.fill();
      } else if (o.kind === 'coin') {
        ctx.save();
        ctx.shadowColor = '#FACC15';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(o.x, o.w, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (o.kind === 'letter') {
        ctx.save();
        ctx.shadowColor = '#10B981';
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#10B981';
        ctx.beginPath();
        ctx.roundRect(o.x - 14, o.w - 14, 28, 28, 8);
        ctx.fill();
        ctx.fillStyle = '#FEF08A';
        ctx.font = 'bold 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(o.label || 'H', o.x, o.w + 1);
        ctx.restore();
      }
    });

    // HASSAN Hero Character with Royal Emerald Cape + Gold Crown
    const px = 76;
    const py = s.py;
    const legSwing = py >= GROUND_Y - 1 ? Math.sin(s.scroll * 0.08) * 10 : 6;

    // Flowing emerald cape
    ctx.fillStyle = s.boostT > 0 ? '#F59E0B' : '#10B981';
    ctx.beginPath();
    ctx.moveTo(px - 6, py - 42);
    ctx.lineTo(px - 36 - Math.sin(s.scroll * 0.1) * 6, py - 24);
    ctx.lineTo(px - 28, py - 10);
    ctx.lineTo(px - 4, py - 20);
    ctx.closePath();
    ctx.fill();

    // Legs
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px - 2, py - 18);
    ctx.lineTo(px - 4 + legSwing, py - 2);
    ctx.moveTo(px + 2, py - 18);
    ctx.lineTo(px + 4 - legSwing, py - 2);
    ctx.stroke();

    // Body jacket
    ctx.fillStyle = '#0F766E';
    ctx.beginPath();
    ctx.roundRect(px - 11, py - 44, 22, 28, 6);
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('H', px, py - 26);

    // Head
    ctx.fillStyle = '#FDBA74';
    ctx.beginPath();
    ctx.arc(px, py - 54, 11, 0, Math.PI * 2);
    ctx.fill();

    // Golden Crown!
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(px - 10, py - 62);
    ctx.lineTo(px - 8, py - 73);
    ctx.lineTo(px - 2, py - 66);
    ctx.lineTo(px, py - 75);
    ctx.lineTo(px + 2, py - 66);
    ctx.lineTo(px + 8, py - 73);
    ctx.lineTo(px + 10, py - 62);
    ctx.closePath();
    ctx.fill();

    // Particles
    s.particles.forEach((pt) => {
      ctx.globalAlpha = Math.max(0, pt.life * 2.5);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }, []);

  const start = useCallback(() => {
    stRef.current = {
      py: GROUND_Y,
      vy: 0,
      jumpsLeft: 2,
      speed: 255,
      scroll: 0,
      score: 0,
      letterIdx: 0,
      boostT: 0,
      obs: [],
      particles: [],
      spawnT: 0.9,
      letterT: 2.0,
      lastTs: performance.now(),
    };
    setScore(0);
    setCollected(0);
    setStatus('playing');
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx) draw(ctx);
  }, [draw]);

  useEffect(() => {
    if (status !== 'playing') return;
    const tick = (now: number) => {
      const s = stRef.current;
      const dt = Math.min(0.05, (now - s.lastTs) / 1000);
      s.lastTs = now;

      if (s.boostT > 0) s.boostT = Math.max(0, s.boostT - dt);
      const curSpeed = s.boostT > 0 ? s.speed * 1.45 : s.speed;
      s.speed = Math.min(460, s.speed + dt * 6);
      s.scroll += curSpeed * dt;
      s.score += dt * (s.boostT > 0 ? 28 : 14);

      // Gravity
      s.vy += 1320 * dt;
      s.py += s.vy * dt;
      if (s.py >= GROUND_Y) {
        s.py = GROUND_Y;
        s.vy = 0;
        s.jumpsLeft = 2;
      }

      // Spawn obstacles
      s.spawnT -= dt;
      if (s.spawnT <= 0) {
        s.spawnT = Math.max(0.85, 1.45 - s.speed / 700);
        if (Math.random() < 0.5) {
          s.obs.push({ x: W + 20, w: 22, h: 36, kind: 'hurdle' });
        } else {
          s.obs.push({ x: W + 20, w: 54, h: 32, kind: 'car' });
        }
        // Bonus coin arc above obstacle
        s.obs.push({ x: W + 45, w: GROUND_Y - 82, h: 0, kind: 'coin' });
      }

      // Spawn H-A-S-S-A-N bonus letters
      s.letterT -= dt;
      if (s.letterT <= 0) {
        s.letterT = 3.2;
        s.obs.push({
          x: W + 30,
          w: GROUND_Y - 68 - Math.random() * 64,
          h: 0,
          kind: 'letter',
          label: HASSAN_LETTERS[s.letterIdx],
        });
      }

      // Update obstacles & collision
      for (const o of s.obs) {
        o.x -= curSpeed * dt;
        if (o.hit) continue;
        if (o.kind === 'coin') {
          if (Math.hypot(o.x - 76, o.w - (s.py - 30)) < 28) {
            o.hit = true;
            s.score += 15;
            onEarnCoins?.(15);
          }
        } else if (o.kind === 'letter') {
          if (Math.hypot(o.x - 76, o.w - (s.py - 30)) < 32) {
            o.hit = true;
            s.score += 50;
            onEarnCoins?.(50);
            s.letterIdx = (s.letterIdx + 1) % HASSAN_LETTERS.length;
            setCollected((c) => c + 1);
            if (s.letterIdx === 0) {
              // Completed full H-A-S-S-A-N word!
              s.boostT = 4.0;
              s.score += 200;
              onEarnCoins?.(200);
            }
          }
        } else {
          // Hurdle or car
          const hitX = 76 + 10 > o.x && 76 - 10 < o.x + o.w;
          const hitY = s.py > GROUND_Y - o.h + 4;
          if (hitX && hitY) {
            if (s.boostT > 0) {
              o.hit = true;
              s.score += 30;
            } else {
              const fs = Math.floor(s.score);
              setScore(fs);
              setBest((b) => {
                if (fs > b) { saveBest('hassan_king_best', fs); return fs; }
                return b;
              });
              const ctx = canvasRef.current?.getContext('2d');
              if (ctx) draw(ctx);
              setStatus('over');
              return;
            }
          }
        }
      }
      s.obs = s.obs.filter((o) => o.x > -80 && !o.hit);

      s.particles.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; });
      s.particles = s.particles.filter((p) => p.life > 0);

      setScore(Math.floor(s.score));
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) draw(ctx);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current !== null) cancelAnimationFrame(rafRef.current); };
  }, [status, draw, onEarnCoins]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (status === 'playing') jump();
        else start();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [status, jump, start]);

  return (
    <div className="flex flex-col items-center gap-3">
      {/* H-A-S-S-A-N Letter Collector Progress */}
      <div className="flex items-center gap-1.5">
        {HASSAN_LETTERS.map((ch, idx) => {
          const lit = idx < (collected % 6);
          return (
            <span
              key={`${ch}-${idx}`}
              className={`w-7 h-7 rounded-lg font-extrabold text-xs flex items-center justify-center border ${
                lit
                  ? 'bg-emerald-500 border-amber-300 text-slate-950'
                  : 'bg-slate-900 border-slate-700 text-slate-400'
              }`}
            >
              {ch}
            </span>
          );
        })}
      </div>

      <div className="w-[340px] flex items-center justify-between text-xs font-mono">
        <span>{isUr ? 'اسکور: ' : 'Score: '}<strong className="text-amber-400">{score}</strong></span>
        <span className="inline-flex items-center gap-1 text-emerald-400"><Crown className="w-3.5 h-3.5" />HASSAN</span>
        <span className="inline-flex items-center gap-1 text-amber-500"><Trophy className="w-3.5 h-3.5" />{best}</span>
      </div>

      <div
        onClick={() => (status === 'playing' ? jump() : start())}
        className="relative rounded-2xl overflow-hidden border-2 border-amber-500/50 shadow-xl cursor-pointer select-none touch-none"
      >
        <canvas ref={canvasRef} width={W} height={H} className="block w-[320px] h-[320px] sm:w-[360px] sm:h-[360px]" />
        {status !== 'playing' && (
          <div className="absolute inset-0 bg-[#060918]/72 flex flex-col items-center justify-center gap-3 p-4 text-center text-white">
            <Crown className="w-9 h-9 text-amber-400" />
            <div className="text-lg font-extrabold">
              {status === 'over'
                ? isUr ? `شاندار کوشش حسان! اسکور: ${score}` : `Nice run Hassan! Score: ${score}`
                : isUr ? 'حسان کنگ رنر (ڈبل جمپ)' : 'HASSAN KING RUNNER'}
            </div>
            <p className="text-xs text-slate-300">
              {isUr
                ? 'H-A-S-S-A-N حروف جمع کر کے گولڈن بوسٹ پائیں!'
                : 'Collect H-A-S-S-A-N letters for Golden Turbo Boost!'}
            </p>
            <button type="button" className="px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm cursor-pointer inline-flex items-center gap-2">
              <Play className="w-4 h-4" />
              <span>{isUr ? 'کھیلیں' : 'Play'}</span>
            </button>
          </div>
        )}
      </div>
      <p className="text-[11px] text-slate-500">
        {isUr ? 'اسکرین ٹیپ کریں یا Space دبائیں (ڈبل جمپ موجود ہے!)' : 'Tap screen or press Spacebar (double jump supported!)'}
      </p>
    </div>
  );
};

/* =========================================================================
   2. REAL HIGHWAY CAR RACE (4-Lane Sports Car Traffic Racer + Nitro)
   ========================================================================= */
export const HighwayCarRaceGame: React.FC<{ isUr: boolean }> = ({ isUr }) => {
  const W = 340;
  const H = 420;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const stRef = useRef({
    lane: 1,
    carX: 1,
    speed: 260,
    nitro: false,
    scroll: 0,
    score: 0,
    traffic: [] as Array<{ lane: number; y: number; color: string; h: number }>,
    spawnT: 0.7,
    lastTs: 0,
  });
  const [score, setScore] = useState(0);
  const [kmh, setKmh] = useState(110);
  const [best, setBest] = useState(() => loadBest('race_best', 0));
  const [status, setStatus] = useState<'ready' | 'playing' | 'over'>('ready');

  const laneToX = (l: number) => 56 + l * 76;

  const drawCar = (ctx: CanvasRenderingContext2D, x: number, y: number, h: number, bodyColor: string, isPlayer = false) => {
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.roundRect(x - 19, y - h / 2 + 4, 42, h, 8);
    ctx.fill();

    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.roundRect(x - 20, y - h / 2, 40, h, 9);
    ctx.fill();

    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(x - 15, y - h * 0.24, 30, h * 0.46, 5);
    ctx.fill();

    ctx.fillStyle = isPlayer ? '#38BDF8' : bodyColor;
    ctx.beginPath();
    ctx.roundRect(x - 13, y - h * 0.14, 26, h * 0.26, 4);
    ctx.fill();

    // Headlights & taillights
    ctx.fillStyle = isPlayer ? '#FEF08A' : '#F43F5E';
    ctx.fillRect(x - 16, isPlayer ? y - h / 2 + 2 : y + h / 2 - 5, 8, 4);
    ctx.fillRect(x + 8, isPlayer ? y - h / 2 + 2 : y + h / 2 - 5, 8, 4);
  };

  const render = useCallback((ctx: CanvasRenderingContext2D) => {
    const s = stRef.current;
    // Grass shoulders
    ctx.fillStyle = '#14532D';
    ctx.fillRect(0, 0, W, H);
    // Asphalt road
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(18, 0, W - 36, H);
    // Guardrails
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(16, 0, 4, H);
    ctx.fillRect(W - 20, 0, 4, H);

    // Moving dashed lane lines
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    for (let l = 1; l < 4; l++) {
      const lx = 18 + (l * (W - 36)) / 4;
      for (let i = -1; i < 9; i++) {
        const dy = ((i * 64 + s.scroll) % (H + 64)) - 32;
        ctx.fillRect(lx - 2, dy, 4, 32);
      }
    }

    s.traffic.forEach((t) => drawCar(ctx, laneToX(t.lane), t.y, t.h, t.color, false));
    drawCar(ctx, laneToX(s.carX), H - 72, 62, s.nitro ? '#F59E0B' : '#10B981', true);
    if (s.nitro) {
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.moveTo(laneToX(s.carX) - 8, H - 40);
      ctx.lineTo(laneToX(s.carX), H - 14);
      ctx.lineTo(laneToX(s.carX) + 8, H - 40);
      ctx.fill();
    }
  }, []);

  const steer = useCallback((d: -1 | 1) => {
    stRef.current.lane = Math.max(0, Math.min(3, stRef.current.lane + d));
  }, []);

  const start = () => {
    stRef.current = { lane: 1, carX: 1, speed: 260, nitro: false, scroll: 0, score: 0, traffic: [], spawnT: 0.6, lastTs: performance.now() };
    setScore(0);
    setStatus('playing');
  };

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) render(ctx);
  }, [render]);

  useEffect(() => {
    if (status !== 'playing') return;
    const colors = ['#EF4444', '#3B82F6', '#F59E0B', '#A855F7', '#EC4899'];
    const tick = (now: number) => {
      const s = stRef.current;
      const dt = Math.min(0.05, (now - s.lastTs) / 1000);
      s.lastTs = now;
      s.carX += (s.lane - s.carX) * Math.min(1, dt * 15);
      const effSpeed = s.nitro ? s.speed * 1.5 : s.speed;
      s.speed = Math.min(520, s.speed + dt * 7);
      s.scroll += effSpeed * dt * 1.25;
      s.score += dt * (s.nitro ? 24 : 12);

      s.spawnT -= dt;
      if (s.spawnT <= 0) {
        s.spawnT = Math.max(0.45, 1.0 - s.speed / 720);
        const l = Math.floor(Math.random() * 4);
        s.traffic.push({ lane: l, y: -60, color: colors[Math.floor(Math.random() * colors.length)], h: Math.random() < 0.25 ? 82 : 58 });
      }

      const px = laneToX(s.carX);
      for (const t of s.traffic) {
        t.y += (effSpeed - 120) * dt;
        const tx = laneToX(t.lane);
        if (Math.abs(tx - px) < 34 && Math.abs(t.y - (H - 72)) < (t.h + 56) / 2) {
          const fs = Math.floor(s.score);
          setScore(fs);
          setBest((b) => { if (fs > b) { saveBest('race_best', fs); return fs; } return b; });
          const ctx = canvasRef.current?.getContext('2d');
          if (ctx) render(ctx);
          setStatus('over');
          return;
        }
      }
      s.traffic = s.traffic.filter((t) => t.y < H + 80);
      setScore(Math.floor(s.score));
      setKmh(Math.round(effSpeed * 0.48));
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) render(ctx);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current !== null) cancelAnimationFrame(rafRef.current); };
  }, [status, render]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') steer(-1);
      if (e.key === 'ArrowRight' || e.key === 'd') steer(1);
      if (e.key === 'ArrowUp' || e.code === 'Space') stRef.current.nitro = true;
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.code === 'Space') stRef.current.nitro = false;
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onUp);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onUp); };
  }, [steer]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="w-[340px] flex items-center justify-between text-xs font-mono">
        <span>{isUr ? 'اسکور: ' : 'Score: '}<strong className="text-emerald-400">{score}</strong></span>
        <span className="text-amber-400 font-bold">{kmh} km/h</span>
        <span className="inline-flex items-center gap-1 text-amber-500"><Trophy className="w-3.5 h-3.5" />{best}</span>
      </div>
      <div className="relative rounded-2xl overflow-hidden border-2 border-slate-300 dark:border-slate-700 select-none">
        <canvas ref={canvasRef} width={W} height={H} className="block w-[320px] h-[395px] sm:w-[340px] sm:h-[420px]" />
        {status !== 'playing' && (
          <div className="absolute inset-0 bg-[#060918]/75 flex flex-col items-center justify-center gap-3 text-white p-4 text-center">
            <div className="text-lg font-extrabold">{status === 'over' ? (isUr ? `حادثہ! اسکور: ${score}` : `Crash! Score: ${score}`) : isUr ? 'ہائی وے کار ریس' : 'Highway Car Race'}</div>
            <button type="button" onClick={start} className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm cursor-pointer inline-flex items-center gap-2">
              <Play className="w-4 h-4" />
              <span>{isUr ? 'ریس شروع کریں' : 'Start Race'}</span>
            </button>
          </div>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2 w-[280px]">
        <button type="button" onClick={() => steer(-1)} className="h-11 rounded-xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center cursor-pointer active:scale-95">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <button
          type="button"
          onMouseDown={() => { stRef.current.nitro = true; }}
          onMouseUp={() => { stRef.current.nitro = false; }}
          onTouchStart={() => { stRef.current.nitro = true; }}
          onTouchEnd={() => { stRef.current.nitro = false; }}
          className="h-11 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer active:scale-95"
        >
          <Zap className="w-4 h-4" />
          <span>NITRO</span>
        </button>
        <button type="button" onClick={() => steer(1)} className="h-11 rounded-xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center cursor-pointer active:scale-95">
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};

/* =========================================================================
   3. REAL CRICKET PREMIER (Tap Timing Batting Game — 4, SIX, OUT!)
   ========================================================================= */
export const CricketPremierGame: React.FC<{ isUr: boolean }> = ({ isUr }) => {
  const [runs, setRuns] = useState(0);
  const [balls, setBalls] = useState(0);
  const [wickets, setWickets] = useState(0);
  const [ballPos, setBallPos] = useState(0); // 0 -> 100
  const [bowling, setBowling] = useState(false);
  const [banner, setBanner] = useState<string>(isUr ? 'گیند آنے پر شاٹ ماریں!' : 'Tap SHOT when the ball enters the green zone!');
  const [best, setBest] = useState(() => loadBest('cricket_best', 0));
  const timerRef = useRef<number | null>(null);
  const maxBalls = 12;

  const stop = () => {
    if (timerRef.current !== null) { window.clearInterval(timerRef.current); timerRef.current = null; }
  };
  useEffect(() => stop, []);

  const bowlNext = () => {
    if (wickets >= 3 || balls >= maxBalls || bowling) return;
    setBallPos(0);
    setBowling(true);
    setBanner(isUr ? 'گیند آ رہی ہے...' : 'Bowling...');
    const speed = 2.6 + Math.random() * 1.4;
    timerRef.current = window.setInterval(() => {
      setBallPos((p) => {
        const np = p + speed;
        if (np >= 100) {
          stop();
          setBowling(false);
          setBalls((b) => b + 1);
          setWickets((w) => w + 1);
          setBanner(isUr ? 'بولڈ آؤٹ! (OUT)' : 'BOWLED! OUT!');
          return 100;
        }
        return np;
      });
    }, 30);
  };

  const swingBat = () => {
    if (!bowling) { bowlNext(); return; }
    stop();
    setBowling(false);
    setBalls((b) => b + 1);
    const diff = Math.abs(ballPos - 80);
    let scored = 0;
    let label = '';
    if (diff < 6) { scored = 6; label = isUr ? 'چھکا! SIX (+6)!' : 'MASSIVE SIX! (+6)'; }
    else if (diff < 12) { scored = 4; label = isUr ? 'چوکا! FOUR (+4)!' : 'CRACKING FOUR! (+4)'; }
    else if (diff < 20) { scored = 2; label = isUr ? '2 رنز!' : 'Nice 2 runs!'; }
    else if (diff < 28) { scored = 1; label = isUr ? '1 رن!' : 'Quick single (+1)'; }
    else { setWickets((w) => w + 1); label = isUr ? 'کیچ آؤٹ!' : 'CAUGHT OUT!'; }
    setBanner(label);
    if (scored > 0) {
      setRuns((r) => {
        const nr = r + scored;
        setBest((prev) => { if (nr > prev) { saveBest('cricket_best', nr); return nr; } return prev; });
        return nr;
      });
    }
  };

  const reset = () => {
    stop();
    setRuns(0); setBalls(0); setWickets(0); setBallPos(0); setBowling(false);
    setBanner(isUr ? 'گیند کھیلنے کے لیے بٹن دبائیں!' : 'Press BOWL to face the first delivery!');
  };

  const gameOver = wickets >= 3 || balls >= maxBalls;

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-[320px] flex items-center justify-between text-xs font-mono">
        <span className="font-bold text-emerald-400">{runs}/{wickets}</span>
        <span>{isUr ? `گیندیں: ${balls}/${maxBalls}` : `Balls: ${balls}/${maxBalls}`}</span>
        <span className="inline-flex items-center gap-1 text-amber-500"><Trophy className="w-3.5 h-3.5" />{best}</span>
      </div>

      {/* Pitch Track */}
      <div className="relative w-full max-w-sm h-28 rounded-2xl bg-gradient-to-r from-emerald-900 via-amber-800/70 to-emerald-900 border-2 border-emerald-500/40 overflow-hidden flex items-center">
        {/* Sweet-spot green batting zone */}
        <div className="absolute top-0 bottom-0 left-[72%] w-[16%] bg-emerald-400/25 border-x-2 border-emerald-400" />
        {/* Wicket stumps */}
        <div className="absolute right-3 top-6 bottom-6 flex gap-1">
          <div className="w-1 bg-amber-200 rounded" />
          <div className="w-1 bg-amber-200 rounded" />
          <div className="w-1 bg-amber-200 rounded" />
        </div>
        {/* Ball */}
        <div
          className="absolute w-7 h-7 rounded-full bg-rose-600 border-2 border-white shadow-lg transition-none"
          style={{ left: `${Math.min(92, ballPos)}%`, top: '42%' }}
        />
      </div>

      <div className="text-sm font-bold text-amber-300">{banner}</div>

      <div className="flex gap-2">
        {!gameOver ? (
          <button
            type="button"
            onClick={bowling ? swingBat : bowlNext}
            className={`px-6 py-3 rounded-xl font-extrabold text-sm cursor-pointer ${
              bowling ? 'bg-amber-500 text-slate-950' : 'bg-emerald-600 text-white'
            }`}
          >
            {bowling ? (isUr ? 'شاٹ ماریں!' : 'HIT SHOT!') : isUr ? 'گیند کرائیں' : 'BOWL BALL'}
          </button>
        ) : (
          <button
            type="button"
            onClick={reset}
            className="px-6 py-3 rounded-xl bg-indigo-600 text-white font-bold text-sm cursor-pointer inline-flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{isUr ? `نیا میچ (اسکور: ${runs})` : `New Match (${runs} runs)`}</span>
          </button>
        )}
      </div>
    </div>
  );
};

/* =========================================================================
   4. FOOTBALL PENALTY SHOOTOUT (Pick Corner & Beat Diving Goalie!)
   ========================================================================= */
export const PenaltySoccerGame: React.FC<{ isUr: boolean }> = ({ isUr }) => {
  const [goals, setGoals] = useState(0);
  const [shots, setShots] = useState(0);
  const [keeperPos, setKeeperPos] = useState<'left' | 'center' | 'right'>('center');
  const [ballTarget, setBallTarget] = useState<'left' | 'center' | 'right' | null>(null);
  const [msg, setMsg] = useState(isUr ? 'گول کرنے کے لیے سمت منتخب کریں!' : 'Choose a corner to shoot past the keeper!');
  const [best, setBest] = useState(() => loadBest('soccer_best', 0));
  const [busy, setBusy] = useState(false);

  const shoot = (dir: 'left' | 'center' | 'right') => {
    if (busy || shots >= 5) return;
    setBusy(true);
    const dirs: Array<'left' | 'center' | 'right'> = ['left', 'center', 'right'];
    const dive = dirs[Math.floor(Math.random() * 3)];
    setKeeperPos(dive);
    setBallTarget(dir);
    setShots((s) => s + 1);
    if (dir === dive) {
      setMsg(isUr ? 'گول کیپر نے بچا لیا! (SAVED)' : 'SAVED by the keeper!');
    } else {
      setGoals((g) => {
        const ng = g + 1;
        setBest((b) => { if (ng > b) { saveBest('soccer_best', ng); return ng; } return b; });
        return ng;
      });
      setMsg(isUr ? 'گول! زبردست کِک! (GOAL!)' : 'GOOOOAL!');
    }
    window.setTimeout(() => { setBallTarget(null); setBusy(false); }, 680);
  };

  const reset = () => {
    setGoals(0); setShots(0); setKeeperPos('center'); setBallTarget(null); setBusy(false);
    setMsg(isUr ? '5 پینلٹی کِکس — کتنے گول کریں گے؟' : '5 penalties — beat the keeper!');
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-[300px] flex items-center justify-between text-xs font-mono">
        <span className="text-emerald-400 font-bold">{isUr ? 'گول: ' : 'Goals: '}{goals}/5</span>
        <span>{isUr ? 'کِکس: ' : 'Shots: '}{shots}/5</span>
        <span className="inline-flex items-center gap-1 text-amber-500"><Trophy className="w-3.5 h-3.5" />{best}</span>
      </div>

      {/* Goal Net */}
      <div className="relative w-full max-w-sm h-40 rounded-2xl bg-gradient-to-b from-sky-900 to-emerald-800 border-4 border-white/80 overflow-hidden flex items-center justify-center">
        <div className="absolute inset-0 opacity-20" style={{ backgroundImage: 'linear-gradient(#fff 1px,transparent 1px),linear-gradient(90deg,#fff 1px,transparent 1px)', backgroundSize: '20px 20px' }} />
        {/* Keeper */}
        <div
          className="absolute bottom-6 text-4xl transition-all duration-300"
          style={{ left: keeperPos === 'left' ? '14%' : keeperPos === 'right' ? '74%' : '44%' }}
        >
          🧤
        </div>
        {/* Ball */}
        {ballTarget && (
          <div
            className="absolute top-12 text-3xl transition-all duration-300"
            style={{ left: ballTarget === 'left' ? '16%' : ballTarget === 'right' ? '76%' : '46%' }}
          >
            ⚽
          </div>
        )}
      </div>

      <div className="text-sm font-bold text-amber-300">{msg}</div>

      {shots < 5 ? (
        <div className="grid grid-cols-3 gap-2 w-full max-w-sm">
          <button type="button" onClick={() => shoot('left')} className="py-3 rounded-xl bg-emerald-600 text-white font-bold text-xs cursor-pointer active:scale-95">
            {isUr ? 'بائیں' : 'LEFT'}
          </button>
          <button type="button" onClick={() => shoot('center')} className="py-3 rounded-xl bg-indigo-600 text-white font-bold text-xs cursor-pointer active:scale-95">
            {isUr ? 'درمیان' : 'CENTER'}
          </button>
          <button type="button" onClick={() => shoot('right')} className="py-3 rounded-xl bg-emerald-600 text-white font-bold text-xs cursor-pointer active:scale-95">
            {isUr ? 'دائیں' : 'RIGHT'}
          </button>
        </div>
      ) : (
        <button type="button" onClick={reset} className="px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm cursor-pointer inline-flex items-center gap-2">
          <RotateCcw className="w-4 h-4" />
          <span>{isUr ? `دوبارہ کھیلیں (${goals}/5)` : `Play Again (${goals}/5)`}</span>
        </button>
      )}
    </div>
  );
};

/* =========================================================================
   5. FRUIT SLICE NINJA (Real Swipe-to-Slice Juicy Arcade!)
   ========================================================================= */
const FRUITS = ['🍉', '🥭', '🍊', '🍎', '🍓', '🍍'];

export const FruitSliceGame: React.FC<{ isUr: boolean }> = ({ isUr }) => {
  const W = 340;
  const H = 380;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const stRef = useRef({
    items: [] as Array<{ x: number; y: number; vx: number; vy: number; emoji: string; isBomb: boolean; sliced: boolean }>,
    sparks: [] as Array<{ x: number; y: number; vx: number; vy: number; color: string; life: number }>,
    spawnT: 0.6,
    score: 0,
    lives: 3,
    lastTs: 0,
  });
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [best, setBest] = useState(() => loadBest('fruit_best', 0));
  const [status, setStatus] = useState<'ready' | 'playing' | 'over'>('ready');

  const sliceAt = (clientX: number, clientY: number) => {
    if (status !== 'playing') return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const sx = ((clientX - rect.left) / rect.width) * W;
    const sy = ((clientY - rect.top) / rect.height) * H;
    const s = stRef.current;
    for (const it of s.items) {
      if (it.sliced) continue;
      if (Math.hypot(it.x - sx, it.y - sy) < 32) {
        it.sliced = true;
        if (it.isBomb) {
          s.lives = 0;
          setLives(0);
          setStatus('over');
          return;
        }
        s.score += 10;
        setScore(s.score);
        setBest((b) => { if (s.score > b) { saveBest('fruit_best', s.score); return s.score; } return b; });
        for (let i = 0; i < 8; i++) {
          s.sparks.push({ x: it.x, y: it.y, vx: (Math.random() - 0.5) * 180, vy: (Math.random() - 0.5) * 180, color: '#FACC15', life: 0.4 });
        }
      }
    }
  };

  const render = useCallback((ctx: CanvasRenderingContext2D) => {
    const s = stRef.current;
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1E1B4B');
    bg.addColorStop(1, '#0F172A');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '34px sans-serif';
    s.items.forEach((it) => {
      if (!it.sliced) ctx.fillText(it.emoji, it.x, it.y);
    });
    s.sparks.forEach((sp) => {
      ctx.globalAlpha = Math.max(0, sp.life * 2);
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 4, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }, []);

  const start = () => {
    stRef.current = { items: [], sparks: [], spawnT: 0.3, score: 0, lives: 3, lastTs: performance.now() };
    setScore(0); setLives(3); setStatus('playing');
  };

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) render(ctx);
  }, [render]);

  useEffect(() => {
    if (status !== 'playing') return;
    const tick = (now: number) => {
      const s = stRef.current;
      const dt = Math.min(0.05, (now - s.lastTs) / 1000);
      s.lastTs = now;
      s.spawnT -= dt;
      if (s.spawnT <= 0) {
        s.spawnT = 0.72 + Math.random() * 0.45;
        const isBomb = Math.random() < 0.2;
        s.items.push({
          x: 50 + Math.random() * (W - 100),
          y: H + 20,
          vx: (Math.random() - 0.5) * 90,
          vy: -470 - Math.random() * 110,
          emoji: isBomb ? '💣' : FRUITS[Math.floor(Math.random() * FRUITS.length)],
          isBomb,
          sliced: false,
        });
      }
      for (const it of s.items) {
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.vy += 580 * dt;
        if (!it.sliced && !it.isBomb && it.vy > 0 && it.y > H + 35) {
          it.sliced = true;
          s.lives -= 1;
          setLives(s.lives);
          if (s.lives <= 0) { setStatus('over'); return; }
        }
      }
      s.items = s.items.filter((i) => !i.sliced && i.y < H + 80);
      s.sparks.forEach((sp) => { sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.life -= dt; });
      s.sparks = s.sparks.filter((sp) => sp.life > 0);

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) render(ctx);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current !== null) cancelAnimationFrame(rafRef.current); };
  }, [status, render]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="w-[340px] flex items-center justify-between text-xs font-mono">
        <span>{isUr ? 'اسکور: ' : 'Score: '}<strong className="text-amber-400">{score}</strong></span>
        <span className="inline-flex items-center gap-0.5 text-rose-400"><Flame className="w-3.5 h-3.5" />{'❤️'.repeat(Math.max(0, lives))}</span>
        <span className="inline-flex items-center gap-1 text-amber-500"><Trophy className="w-3.5 h-3.5" />{best}</span>
      </div>
      <div
        className="relative rounded-2xl overflow-hidden border-2 border-slate-300 dark:border-slate-700 touch-none select-none cursor-crosshair"
        onMouseMove={(e) => { if (e.buttons === 1) sliceAt(e.clientX, e.clientY); }}
        onMouseDown={(e) => sliceAt(e.clientX, e.clientY)}
        onTouchMove={(e) => sliceAt(e.touches[0].clientX, e.touches[0].clientY)}
        onTouchStart={(e) => sliceAt(e.touches[0].clientX, e.touches[0].clientY)}
      >
        <canvas ref={canvasRef} width={W} height={H} className="block w-[320px] h-[358px] sm:w-[340px] sm:h-[380px]" />
        {status !== 'playing' && (
          <div className="absolute inset-0 bg-[#060918]/75 flex flex-col items-center justify-center gap-3 text-white p-4 text-center">
            <div className="text-lg font-extrabold">{status === 'over' ? (isUr ? `گیم ختم · اسکور: ${score}` : `Game Over · ${score}`) : isUr ? 'فروٹ سلائس ننجا' : 'Fruit Slice Ninja'}</div>
            <button type="button" onClick={start} className="px-5 py-2.5 rounded-xl bg-rose-600 text-white font-bold text-sm cursor-pointer inline-flex items-center gap-2">
              <Play className="w-4 h-4" />
              <span>{isUr ? 'شروع کریں' : 'Play'}</span>
            </button>
          </div>
        )}
      </div>
      <p className="text-[11px] text-slate-500">{isUr ? 'پھل کاٹنے کے لیے انگلی/ماؤس گھمائیں، بم سے بچیں!' : 'Swipe/drag to slice fruits — avoid bombs!'}</p>
    </div>
  );
};
