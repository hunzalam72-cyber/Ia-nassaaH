import React, { useEffect, useRef, useState } from 'react';
import {
  Bomb,
  Coins,
  Crown,
  Diamond,
  Flame,
  Gem,
  Play,
  Rocket,
  RotateCcw,
  Sparkles,
  Star,
  Trophy,
} from 'lucide-react';

interface FreeCoinProps {
  isUr: boolean;
  coins: number;
  realBalanceMode?: boolean;
  onDeltaCoins: (delta: number, note?: string) => void;
  onServerSpin788?: (bet: number) => Promise<{
    reels: [number, number, number];
    outcome: 'jackpot' | 'pair' | 'loss';
    payout: number;
    capped?: boolean;
  } | null>;
  onServerSpinWheel?: () => Promise<{ sliceIndex: number; prize: number } | null>;
}

/* =========================================================================
   1. 788 STAR ARCADE (Brand-new Original 788-Themed Free Virtual Reel Game)
   ========================================================================= */
const STAR788_SYMBOLS = [
  { id: '788', label: '788', tone: 'text-amber-300 bg-amber-500/20 border-amber-400/50', mult: 10 },
  { id: 'crown', label: '👑', tone: 'text-yellow-300 bg-yellow-500/15 border-yellow-400/40', mult: 6 },
  { id: 'diamond', label: '💎', tone: 'text-cyan-300 bg-cyan-500/15 border-cyan-400/40', mult: 5 },
  { id: 'star', label: '⭐', tone: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/40', mult: 4 },
  { id: 'rocket', label: '🚀', tone: 'text-violet-300 bg-violet-500/15 border-violet-400/40', mult: 3 },
  { id: 'flame', label: '🔥', tone: 'text-rose-300 bg-rose-500/15 border-rose-400/40', mult: 2 },
];

export const Star788ArcadeGame: React.FC<FreeCoinProps> = ({
  isUr,
  coins,
  realBalanceMode,
  onDeltaCoins,
  onServerSpin788,
}) => {
  const [bet, setBet] = useState(realBalanceMode ? 25 : 50);
  const [reels, setReels] = useState<[number, number, number]>([0, 2, 0]);
  const [spinning, setSpinning] = useState(false);
  const [message, setMessage] = useState<string>(
    realBalanceMode
      ? isUr
        ? 'اسپن کریں — جیت پر بیلنس بڑھے گا، ہار پر کٹے گا!'
        : 'Spin — wins add & losses deduct from your account balance!'
      : isUr
        ? 'مفت ورچوئل پوائنٹس کے ساتھ اسپن کریں!'
        : 'Spin with free virtual points!'
  );
  const [streak, setStreak] = useState(0);

  const spin = async () => {
    if (spinning) return;
    if (coins < bet) {
      setMessage(
        realBalanceMode
          ? isUr
            ? `بیلنس ناکافی ہے (${coins}) — چھوٹی شرط چنیں۔`
            : `Insufficient balance (${coins}) — pick a smaller stake.`
          : isUr
            ? 'اوپر سے "+500 مفت" بٹن دبا کر پوائنٹس بھریں!'
            : 'Tap "+500 Free" above to refill fun points!'
      );
      return;
    }

    setSpinning(true);
    setMessage(isUr ? 'گھوم رہا ہے...' : 'Spinning...');

    let serverResult: {
      reels: [number, number, number];
      outcome: 'jackpot' | 'pair' | 'loss';
      payout: number;
      capped?: boolean;
    } | null = null;

    if (realBalanceMode && onServerSpin788) {
      serverResult = await onServerSpin788(bet);
      if (!serverResult) {
        setSpinning(false);
        setMessage(isUr ? 'اسپن مکمل نہیں ہو سکا۔ بیلنس چیک کریں۔' : 'Spin could not complete — check your balance.');
        return;
      }
    } else {
      onDeltaCoins(-bet, `788 Spin (${bet})`);
    }

    let ticks = 0;
    const anim = window.setInterval(() => {
      ticks += 1;
      setReels([
        Math.floor(Math.random() * STAR788_SYMBOLS.length),
        Math.floor(Math.random() * STAR788_SYMBOLS.length),
        Math.floor(Math.random() * STAR788_SYMBOLS.length),
      ]);
      if (ticks >= 10) {
        window.clearInterval(anim);
        const r: [number, number, number] = serverResult
          ? serverResult.reels
          : [
              Math.floor(Math.random() * STAR788_SYMBOLS.length),
              Math.floor(Math.random() * STAR788_SYMBOLS.length),
              Math.floor(Math.random() * STAR788_SYMBOLS.length),
            ];
        setReels(r);
        setSpinning(false);

        if (serverResult) {
          if (serverResult.outcome === 'jackpot') {
            setStreak((s) => s + 1);
            setMessage(
              isUr
                ? `جیک پاٹ! +${serverResult.payout} آپ کے بیلنس میں شامل!`
                : `JACKPOT! +${serverResult.payout} added to your balance!`
            );
          } else if (serverResult.outcome === 'pair') {
            setStreak((s) => s + 1);
            setMessage(
              isUr
                ? `2 میچ! +${serverResult.payout} بیلنس میں شامل!`
                : `Pair Match! +${serverResult.payout} added to your balance!`
            );
          } else {
            setStreak(0);
            setMessage(isUr ? `ہار گئے (−${bet} کٹ گئے)` : `No match (−${bet} deducted)`);
          }
          return;
        }

        if (r[0] === r[1] && r[1] === r[2]) {
          const sym = STAR788_SYMBOLS[r[0]];
          const win = bet * sym.mult;
          onDeltaCoins(win, `788 Jackpot +${win}`);
          setStreak((s) => s + 1);
          setMessage(
            isUr
              ? `جیک پاٹ! 3× ${sym.label} · +${win} پوائنٹس!`
              : `JACKPOT! 3× ${sym.label} · +${win} Points!`
          );
        } else if (r[0] === r[1] || r[1] === r[2] || r[0] === r[2]) {
          const win = Math.round(bet * 1.5);
          onDeltaCoins(win, `788 Pair +${win}`);
          setStreak((s) => s + 1);
          setMessage(
            isUr ? `2 میچ! +${win} پوائنٹس!` : `Pair Match! +${win} Points!`
          );
        } else {
          setStreak(0);
          setMessage(isUr ? 'دوبارہ کوشش کریں!' : 'Try again — good luck!');
        }
      }
    }, 70);
  };

  const stakeChoices = realBalanceMode ? [10, 25, 50, 100] : [25, 50, 100, 200];

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-full max-w-md rounded-3xl p-5 bg-gradient-to-b from-[#171236] via-[#0E1330] to-[#081024] border-2 border-amber-500/40 shadow-xl space-y-5 text-center">
        <div className="flex items-center justify-between text-xs font-mono">
          <span className="inline-flex items-center gap-1.5 text-amber-300 font-bold">
            <Crown className="w-4 h-4" />
            <span>788 STAR ARCADE</span>
          </span>
          <span className="text-emerald-400">
            {isUr ? `اسٹریک: ${streak}` : `Streak: ${streak}`}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {reels.map((symIdx, i) => {
            const sym = STAR788_SYMBOLS[symIdx];
            return (
              <div
                key={i}
                className={`h-24 rounded-2xl border-2 flex items-center justify-center font-extrabold text-3xl sm:text-4xl transition-transform ${sym.tone} ${
                  spinning ? 'scale-95 animate-pulse' : 'scale-100'
                }`}
              >
                {sym.label}
              </div>
            );
          })}
        </div>

        <div className="text-xs sm:text-sm font-semibold text-amber-200 min-h-[22px]">{message}</div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          {stakeChoices.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setBet(v)}
              className={`px-3 py-1 rounded-lg text-xs font-mono font-bold border cursor-pointer ${
                bet === v
                  ? 'border-amber-400 bg-amber-500 text-slate-950'
                  : 'border-slate-700 text-slate-300 hover:border-amber-400'
              }`}
            >
              {v}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={spinning}
          onClick={spin}
          className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 disabled:opacity-60 text-slate-950 font-extrabold text-sm cursor-pointer inline-flex items-center justify-center gap-2"
        >
          <Sparkles className="w-4 h-4" />
          <span>{spinning ? (isUr ? 'گھوم رہا ہے...' : 'Spinning...') : isUr ? `اسپن کریں (${bet} پوائنٹس)` : `SPIN (${bet} pts)`}</span>
        </button>

        <div className="text-[11px] text-slate-400">
          {isUr
            ? 'صرف تفریح کے لیے مفت ورچوئل پوائنٹس — کوئی اصلی پیسہ یا جوا نہیں۔'
            : 'Free virtual entertainment points only · No real money or deposits.'}
        </div>
      </div>
    </div>
  );
};

/* =========================================================================
   2. SKY ROCKET TIMING (Free Virtual Multiplier Timing Game)
   ========================================================================= */
export const RocketTimingGame: React.FC<FreeCoinProps> = ({ isUr, coins, onDeltaCoins }) => {
  const [stake, setStake] = useState(50);
  const [mult, setMult] = useState(1.0);
  const [state, setState] = useState<'ready' | 'flying' | 'cashed' | 'crashed'>('ready');
  const [msg, setMsg] = useState('');
  const crashAtRef = useRef(2.0);
  const timerRef = useRef<number | null>(null);

  const stop = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => stop, []);

  const launch = () => {
    if (coins < stake) {
      setMsg(isUr ? 'اوپر "+500 مفت" دبا کر پوائنٹس حاصل کریں!' : 'Tap "+500 Free" to refill fun points!');
      return;
    }
    onDeltaCoins(-stake);
    // Fun arcade crash target
    crashAtRef.current = Number((1.15 + Math.pow(Math.random(), 1.8) * 6.5).toFixed(2));
    setMult(1.0);
    setMsg('');
    setState('flying');
    timerRef.current = window.setInterval(() => {
      setMult((prev) => {
        const next = Number((prev + 0.04 + prev * 0.015).toFixed(2));
        if (next >= crashAtRef.current) {
          stop();
          setState('crashed');
          setMsg(isUr ? `راکٹ پھٹ گیا ${crashAtRef.current.toFixed(2)}x پر!` : `Burst at ${crashAtRef.current.toFixed(2)}x!`);
          return crashAtRef.current;
        }
        return next;
      });
    }, 65);
  };

  const collect = () => {
    if (state !== 'flying') return;
    stop();
    const reward = Math.round(stake * mult);
    onDeltaCoins(reward);
    setState('cashed');
    setMsg(isUr ? `شاندار! +${reward} پوائنٹس جمع (${mult.toFixed(2)}x)` : `Collected +${reward} pts at ${mult.toFixed(2)}x!`);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-full max-w-sm rounded-3xl p-6 bg-gradient-to-b from-[#0A1332] to-[#060918] border-2 border-indigo-500/40 text-center space-y-5">
        <div className="flex items-center justify-center gap-2 text-xs font-mono text-indigo-300">
          <Rocket className={`w-5 h-5 ${state === 'flying' ? 'text-emerald-400 animate-bounce' : state === 'crashed' ? 'text-rose-500' : 'text-amber-400'}`} />
          <span>{isUr ? 'راکٹ ٹائمنگ گیم' : 'ROCKET TIMING'}</span>
        </div>

        <div
          className={`text-5xl font-extrabold font-mono tabular-nums ${
            state === 'crashed' ? 'text-rose-500' : state === 'cashed' ? 'text-emerald-400' : 'text-white'
          }`}
        >
          {mult.toFixed(2)}x
        </div>

        {msg && <div className="text-xs font-semibold text-amber-300">{msg}</div>}

        <div className="flex justify-center gap-2">
          {[25, 50, 100].map((v) => (
            <button
              key={v}
              type="button"
              disabled={state === 'flying'}
              onClick={() => setStake(v)}
              className={`px-3 py-1 rounded-lg text-xs font-mono border cursor-pointer disabled:opacity-50 ${
                stake === v ? 'border-indigo-400 bg-indigo-600 text-white' : 'border-slate-700 text-slate-300'
              }`}
            >
              {v}
            </button>
          ))}
        </div>

        {state === 'flying' ? (
          <button
            type="button"
            onClick={collect}
            className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm cursor-pointer"
          >
            {isUr ? `جمع کریں (+${Math.round(stake * mult)})` : `COLLECT (+${Math.round(stake * mult)} pts)`}
          </button>
        ) : (
          <button
            type="button"
            onClick={launch}
            className="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-sm cursor-pointer inline-flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4" />
            <span>{isUr ? `اڑائیں (${stake} پوائنٹس)` : `LAUNCH (${stake} pts)`}</span>
          </button>
        )}
        <div className="text-[11px] text-slate-400">
          {isUr ? 'صرف مفت ورچوئل پوائنٹس' : 'Free virtual points only · Zero real money'}
        </div>
      </div>
    </div>
  );
};

/* =========================================================================
   3. LUCKY SPIN WHEEL (Free Animated Bonus Wheel)
   ========================================================================= */
const WHEEL_SLICES = [
  { label: '+50', val: 50, color: '#0EA5E9' },
  { label: '+100', val: 100, color: '#10B981' },
  { label: '+25', val: 25, color: '#6366F1' },
  { label: '+250', val: 250, color: '#F59E0B' },
  { label: '+10', val: 10, color: '#F43F5E' },
  { label: '+150', val: 150, color: '#8B5CF6' },
  { label: '+75', val: 75, color: '#14B8A6' },
  { label: '+500', val: 500, color: '#EAB308' },
];

const REAL_WHEEL_SLICES = [
  { label: '0', val: 0, color: '#475569' },
  { label: '+20', val: 20, color: '#0EA5E9' },
  { label: '+40', val: 40, color: '#10B981' },
  { label: '+10', val: 10, color: '#6366F1' },
  { label: '+80', val: 80, color: '#F59E0B' },
  { label: '0', val: 0, color: '#475569' },
  { label: '+120', val: 120, color: '#8B5CF6' },
  { label: '+25', val: 25, color: '#14B8A6' },
];

export const LuckyWheelGame: React.FC<FreeCoinProps> = ({
  isUr,
  coins,
  realBalanceMode,
  onDeltaCoins,
  onServerSpinWheel,
}) => {
  const slices = realBalanceMode ? REAL_WHEEL_SLICES : WHEEL_SLICES;
  const [angle, setAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<string>(
    realBalanceMode
      ? isUr
        ? '20 کریڈٹ پر اسپن — انعام سیدھا بیلنس میں!'
        : '20 credits per spin — prize goes straight to your balance!'
      : isUr
        ? 'اسپن کریں اور مفت پوائنٹس جیتیں!'
        : 'Spin for free bonus points!'
  );

  const spin = async () => {
    if (spinning) return;
    if (realBalanceMode && coins < 20) {
      setResult(isUr ? `بیلنس ناکافی ہے (${coins})` : `Need at least 20 credits (you have ${coins}).`);
      return;
    }
    setSpinning(true);

    let serverSpin: { sliceIndex: number; prize: number } | null = null;
    if (realBalanceMode && onServerSpinWheel) {
      serverSpin = await onServerSpinWheel();
      if (!serverSpin) {
        setSpinning(false);
        setResult(isUr ? 'اسپن مکمل نہیں ہو سکا۔' : 'Could not complete spin.');
        return;
      }
    }

    const sliceIdx = serverSpin ? serverSpin.sliceIndex : Math.floor(Math.random() * slices.length);
    const sliceAngle = 360 / slices.length;
    const target = angle + 360 * 5 + (360 - sliceIdx * sliceAngle - sliceAngle / 2);
    setAngle(target);

    window.setTimeout(() => {
      if (serverSpin) {
        setResult(
          serverSpin.prize > 0
            ? isUr
              ? `مبارک! +${serverSpin.prize} بیلنس میں شامل!`
              : `Won +${serverSpin.prize} added to your balance!`
            : isUr
              ? 'اس بار 0 نکلا (−20 کٹ گئے)'
              : 'Landed on 0 (−20 deducted)'
        );
      } else {
        const prize = slices[sliceIdx];
        onDeltaCoins(prize.val, `Wheel +${prize.val}`);
        setResult(isUr ? `مبارک! آپ کو ${prize.label} پوائنٹس ملے!` : `Won ${prize.label} points!`);
      }
      setSpinning(false);
    }, 3100);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center">
        <div className="absolute -top-2 z-10 w-0 h-0 border-l-[12px] border-r-[12px] border-t-[20px] border-l-transparent border-r-transparent border-t-amber-400" />
        <div
          className="w-full h-full rounded-full border-4 border-amber-400 shadow-xl overflow-hidden transition-transform duration-[3000ms] ease-out"
          style={{
            transform: `rotate(${angle}deg)`,
            background: `conic-gradient(${slices.map(
              (s, i) => `${s.color} ${i * 45}deg ${(i + 1) * 45}deg`
            ).join(',')})`,
          }}
        >
          {slices.map((s, i) => (
            <div
              key={`${s.label}-${i}`}
              className="absolute inset-0 flex justify-center pt-5 font-mono font-extrabold text-xs sm:text-sm text-white drop-shadow"
              style={{ transform: `rotate(${i * 45 + 22.5}deg)` }}
            >
              <span>{s.label}</span>
            </div>
          ))}
        </div>
        <div className="absolute w-14 h-14 rounded-full bg-[#0D132D] border-4 border-amber-400 flex items-center justify-center text-amber-400 font-bold text-xs">
          788
        </div>
      </div>

      <div className="text-sm font-semibold text-amber-400">{result}</div>

      <button
        type="button"
        disabled={spinning}
        onClick={spin}
        className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-extrabold text-sm cursor-pointer inline-flex items-center gap-2"
      >
        <Star className="w-4 h-4" />
        <span>
          {spinning
            ? isUr
              ? 'گھوم رہا ہے...'
              : 'Spinning...'
            : realBalanceMode
              ? isUr
                ? 'اسپن کریں (20 کریڈٹ)'
                : 'SPIN (20 Credits)'
              : isUr
                ? 'مفت اسپن'
                : 'FREE SPIN'}
        </span>
      </button>
    </div>
  );
};

/* =========================================================================
   4. MINES QUEST (5x5 Gems vs Bombs Free Puzzle)
   ========================================================================= */
export const MinesQuestGame: React.FC<FreeCoinProps> = ({ isUr, coins, onDeltaCoins }) => {
  const SIZE = 25;
  const BOMB_COUNT = 5;
  const [stake] = useState(50);
  const [bombs, setBombs] = useState<Set<number>>(new Set());
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [active, setActive] = useState(false);
  const [hitBomb, setHitBomb] = useState<number | null>(null);
  const [msg, setMsg] = useState(isUr ? 'شروع کریں اور ہیرے تلاش کریں!' : 'Start & uncover safe gems!');

  const gemsFound = [...revealed].filter((i) => !bombs.has(i)).length;
  const currentMult = Number((1 + gemsFound * 0.35).toFixed(2));

  const start = () => {
    if (coins < stake) {
      setMsg(isUr ? 'اوپر "+500 مفت" دبا کر پوائنٹس بھریں!' : 'Tap "+500 Free" to refill points!');
      return;
    }
    onDeltaCoins(-stake);
    const nextBombs = new Set<number>();
    while (nextBombs.size < BOMB_COUNT) nextBombs.add(Math.floor(Math.random() * SIZE));
    setBombs(nextBombs);
    setRevealed(new Set());
    setHitBomb(null);
    setActive(true);
    setMsg(isUr ? '5 بم چھپے ہیں — محفوظ ہیرے چنیں!' : '5 bombs hidden — pick safe gems!');
  };

  const pick = (idx: number) => {
    if (!active || revealed.has(idx)) return;
    const nextRev = new Set(revealed);
    nextRev.add(idx);
    setRevealed(nextRev);
    if (bombs.has(idx)) {
      setHitBomb(idx);
      setActive(false);
      setMsg(isUr ? 'بم مل گیا! دوبارہ کوشش کریں۔' : 'Boom! Hit a bomb — try again.');
    }
  };

  const cashout = () => {
    if (!active || gemsFound === 0) return;
    const reward = Math.round(stake * currentMult);
    onDeltaCoins(reward);
    setActive(false);
    setMsg(isUr ? `شاندار! +${reward} پوائنٹس محفوظ کر لیے!` : `Collected +${reward} pts!`);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex items-center gap-4 text-xs sm:text-sm font-mono">
        <span className="inline-flex items-center gap-1 text-cyan-400">
          <Gem className="w-4 h-4" />
          <span>{gemsFound}</span>
        </span>
        <span className="text-emerald-400 font-bold">{currentMult.toFixed(2)}x</span>
        <span className="text-rose-400 inline-flex items-center gap-1">
          <Bomb className="w-3.5 h-3.5" />
          <span>{BOMB_COUNT}</span>
        </span>
      </div>

      <div className="grid grid-cols-5 gap-2 w-[290px] sm:w-[320px]">
        {Array.from({ length: SIZE }).map((_, idx) => {
          const isRev = revealed.has(idx);
          const showAll = !active && hitBomb !== null;
          const isBomb = bombs.has(idx);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => pick(idx)}
              className={`h-13 sm:h-14 rounded-xl border flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
                isRev && isBomb
                  ? 'border-rose-500 bg-rose-500/25 text-rose-400'
                  : isRev || (showAll && !isBomb)
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                    : showAll && isBomb
                      ? 'border-rose-500/50 bg-rose-500/10 text-rose-400/70'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-[#090E23] hover:border-indigo-400'
              }`}
            >
              {isRev || showAll ? (
                isBomb ? <Bomb className="w-5 h-5" /> : <Diamond className="w-5 h-5" />
              ) : (
                <Flame className="w-3.5 h-3.5 opacity-20" />
              )}
            </button>
          );
        })}
      </div>

      <div className="text-xs font-semibold text-amber-300">{msg}</div>

      <div className="flex gap-2">
        {active ? (
          <button
            type="button"
            disabled={gemsFound === 0}
            onClick={cashout}
            className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-xs cursor-pointer"
          >
            {isUr ? `جمع کریں (+${Math.round(stake * currentMult)})` : `COLLECT (+${Math.round(stake * currentMult)} pts)`}
          </button>
        ) : (
          <button
            type="button"
            onClick={start}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs cursor-pointer inline-flex items-center gap-1.5"
          >
            <Coins className="w-3.5 h-3.5" />
            <span>{isUr ? `نیا راؤنڈ (${stake} پوائنٹس)` : `Play (${stake} pts)`}</span>
          </button>
        )}
      </div>
    </div>
  );
};

