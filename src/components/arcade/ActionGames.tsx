import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Coins,
  Play,
  RotateCcw,
  Trophy,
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
   REAL SUBWAY SURFERS STYLE RUNNER (Daylight City, Trains, Magnet, Hoverboard!)
   ========================================================================= */
interface SubwayObs {
  id: number;
  lane: 0 | 1 | 2;
  z: number; // 0 (horizon) -> 1 (player plane)
  kind: 'train' | 'barrier-low' | 'barrier-high' | 'coin' | 'magnet' | 'board';
  collected?: boolean;
}

export const SubwayRunnerGame: React.FC<{ isUr: boolean; onEarnCoins?: (n: number) => void }> = ({
  isUr,
  onEarnCoins,
}) => {
  const W = 360;
  const H = 440;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const touchRef = useRef<{ x: number; y: number } | null>(null);

  const stRef = useRef({
    lane: 1 as 0 | 1 | 2,
    laneX: 1,
    jumpT: 0,
    slideT: 0,
    speed: 0.56,
    distance: 0,
    coins: 0,
    magnetT: 0, // pulls coins from all 3 lanes
    boardActive: false, // hoverboard absorbs 1 crash!
    obs: [] as SubwayObs[],
    spawnTimer: 0.5,
    nextId: 1,
    lastTs: 0,
    trackScroll: 0,
    alive: true,
    flashHit: 0,
  });

  const [score, setScore] = useState(0);
  const [coins, setCoins] = useState(0);
  const [hasMagnet, setHasMagnet] = useState(false);
  const [hasBoard, setHasBoard] = useState(false);
  const [best, setBest] = useState(() => loadBest('subway_best', 0));
  const [status, setStatus] = useState<'ready' | 'playing' | 'over'>('ready');

  const moveLane = useCallback((delta: -1 | 1) => {
    const s = stRef.current;
    if (!s.alive) return;
    s.lane = Math.max(0, Math.min(2, s.lane + delta)) as 0 | 1 | 2;
  }, []);

  const triggerJump = useCallback(() => {
    const s = stRef.current;
    if (!s.alive || s.jumpT > 0.05) return;
    s.slideT = 0;
    s.jumpT = 0.62;
  }, []);

  const triggerSlide = useCallback(() => {
    const s = stRef.current;
    if (!s.alive) return;
    s.jumpT = 0;
    s.slideT = 0.58;
  }, []);

  const drawPerspectiveTrack = useCallback((ctx: CanvasRenderingContext2D, scroll: number) => {
    // Bright authentic Subway Surfers daylight sky
    const sky = ctx.createLinearGradient(0, 0, 0, H * 0.34);
    sky.addColorStop(0, '#0EA5E9');
    sky.addColorStop(1, '#BAE6FD');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H * 0.34);

    // Drifting white clouds
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let c = 0; c < 4; c++) {
      const cx = ((c * 110 + scroll * 12) % (W + 80)) - 40;
      const cy = 28 + (c % 2) * 20;
      ctx.beginPath();
      ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.arc(cx + 14, cy - 4, 17, 0, Math.PI * 2);
      ctx.arc(cx + 30, cy, 13, 0, Math.PI * 2);
      ctx.fill();
    }

    // Colorful city skyline buildings
    const bld: Array<[number, number, number, string]> = [
      [0, 58, 42, '#475569'],
      [44, 82, 34, '#334155'],
      [82, 48, 46, '#64748B'],
      [134, 72, 36, '#1E3A8A'],
      [176, 52, 42, '#374151'],
      [224, 88, 38, '#0F766E'],
      [268, 60, 44, '#475569'],
      [316, 54, 48, '#334155'],
    ];
    bld.forEach(([x, bh, bw, col]) => {
      ctx.fillStyle = col;
      ctx.fillRect(x, H * 0.34 - bh, bw, bh);
      ctx.fillStyle = 'rgba(254, 240, 138, 0.55)';
      ctx.fillRect(x + 6, H * 0.34 - bh + 10, 6, 8);
      ctx.fillRect(x + 18, H * 0.34 - bh + 22, 6, 8);
    });

    // Side grassy embankments & walls
    ctx.fillStyle = '#16A34A';
    ctx.fillRect(0, H * 0.32, W, H * 0.68);

    // Concrete gravel track bed
    const hy = H * 0.32;
    const topHalf = 42;
    const botHalf = 168;
    const cx = W / 2;

    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.moveTo(cx - topHalf - 8, hy);
    ctx.lineTo(cx + topHalf + 8, hy);
    ctx.lineTo(cx + botHalf + 14, H);
    ctx.lineTo(cx - botHalf - 14, H);
    ctx.closePath();
    ctx.fill();

    // Wooden railway ties
    ctx.strokeStyle = '#78350F';
    for (let i = 0; i < 16; i++) {
      const p = (i / 16 + scroll) % 1;
      const z = p * p;
      const y = hy + z * (H - hy);
      const hw = topHalf + z * (botHalf - topHalf);
      ctx.lineWidth = 1.5 + z * 5;
      ctx.beginPath();
      ctx.moveTo(cx - hw, y);
      ctx.lineTo(cx + hw, y);
      ctx.stroke();
    }

    // Steel railway tracks (2 shiny rails per lane)
    for (let lane = 0; lane < 3; lane++) {
      [-0.24, 0.24].forEach((offset) => {
        const laneNorm = (lane - 1) * (2 / 3) + offset * (2 / 3);
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx + laneNorm * topHalf, hy);
        ctx.lineTo(cx + laneNorm * botHalf, H);
        ctx.stroke();
      });
    }
  }, []);

  const laneToScreen = (laneVal: number, z: number) => {
    const hy = H * 0.32;
    const pz = Math.pow(Math.max(0, z), 1.35);
    const y = hy + pz * (H * 0.87 - hy);
    const hw = 42 + pz * (168 - 42);
    const laneCenterNorm = (laneVal - 1) * (2 / 3);
    const x = W / 2 + laneCenterNorm * hw;
    const laneW = (hw * 2) / 3;
    return { x, y, laneW, scale: 0.22 + pz * 0.94 };
  };

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const s = stRef.current;
    drawPerspectiveTrack(ctx, s.trackScroll);

    const sorted = [...s.obs].sort((a, b) => a.z - b.z);
    sorted.forEach((o) => {
      if (o.collected || o.z < 0 || o.z > 1.16) return;
      const pt = laneToScreen(o.lane, o.z);
      if (o.kind === 'coin') {
        const r = Math.max(4, pt.laneW * 0.22);
        const bob = Math.sin(s.trackScroll * 20 + o.id) * 4 * pt.scale;
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y - 24 * pt.scale + bob, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#B45309';
        ctx.lineWidth = Math.max(1, 2 * pt.scale);
        ctx.stroke();
      } else if (o.kind === 'magnet') {
        ctx.fillStyle = '#EF4444';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y - 30 * pt.scale, Math.max(7, pt.laneW * 0.26), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFF';
        ctx.font = `bold ${Math.max(9, Math.round(14 * pt.scale))}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('🧲', pt.x, pt.y - 25 * pt.scale);
      } else if (o.kind === 'board') {
        ctx.fillStyle = '#06B6D4';
        ctx.beginPath();
        ctx.roundRect(pt.x - pt.laneW * 0.34, pt.y - 24 * pt.scale, pt.laneW * 0.68, 12 * pt.scale, 6);
        ctx.fill();
        ctx.fillStyle = '#CFFAFE';
        ctx.fillRect(pt.x - pt.laneW * 0.24, pt.y - 21 * pt.scale, pt.laneW * 0.48, 4 * pt.scale);
      } else if (o.kind === 'train') {
        const tw = pt.laneW * 0.88;
        const th = 98 * pt.scale;
        // Authentic painted red/gold subway train car
        ctx.fillStyle = '#DC2626';
        ctx.beginPath();
        ctx.roundRect(pt.x - tw / 2, pt.y - th, tw, th, 8 * pt.scale);
        ctx.fill();
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(pt.x - tw / 2, pt.y - th * 0.44, tw, th * 0.12);
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(pt.x - tw / 2, pt.y - th * 0.16, tw, th * 0.16);
        ctx.fillStyle = '#BAE6FD';
        ctx.beginPath();
        ctx.roundRect(pt.x - tw * 0.38, pt.y - th * 0.84, tw * 0.76, th * 0.32, 4 * pt.scale);
        ctx.fill();
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.arc(pt.x - tw * 0.27, pt.y - th * 0.26, Math.max(2, tw * 0.09), 0, Math.PI * 2);
        ctx.arc(pt.x + tw * 0.27, pt.y - th * 0.26, Math.max(2, tw * 0.09), 0, Math.PI * 2);
        ctx.fill();
      } else if (o.kind === 'barrier-low') {
        const bw = pt.laneW * 0.86;
        const bh = 28 * pt.scale;
        ctx.fillStyle = '#EF4444';
        ctx.beginPath();
        ctx.roundRect(pt.x - bw / 2, pt.y - bh, bw, bh, 4 * pt.scale);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(pt.x - bw / 2, pt.y - bh * 0.65, bw, bh * 0.26);
      } else {
        const bw = pt.laneW * 0.92;
        const postH = 82 * pt.scale;
        ctx.fillStyle = '#334155';
        ctx.fillRect(pt.x - bw * 0.48, pt.y - postH, Math.max(2, 5 * pt.scale), postH);
        ctx.fillRect(pt.x + bw * 0.43, pt.y - postH, Math.max(2, 5 * pt.scale), postH);
        ctx.fillStyle = '#7C3AED';
        ctx.beginPath();
        ctx.roundRect(pt.x - bw / 2, pt.y - postH, bw, 36 * pt.scale, 5 * pt.scale);
        ctx.fill();
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(pt.x - bw * 0.4, pt.y - postH + 13 * pt.scale, bw * 0.8, 8 * pt.scale);
      }
    });

    // Runner Character
    const pPt = laneToScreen(s.laneX, 1.0);
    const jumpOffset = s.jumpT > 0 ? Math.sin((s.jumpT / 0.62) * Math.PI) * 80 : 0;
    const isSliding = s.slideT > 0;
    const px = pPt.x;
    const py = pPt.y - jumpOffset;

    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath();
    ctx.ellipse(pPt.x, pPt.y + 3, 24 - jumpOffset * 0.12, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glowing Hoverboard under feet when active!
    if (s.boardActive) {
      ctx.save();
      ctx.shadowColor = '#06B6D4';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#06B6D4';
      ctx.beginPath();
      ctx.roundRect(px - 28, py - 6, 56, 11, 6);
      ctx.fill();
      ctx.restore();
    }

    const stride = s.boardActive ? 0 : Math.sin(s.trackScroll * 28) * 10;
    if (isSliding) {
      ctx.fillStyle = '#10B981';
      ctx.beginPath();
      ctx.roundRect(px - 22, py - 24, 44, 22, 10);
      ctx.fill();
      ctx.fillStyle = '#FCD34D';
      ctx.beginPath();
      ctx.arc(px + 10, py - 24, 10, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px - 7, py - 22);
      ctx.lineTo(px - 8, py - 2 + stride * 0.4);
      ctx.moveTo(px + 7, py - 22);
      ctx.lineTo(px + 8, py - 2 - stride * 0.4);
      ctx.stroke();

      ctx.fillStyle = '#2563EB';
      ctx.beginPath();
      ctx.roundRect(px - 16, py - 54, 32, 34, 8);
      ctx.fill();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.roundRect(px - 10, py - 48, 20, 18, 5);
      ctx.fill();

      ctx.fillStyle = '#FDBA74';
      ctx.beginPath();
      ctx.arc(px, py - 65, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.arc(px, py - 68, 13.5, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(px - 15, py - 69, 30, 4);
    }

    if (s.magnetT > 0) {
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(px, py - 40, 38 + Math.sin(s.trackScroll * 18) * 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (s.flashHit > 0) {
      ctx.fillStyle = `rgba(244, 63, 94, ${s.flashHit * 0.45})`;
      ctx.fillRect(0, 0, W, H);
    }
  }, [drawPerspectiveTrack]);

  const stopLoop = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const startGame = useCallback(() => {
    stopLoop();
    stRef.current = {
      lane: 1,
      laneX: 1,
      jumpT: 0,
      slideT: 0,
      speed: 0.54,
      distance: 0,
      coins: 0,
      magnetT: 0,
      boardActive: false,
      obs: [],
      spawnTimer: 0.4,
      nextId: 1,
      lastTs: performance.now(),
      trackScroll: 0,
      alive: true,
      flashHit: 0,
    };
    setScore(0);
    setCoins(0);
    setHasMagnet(false);
    setHasBoard(false);
    setStatus('playing');
  }, []);

  useEffect(() => { render(); }, [render]);

  useEffect(() => {
    if (status !== 'playing') return;
    const tick = (now: number) => {
      const s = stRef.current;
      const dt = Math.min(0.05, (now - s.lastTs) / 1000);
      s.lastTs = now;

      s.laneX += (s.lane - s.laneX) * Math.min(1, dt * 14);
      if (s.jumpT > 0) s.jumpT = Math.max(0, s.jumpT - dt);
      if (s.slideT > 0) s.slideT = Math.max(0, s.slideT - dt);
      if (s.flashHit > 0) s.flashHit = Math.max(0, s.flashHit - dt * 2.5);
      if (s.magnetT > 0) {
        s.magnetT = Math.max(0, s.magnetT - dt);
        if (s.magnetT === 0) setHasMagnet(false);
      }

      s.speed = Math.min(1.1, s.speed + dt * 0.012);
      s.trackScroll += dt * s.speed * 1.4;
      s.distance += dt * s.speed * 22;

      s.spawnTimer -= dt;
      if (s.spawnTimer <= 0) {
        s.spawnTimer = Math.max(0.55, 1.05 - s.speed * 0.45);
        const lanes: Array<0 | 1 | 2> = [0, 1, 2];
        const laneA = lanes[Math.floor(Math.random() * 3)];
        const roll = Math.random();
        const kind: SubwayObs['kind'] = roll < 0.46 ? 'train' : roll < 0.72 ? 'barrier-low' : 'barrier-high';
        s.obs.push({ id: s.nextId++, lane: laneA, z: 0, kind });

        if (Math.random() < 0.35 && s.distance > 18) {
          const other = lanes.filter((l) => l !== laneA);
          const laneB = other[Math.floor(Math.random() * other.length)];
          s.obs.push({ id: s.nextId++, lane: laneB, z: 0.04, kind: Math.random() < 0.5 ? 'train' : 'barrier-low' });
        }

        const freeLanes = lanes.filter((l) => l !== laneA);
        const coinLane = freeLanes[Math.floor(Math.random() * freeLanes.length)];
        for (let c = 0; c < 3; c++) {
          s.obs.push({ id: s.nextId++, lane: coinLane, z: -c * 0.075, kind: 'coin' });
        }
        // Occasional Magnet or Hoverboard power-up!
        if (Math.random() < 0.14) {
          s.obs.push({ id: s.nextId++, lane: coinLane, z: -0.28, kind: Math.random() < 0.5 ? 'magnet' : 'board' });
        }
      }

      for (const o of s.obs) {
        o.z += dt * s.speed;
        if (o.collected) continue;
        // Magnet pulls coins from ALL lanes automatically
        if (o.kind === 'coin' && s.magnetT > 0 && o.z > 0.76 && o.z < 1.06) {
          o.collected = true;
          s.coins += 1;
          setCoins(s.coins);
          onEarnCoins?.(10);
          continue;
        }
        if (o.z > 0.9 && o.z < 1.04 && Math.abs(o.lane - s.laneX) < 0.48) {
          if (o.kind === 'coin') {
            o.collected = true;
            s.coins += 1;
            setCoins(s.coins);
            onEarnCoins?.(10);
          } else if (o.kind === 'magnet') {
            o.collected = true;
            s.magnetT = 7.0;
            setHasMagnet(true);
          } else if (o.kind === 'board') {
            o.collected = true;
            s.boardActive = true;
            setHasBoard(true);
          } else {
            const jumpedOver = o.kind === 'barrier-low' && s.jumpT > 0.14;
            const slidUnder = o.kind === 'barrier-high' && s.slideT > 0.08;
            if (!jumpedOver && !slidUnder) {
              if (s.boardActive) {
                // Hoverboard saves your life once!
                s.boardActive = false;
                setHasBoard(false);
                o.collected = true;
                s.flashHit = 0.6;
              } else {
                s.alive = false;
                s.flashHit = 1;
                const finalScore = Math.floor(s.distance) + s.coins * 5;
                setScore(finalScore);
                setBest((b) => { if (finalScore > b) { saveBest('subway_best', finalScore); return finalScore; } return b; });
                render();
                setStatus('over');
                return;
              }
            }
          }
        }
      }
      s.obs = s.obs.filter((o) => o.z < 1.18 && !o.collected);

      setScore(Math.floor(s.distance) + s.coins * 5);
      render();
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return stopLoop;
  }, [status, render, onEarnCoins]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (status !== 'playing') {
        if (e.code === 'Space') { e.preventDefault(); startGame(); }
        return;
      }
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.key) || e.code === 'Space') {
        e.preventDefault();
      }
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') moveLane(-1);
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') moveLane(1);
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.code === 'Space') triggerJump();
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') triggerSlide();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [status, moveLane, triggerJump, triggerSlide, startGame]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="w-full max-w-[360px] flex items-center justify-between text-xs sm:text-sm font-mono">
        <span>{isUr ? 'اسکور: ' : 'Score: '}<strong className="text-emerald-500">{score}</strong></span>
        <span className="inline-flex items-center gap-1 text-amber-400"><Coins className="w-3.5 h-3.5" />{coins}</span>
        {hasBoard && <span className="text-cyan-400 text-[11px] font-bold">BOARD ON</span>}
        {hasMagnet && <span className="text-rose-400 text-[11px] font-bold">MAGNET</span>}
        <span className="inline-flex items-center gap-1 text-amber-500"><Trophy className="w-3.5 h-3.5" />{best}</span>
      </div>

      <div
        className="relative rounded-2xl overflow-hidden border-2 border-slate-300 dark:border-slate-700 shadow-lg select-none touch-none"
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          if (!touchRef.current || status !== 'playing') return;
          const t = e.changedTouches[0];
          const dx = t.clientX - touchRef.current.x;
          const dy = t.clientY - touchRef.current.y;
          touchRef.current = null;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) { triggerJump(); return; }
          if (Math.abs(dx) > Math.abs(dy)) moveLane(dx > 0 ? 1 : -1);
          else if (dy < 0) triggerJump();
          else triggerSlide();
        }}
      >
        <canvas ref={canvasRef} width={W} height={H} className="block w-[320px] h-[392px] sm:w-[360px] sm:h-[440px]" />
        {status !== 'playing' && (
          <div className="absolute inset-0 bg-[#060918]/72 flex flex-col items-center justify-center gap-3 p-4 text-center">
            <div className="text-lg font-extrabold text-white">
              {status === 'over'
                ? isUr ? `ٹرین سے ٹکر! اسکور: ${score}` : `Crashed! Score: ${score}`
                : isUr ? 'ریل سب وے سرفر!' : 'Subway Surfers Style'}
            </div>
            <p className="text-xs text-slate-200">
              {isUr
                ? 'ہوور بورڈ، میگنیٹ، ریڈ ٹرین، چھلانگ اور سلائیڈ کے ساتھ!'
                : 'Hoverboard shield, Coin Magnet, painted trains, jump & slide!'}
            </p>
            <button
              type="button"
              onClick={startGame}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold cursor-pointer inline-flex items-center gap-2"
            >
              <Play className="w-4 h-4" />
              <span>{status === 'over' ? (isUr ? 'دوبارہ دوڑیں' : 'Run Again') : isUr ? 'دوڑ شروع کریں' : 'Play'}</span>
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-4 gap-2 w-full max-w-[320px]">
        <button type="button" onClick={() => moveLane(-1)} className="h-11 rounded-xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center active:scale-95 cursor-pointer">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <button type="button" onClick={triggerJump} className="h-11 rounded-xl bg-emerald-600/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center active:scale-95 cursor-pointer">
          <ArrowUp className="w-5 h-5" />
        </button>
        <button type="button" onClick={triggerSlide} className="h-11 rounded-xl bg-violet-600/20 text-violet-600 dark:text-violet-400 flex items-center justify-center active:scale-95 cursor-pointer">
          <ArrowDown className="w-5 h-5" />
        </button>
        <button type="button" onClick={() => moveLane(1)} className="h-11 rounded-xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center active:scale-95 cursor-pointer">
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};

/* =========================================================================
   BRICK BREAKER (Neon Paddle & Ball Canvas Game)
   ========================================================================= */
export const BrickBreakerGame: React.FC<{ isUr: boolean }> = ({ isUr }) => {
  const W = 340;
  const H = 380;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const stateRef = useRef({
    paddleX: W / 2 - 42,
    ballX: W / 2,
    ballY: H - 55,
    vx: 3.1,
    vy: -3.6,
    bricks: [] as Array<{ x: number; y: number; w: number; h: number; color: string; alive: boolean }>,
    score: 0,
  });
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => loadBest('brick_best', 0));
  const [status, setStatus] = useState<'ready' | 'playing' | 'won' | 'over'>('ready');

  const buildBricks = () => {
    const rows = 5;
    const cols = 6;
    const colors = ['#F43F5E', '#F97316', '#FACC15', '#10B981', '#38BDF8'];
    const bw = 48;
    const bh = 16;
    const gap = 6;
    const startX = (W - (cols * bw + (cols - 1) * gap)) / 2;
    const list = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        list.push({ x: startX + c * (bw + gap), y: 40 + r * (bh + gap), w: bw, h: bh, color: colors[r], alive: true });
      }
    }
    return list;
  };

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = stateRef.current;

    ctx.fillStyle = '#070B19';
    ctx.fillRect(0, 0, W, H);

    s.bricks.forEach((b) => {
      if (!b.alive) return;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 4);
      ctx.fill();
    });

    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.roundRect(s.paddleX, H - 28, 84, 12, 6);
    ctx.fill();

    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(s.ballX, s.ballY, 7, 0, Math.PI * 2);
    ctx.fill();
  }, []);

  const start = () => {
    stateRef.current = {
      paddleX: W / 2 - 42,
      ballX: W / 2,
      ballY: H - 55,
      vx: (Math.random() > 0.5 ? 1 : -1) * 3.0,
      vy: -3.7,
      bricks: buildBricks(),
      score: 0,
    };
    setScore(0);
    setStatus('playing');
  };

  useEffect(() => {
    stateRef.current.bricks = buildBricks();
    render();
  }, [render]);

  useEffect(() => {
    if (status !== 'playing') return;
    const tick = () => {
      const s = stateRef.current;
      s.ballX += s.vx;
      s.ballY += s.vy;

      if (s.ballX < 7 || s.ballX > W - 7) s.vx *= -1;
      if (s.ballY < 7) s.vy *= -1;

      if (s.ballY > H - 35 && s.ballY < H - 18 && s.ballX > s.paddleX - 4 && s.ballX < s.paddleX + 88) {
        s.vy = -Math.abs(s.vy);
        s.vx = ((s.ballX - (s.paddleX + 42)) / 42) * 4.4;
      }

      s.bricks.forEach((b) => {
        if (!b.alive) return;
        if (s.ballX > b.x && s.ballX < b.x + b.w && s.ballY > b.y && s.ballY < b.y + b.h) {
          b.alive = false;
          s.vy *= -1;
          s.score += 10;
          setScore(s.score);
          setBest((prev) => {
            if (s.score > prev) {
              saveBest('brick_best', s.score);
              return s.score;
            }
            return prev;
          });
        }
      });

      render();
      if (s.bricks.every((b) => !b.alive)) {
        setStatus('won');
        return;
      }
      if (s.ballY > H + 12) {
        setStatus('over');
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [status, render]);

  const movePaddleTo = (clientX: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const relX = ((clientX - rect.left) / rect.width) * W;
    stateRef.current.paddleX = Math.max(0, Math.min(W - 84, relX - 42));
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="w-[340px] flex items-center justify-between text-xs sm:text-sm font-mono">
        <span>{isUr ? 'اسکور: ' : 'Score: '}<strong className="text-sky-400">{score}</strong></span>
        <span className="inline-flex items-center gap-1 text-amber-500"><Trophy className="w-3.5 h-3.5" />{best}</span>
      </div>
      <div
        className="relative rounded-2xl overflow-hidden border-2 border-slate-300 dark:border-slate-700 touch-none select-none"
        onMouseMove={(e) => movePaddleTo(e.clientX)}
        onTouchMove={(e) => movePaddleTo(e.touches[0].clientX)}
      >
        <canvas ref={canvasRef} width={W} height={H} className="block w-[320px] h-[358px] sm:w-[340px] sm:h-[380px]" />
        {status !== 'playing' && (
          <div className="absolute inset-0 bg-[#060918]/75 flex flex-col items-center justify-center gap-3 text-white p-4 text-center">
            <div className="text-lg font-bold">
              {status === 'won' ? (isUr ? 'تمام اینٹیں ٹوٹ گئیں!' : 'You Cleared All Bricks!') : status === 'over' ? (isUr ? `گیم ختم · ${score}` : `Game Over · ${score}`) : isUr ? 'برک بریکر' : 'Brick Breaker'}
            </div>
            <button type="button" onClick={start} className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-sm font-bold cursor-pointer inline-flex items-center gap-2">
              <Play className="w-4 h-4" />
              <span>{isUr ? 'شروع کریں' : 'Play'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

/* =========================================================================
   SPACE SHOOTER (Fast Auto-Fire Galaxy Arcade)
   ========================================================================= */
export const SpaceShooterGame: React.FC<{ isUr: boolean }> = ({ isUr }) => {
  const W = 340;
  const H = 390;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const stRef = useRef({
    shipX: W / 2,
    bullets: [] as Array<{ x: number; y: number }>,
    enemies: [] as Array<{ x: number; y: number; r: number; speed: number }>,
    frame: 0,
    score: 0,
  });
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => loadBest('space_best', 0));
  const [status, setStatus] = useState<'ready' | 'playing' | 'over'>('ready');

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = stRef.current;
    ctx.fillStyle = '#050814';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let i = 0; i < 20; i++) {
      ctx.fillRect((i * 53) % W, (i * 37 + s.frame * 1.4) % H, 2, 2);
    }

    // Bullets
    ctx.fillStyle = '#34D399';
    s.bullets.forEach((b) => ctx.fillRect(b.x - 2, b.y - 8, 4, 12));

    // Meteors / enemy ships
    s.enemies.forEach((en) => {
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.arc(en.x, en.y, en.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FDA4AF';
      ctx.beginPath();
      ctx.arc(en.x - en.r * 0.3, en.y - en.r * 0.3, en.r * 0.35, 0, Math.PI * 2);
      ctx.fill();
    });

    // Player jet
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(s.shipX, H - 56);
    ctx.lineTo(s.shipX - 18, H - 22);
    ctx.lineTo(s.shipX + 18, H - 22);
    ctx.closePath();
    ctx.fill();
  }, []);

  const start = () => {
    stRef.current = { shipX: W / 2, bullets: [], enemies: [], frame: 0, score: 0 };
    setScore(0);
    setStatus('playing');
  };

  useEffect(() => { render(); }, [render]);

  useEffect(() => {
    if (status !== 'playing') return;
    const tick = () => {
      const s = stRef.current;
      s.frame += 1;
      if (s.frame % 11 === 0) s.bullets.push({ x: s.shipX, y: H - 58 });
      if (s.frame % 36 === 0) {
        s.enemies.push({ x: 24 + Math.random() * (W - 48), y: -20, r: 12 + Math.random() * 8, speed: 1.9 + s.score * 0.015 });
      }
      s.bullets.forEach((b) => { b.y -= 7; });
      s.enemies.forEach((e) => { e.y += e.speed; });

      for (const e of s.enemies) {
        for (const b of s.bullets) {
          if (Math.hypot(e.x - b.x, e.y - b.y) < e.r + 5) {
            e.y = H + 99;
            b.y = -99;
            s.score += 10;
            setScore(s.score);
            setBest((prev) => {
              if (s.score > prev) { saveBest('space_best', s.score); return s.score; }
              return prev;
            });
          }
        }
        if (Math.hypot(e.x - s.shipX, e.y - (H - 36)) < e.r + 14) {
          render();
          setStatus('over');
          return;
        }
      }
      s.bullets = s.bullets.filter((b) => b.y > -20);
      s.enemies = s.enemies.filter((e) => e.y < H + 30);
      render();
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current !== null) cancelAnimationFrame(rafRef.current); };
  }, [status, render]);

  const moveShip = (clientX: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    stRef.current.shipX = Math.max(20, Math.min(W - 20, ((clientX - rect.left) / rect.width) * W));
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="w-[340px] flex items-center justify-between text-xs sm:text-sm font-mono">
        <span>{isUr ? 'اسکور: ' : 'Score: '}<strong className="text-rose-400">{score}</strong></span>
        <span className="inline-flex items-center gap-1 text-amber-500"><Trophy className="w-3.5 h-3.5" />{best}</span>
      </div>
      <div
        className="relative rounded-2xl overflow-hidden border-2 border-slate-300 dark:border-slate-700 touch-none select-none"
        onMouseMove={(e) => moveShip(e.clientX)}
        onTouchMove={(e) => moveShip(e.touches[0].clientX)}
      >
        <canvas ref={canvasRef} width={W} height={H} className="block w-[320px] h-[368px] sm:w-[340px] sm:h-[390px]" />
        {status !== 'playing' && (
          <div className="absolute inset-0 bg-[#060918]/75 flex flex-col items-center justify-center gap-3 text-white p-4 text-center">
            <div className="text-lg font-bold">{status === 'over' ? (isUr ? `گیم ختم · ${score}` : `Ship Destroyed · ${score}`) : isUr ? 'اسپیس شوٹر' : 'Space Shooter'}</div>
            <button type="button" onClick={start} className="px-5 py-2.5 rounded-xl bg-rose-600 text-white text-sm font-bold cursor-pointer inline-flex items-center gap-2">
              <Play className="w-4 h-4" />
              <span>{isUr ? 'شروع کریں' : 'Launch'}</span>
            </button>
          </div>
        )}
      </div>
      <p className="text-[11px] text-slate-500">{isUr ? 'جہاز کو انگلی یا ماؤس سے دائیں بائیں گھمائیں' : 'Drag finger or mouse to dodge & auto-fire'}</p>
    </div>
  );
};

/* =========================================================================
   WHACK-A-MOLE (30-Second Reflex Tap Game)
   ========================================================================= */
export const WhackAMoleGame: React.FC<{ isUr: boolean }> = ({ isUr }) => {
  const [activeIdx, setActiveIdx] = useState<number>(-1);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(30);
  const [best, setBest] = useState(() => loadBest('mole_best', 0));
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const pop = window.setInterval(() => {
      setActiveIdx(Math.floor(Math.random() * 9));
    }, 620);
    const timer = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          setPlaying(false);
          setActiveIdx(-1);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => {
      window.clearInterval(pop);
      window.clearInterval(timer);
    };
  }, [playing]);

  const start = () => {
    setScore(0);
    setTimeLeft(30);
    setPlaying(true);
    setActiveIdx(Math.floor(Math.random() * 9));
  };

  const whack = (idx: number) => {
    if (!playing || idx !== activeIdx) return;
    setActiveIdx(-1);
    setScore((prev) => {
      const next = prev + 1;
      setBest((b) => {
        if (next > b) { saveBest('mole_best', next); return next; }
        return b;
      });
      return next;
    });
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-[300px] flex items-center justify-between text-xs sm:text-sm font-mono">
        <span>{isUr ? 'اسکور: ' : 'Score: '}<strong className="text-emerald-500">{score}</strong></span>
        <span className="text-sky-500 font-bold">{timeLeft}s</span>
        <span className="inline-flex items-center gap-1 text-amber-500"><Trophy className="w-3.5 h-3.5" />{best}</span>
      </div>
      <div className="grid grid-cols-3 gap-3 w-[290px] sm:w-[320px]">
        {Array.from({ length: 9 }).map((_, idx) => {
          const isUp = idx === activeIdx;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => whack(idx)}
              className={`h-22 rounded-2xl border-2 flex items-center justify-center text-3xl transition-all cursor-pointer active:scale-90 ${
                isUp
                  ? 'border-amber-400 bg-amber-500/25 shadow-lg scale-105'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#090E23]'
              }`}
            >
              {isUp ? '🐹' : '🕳️'}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        onClick={start}
        className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
      >
        <RotateCcw className="w-4 h-4" />
        <span>{playing ? (isUr ? 'دوبارہ شروع' : 'Restart') : isUr ? '30 سیکنڈ گیم شروع' : 'Start 30s Round'}</span>
      </button>
    </div>
  );
};