/* =========================================================================
   5. COLOR TAP REFLEX (Fast Stroop Brain Challenge)
   ========================================================================= */
const COLOR_SET = [
  { id: 'red', en: 'RED', ur: 'سرخ', hex: '#EF4444' },
  { id: 'blue', en: 'BLUE', ur: 'نیلا', hex: '#3B82F6' },
  { id: 'green', en: 'GREEN', ur: 'سبز', hex: '#10B981' },
  { id: 'amber', en: 'YELLOW', ur: 'پیلا', hex: '#F59E0B' },
];

export const ColorReflexGame: React.FC<{ isUr: boolean }> = ({ isUr }) => {
  const [wordIdx, setWordIdx] = useState(0);
  const [inkIdx, setInkIdx] = useState(1);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => {
    try { return Number(localStorage.getItem('hassan_arcade_v1_color_best') || 0); } catch { return 0; }
  });
  const [timeLeft, setTimeLeft] = useState(25);
  const [playing, setPlaying] = useState(false);

  const nextRound = () => {
    setWordIdx(Math.floor(Math.random() * COLOR_SET.length));
    setInkIdx(Math.floor(Math.random() * COLOR_SET.length));
  };

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) { setPlaying(false); return 0; }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [playing]);

  const start = () => {
    setScore(0);
    setTimeLeft(25);
    setPlaying(true);
    nextRound();
  };

  const pick = (idx: number) => {
    if (!playing) return;
    if (idx === inkIdx) {
      setScore((s) => {
        const ns = s + 1;
        setBest((b) => {
          if (ns > b) {
            try { localStorage.setItem('hassan_arcade_v1_color_best', String(ns)); } catch { /* ignore */ }
            return ns;
          }
          return b;
        });
        return ns;
      });
      nextRound();
    } else {
      setPlaying(false);
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="w-[300px] flex items-center justify-between text-xs sm:text-sm font-mono">
        <span>{isUr ? 'اسکور: ' : 'Score: '}<strong className="text-emerald-500">{score}</strong></span>
        <span className="font-bold text-indigo-400">{timeLeft}s</span>
        <span className="inline-flex items-center gap-1 text-amber-500"><Trophy className="w-3.5 h-3.5" />{best}</span>
      </div>

      <div className="w-full max-w-xs py-8 rounded-2xl bg-slate-900 border border-slate-700 text-center">
        <div className="text-[11px] text-slate-400 mb-2">
          {isUr ? 'لفظ کے رنگ (Ink Color) کو منتخب کریں!' : 'Tap the INK COLOR (not the word)!'}
        </div>
        <div className="text-4xl font-extrabold" style={{ color: COLOR_SET[inkIdx].hex }}>
          {isUr ? COLOR_SET[wordIdx].ur : COLOR_SET[wordIdx].en}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 w-full max-w-xs">
        {COLOR_SET.map((c, idx) => (
          <button
            key={c.id}
            type="button"
            onClick={() => pick(idx)}
            className="py-3 rounded-xl font-bold text-sm text-white cursor-pointer active:scale-95"
            style={{ backgroundColor: c.hex }}
          >
            {isUr ? c.ur : c.en}
          </button>
        ))}
      </div>

      {!playing && (
        <button
          type="button"
          onClick={start}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs sm:text-sm font-bold cursor-pointer inline-flex items-center gap-2"
        >
          <RotateCcw className="w-4 h-4" />
          <span>{isUr ? 'چیلنج شروع کریں' : 'Start Challenge'}</span>
        </button>
      )}
    </div>
  );
};
