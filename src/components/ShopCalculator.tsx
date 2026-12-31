import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Calculator, Check, Copy, Delete, FlaskConical, Printer, RotateCcw, SunMedium, Trash2, Volume2, VolumeX } from 'lucide-react';
import { ScientificCalculator } from './ScientificCalculator';
import type { Language } from '../types/hassan';

interface ShopCalculatorProps {
  language: Language;
}

interface TapeEntry {
  id: number;
  expression: string;
  result: string;
  tag?: string;
  time: string;
}

interface HistoryStep {
  label: string;
  value: string;
}

const MAX_DIGITS = 12;

function cleanFloat(n: number): number {
  if (!Number.isFinite(n)) return NaN;
  const rounded = Number(n.toPrecision(12));
  return Math.abs(rounded) < 1e-12 ? 0 : rounded;
}

function formatNumber(raw: string, useGrouping: boolean): string {
  if (!raw || raw === 'E' || raw === 'Error') return raw || '0';
  if (raw === '-') return '-';
  const isNeg = raw.startsWith('-');
  const unsigned = isNeg ? raw.slice(1) : raw;
  const [intPart, decPart] = unsigned.split('.');
  const formattedInt = useGrouping
    ? (intPart || '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    : intPart || '0';
  const body = decPart !== undefined ? `${formattedInt}.${decPart}` : formattedInt;
  return isNeg ? `-${body}` : body;
}

function toDisplayString(n: number): string {
  if (!Number.isFinite(n)) return 'E';
  const cleaned = cleanFloat(n);
  const str = cleaned.toString();
  if (str.length <= MAX_DIGITS + (str.startsWith('-') ? 1 : 0) && !str.includes('e')) {
    return str;
  }
  const fixed = Number(cleaned.toPrecision(10));
  if (Math.abs(fixed) >= 1e12 || (Math.abs(fixed) > 0 && Math.abs(fixed) < 1e-9)) {
    return fixed.toExponential(5).replace(/\.?0+e/, 'e');
  }
  return String(fixed).slice(0, MAX_DIGITS + (fixed < 0 ? 1 : 0));
}

function nowTimeLabel(): string {
  try {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const ShopCalculator: React.FC<ShopCalculatorProps> = ({ language }) => {
  const isUr = language === 'ur';
  const [calcMode, setCalcMode] = useState<'shop' | 'scientific'>('scientific');

  const [display, setDisplay] = useState<string>('0');
  const [accumulator, setAccumulator] = useState<number | null>(null);
  const [pendingOp, setPendingOp] = useState<string | null>(null);
  const [waitingNext, setWaitingNext] = useState<boolean>(false);
  const [errorState, setErrorState] = useState<boolean>(false);
  const [poweredOn, setPoweredOn] = useState<boolean>(true);
  const [backlightOn, setBacklightOn] = useState<boolean>(false);
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [useGrouping, setUseGrouping] = useState<boolean>(true);

  const [memory, setMemory] = useState<number>(0);
  const [mrcArmed, setMrcArmed] = useState<boolean>(false);
  const [grandTotal, setGrandTotal] = useState<number>(0);
  const [taxRate, setTaxRate] = useState<number>(18);
  const [editingTaxRate, setEditingTaxRate] = useState<boolean>(false);
  const [taxIndicator, setTaxIndicator] = useState<'TAX+' | 'TAX-' | null>(null);
  const [muBase, setMuBase] = useState<number | null>(null);

  const [steps, setSteps] = useState<HistoryStep[]>([]);
  const [checkIndex, setCheckIndex] = useState<number | null>(null);
  const [correctMode, setCorrectMode] = useState<boolean>(false);
  const [replaying, setReplaying] = useState<boolean>(false);

  const [tape, setTape] = useState<TapeEntry[]>([]);
  const [copiedTape, setCopiedTape] = useState<boolean>(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const replayTimerRef = useRef<number | null>(null);
  const nextTapeIdRef = useRef<number>(1);
  const lastOpRef = useRef<{ op: string; operand: number } | null>(null);

  const playClick = useCallback(
    (kind: 'num' | 'op' | 'eq' | 'clear' = 'num') => {
      if (!soundOn) return;
      try {
        const AudioCtx =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = kind === 'eq' ? 'triangle' : 'square';
        osc.frequency.value = kind === 'clear' ? 520 : kind === 'eq' ? 880 : kind === 'op' ? 680 : 600;
        gain.gain.setValueAtTime(0.032, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.035);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.038);
      } catch {
        // Ignore audio errors on muted devices
      }
    },
    [soundOn]
  );

  const stopReplay = useCallback(() => {
    if (replayTimerRef.current !== null) {
      window.clearInterval(replayTimerRef.current);
      replayTimerRef.current = null;
    }
    setReplaying(false);
  }, []);

  useEffect(() => () => stopReplay(), [stopReplay]);

  const pushTape = useCallback((expression: string, result: string, tag?: string) => {
    const id = nextTapeIdRef.current++;
    setTape((prev) => [{ id, expression, result, tag, time: nowTimeLabel() }, ...prev].slice(0, 60));
  }, []);

  const currentNumber = useCallback((): number => {
    const parsed = parseFloat(display);
    return Number.isFinite(parsed) ? parsed : 0;
  }, [display]);

  const applyBinaryOp = (a: number, op: string, b: number): number => {
    switch (op) {
      case '+':
        return cleanFloat(a + b);
      case '-':
        return cleanFloat(a - b);
      case '×':
        return cleanFloat(a * b);
      case '÷':
        return b === 0 ? NaN : cleanFloat(a / b);
      default:
        return b;
    }
  };

  const handleAllClear = useCallback(() => {
    stopReplay();
    playClick('clear');
    setPoweredOn(true);
    setDisplay('0');
    setAccumulator(null);
    setPendingOp(null);
    setWaitingNext(false);
    setErrorState(false);
    setTaxIndicator(null);
    setEditingTaxRate(false);
    setMuBase(null);
    setMrcArmed(false);
    setCheckIndex(null);
    setCorrectMode(false);
    lastOpRef.current = null;
  }, [playClick, stopReplay]);

  const handleClearEntry = useCallback(() => {
    stopReplay();
    playClick('clear');
    if (!poweredOn) {
      setPoweredOn(true);
      return;
    }
    if (errorState) {
      handleAllClear();
      return;
    }
    setDisplay('0');
    setTaxIndicator(null);
    setWaitingNext(false);
    setMrcArmed(false);
  }, [errorState, handleAllClear, playClick, poweredOn, stopReplay]);

  const handleDigit = useCallback(
    (d: string) => {
      if (!poweredOn) return;
      stopReplay();
      playClick('num');
      setMrcArmed(false);
      setTaxIndicator(null);
      if (errorState) {
        setErrorState(false);
        setDisplay(d === '00' ? '0' : d);
        setWaitingNext(false);
        return;
      }

      if (waitingNext || display === '0') {
        if (d === '00' || d === '0') {
          setDisplay('0');
        } else {
          setDisplay(d);
        }
        setWaitingNext(false);
        return;
      }

      const rawDigits = display.replace(/[^0-9]/g, '');
      if (rawDigits.length >= MAX_DIGITS) return;
      const room = MAX_DIGITS - rawDigits.length;
      const append = d.slice(0, room);
      setDisplay(display + append);
    },
    [display, errorState, playClick, poweredOn, stopReplay, waitingNext]
  );

  const handleDot = useCallback(() => {
    if (!poweredOn || errorState) return;
    stopReplay();
    playClick('num');
    setMrcArmed(false);
    setTaxIndicator(null);
    if (waitingNext) {
      setDisplay('0.');
      setWaitingNext(false);
      return;
    }
    if (!display.includes('.')) {
      setDisplay(display + '.');
    }
  }, [display, errorState, playClick, poweredOn, stopReplay, waitingNext]);

  const handleBackspace = useCallback(() => {
    if (!poweredOn || errorState) return;
    stopReplay();
    playClick('num');
    if (waitingNext) return;
    setDisplay((prev) => {
      if (prev.length <= 1 || (prev.length === 2 && prev.startsWith('-'))) return '0';
      return prev.slice(0, -1);
    });
  }, [errorState, playClick, poweredOn, stopReplay, waitingNext]);

  const handleToggleSign = useCallback(() => {
    if (!poweredOn || errorState) return;
    playClick('op');
    const val = currentNumber();
    if (val === 0) return;
    setDisplay(toDisplayString(-val));
  }, [currentNumber, errorState, playClick, poweredOn]);

  const handleSqrt = useCallback(() => {
    if (!poweredOn || errorState) return;
    playClick('op');
    const val = currentNumber();
    if (val < 0) {
      setDisplay('E');
      setErrorState(true);
      return;
    }
    const res = cleanFloat(Math.sqrt(val));
    const str = toDisplayString(res);
    setDisplay(str);
    setWaitingNext(true);
    pushTape(`√(${formatNumber(toDisplayString(val), useGrouping)})`, formatNumber(str, useGrouping), '√');
  }, [currentNumber, errorState, playClick, poweredOn, pushTape, useGrouping]);

  const handleOperator = useCallback(
    (op: string) => {
      if (!poweredOn || errorState) return;
      stopReplay();
      playClick('op');
      setMrcArmed(false);
      setTaxIndicator(null);
      setMuBase(null);
      setEditingTaxRate(false);

      const val = currentNumber();

      if (correctMode && checkIndex !== null && steps[checkIndex]) {
        const nextSteps = [...steps];
        nextSteps[checkIndex] = { label: `${op} ${formatNumber(toDisplayString(val), useGrouping)}`, value: toDisplayString(val) };
        setSteps(nextSteps);
        setCorrectMode(false);
      }

      if (accumulator !== null && pendingOp && !waitingNext) {
        const result = applyBinaryOp(accumulator, pendingOp, val);
        if (!Number.isFinite(result)) {
          setDisplay('E');
          setErrorState(true);
          setAccumulator(null);
          setPendingOp(null);
          return;
        }
        const resStr = toDisplayString(result);
        setSteps((prev) => [...prev.slice(-98), { label: `${pendingOp} ${formatNumber(toDisplayString(val), useGrouping)}`, value: resStr }]);
        setAccumulator(result);
        setDisplay(resStr);
      } else {
        setAccumulator(val);
        setSteps((prev) => [...prev.slice(-98), { label: `${formatNumber(toDisplayString(val), useGrouping)} ${op}`, value: toDisplayString(val) }]);
      }
      setPendingOp(op);
      setWaitingNext(true);
    },
    [accumulator, checkIndex, correctMode, currentNumber, errorState, pendingOp, playClick, poweredOn, steps, stopReplay, useGrouping, waitingNext]
  );

  const handlePercent = useCallback(() => {
    if (!poweredOn || errorState) return;
    playClick('op');
    const val = currentNumber();
    if (accumulator !== null && pendingOp) {
      let computed: number;
      if (pendingOp === '+' || pendingOp === '-') {
        const pct = cleanFloat((accumulator * val) / 100);
        computed = pendingOp === '+' ? cleanFloat(accumulator + pct) : cleanFloat(accumulator - pct);
        pushTape(
          `${formatNumber(toDisplayString(accumulator), useGrouping)} ${pendingOp} ${val}%`,
          formatNumber(toDisplayString(computed), useGrouping),
          '%'
        );
      } else if (pendingOp === '×') {
        computed = cleanFloat((accumulator * val) / 100);
        pushTape(
          `${formatNumber(toDisplayString(accumulator), useGrouping)} × ${val}%`,
          formatNumber(toDisplayString(computed), useGrouping),
          '%'
        );
      } else {
        computed = val === 0 ? NaN : cleanFloat((accumulator / val) * 100);
        pushTape(
          `${formatNumber(toDisplayString(accumulator), useGrouping)} ÷ ${val}%`,
          Number.isFinite(computed) ? formatNumber(toDisplayString(computed), useGrouping) : 'E',
          '%'
        );
      }
      if (!Number.isFinite(computed)) {
        setDisplay('E');
        setErrorState(true);
      } else {
        const str = toDisplayString(computed);
        setDisplay(str);
        setGrandTotal((gt) => cleanFloat(gt + computed));
      }
      setAccumulator(null);
      setPendingOp(null);
      setWaitingNext(true);
    } else {
      const str = toDisplayString(cleanFloat(val / 100));
      setDisplay(str);
      setWaitingNext(true);
    }
  }, [accumulator, currentNumber, errorState, pendingOp, playClick, poweredOn, pushTape, useGrouping]);

  const handleEquals = useCallback(() => {
    if (!poweredOn || errorState) return;
    stopReplay();
    playClick('eq');
    setMrcArmed(false);
    setTaxIndicator(null);

    if (editingTaxRate) {
      const nextRate = Math.max(0, Math.min(100, currentNumber()));
      setTaxRate(nextRate);
      setEditingTaxRate(false);
      setWaitingNext(true);
      pushTape(`TAX RATE SET`, `${nextRate}%`, 'RATE');
      return;
    }

    const val = currentNumber();

    // Real shopkeeper MU (Mark-Up) pricing formula: Price = Cost / (1 - Margin%/100)
    if (muBase !== null) {
      const denom = 1 - val / 100;
      if (denom <= 0) {
        setDisplay('E');
        setErrorState(true);
        setMuBase(null);
        return;
      }
      const price = cleanFloat(muBase / denom);
      const profit = cleanFloat(price - muBase);
      const str = toDisplayString(price);
      setDisplay(str);
      setGrandTotal((gt) => cleanFloat(gt + price));
      setMuBase(null);
      setWaitingNext(true);
      pushTape(
        `MU ${formatNumber(toDisplayString(muBase), useGrouping)} @ ${val}% (+${formatNumber(toDisplayString(profit), useGrouping)})`,
        formatNumber(str, useGrouping),
        'MU'
      );
      return;
    }

    let left = accumulator;
    let op = pendingOp;
    let right = val;

    if (left === null && op === null && lastOpRef.current) {
      left = val;
      op = lastOpRef.current.op;
      right = lastOpRef.current.operand;
    }

    if (left === null || op === null) {
      setGrandTotal((gt) => cleanFloat(gt + val));
      setWaitingNext(true);
      return;
    }

    const result = applyBinaryOp(left, op, right);
    if (!Number.isFinite(result)) {
      setDisplay('E');
      setErrorState(true);
      setAccumulator(null);
      setPendingOp(null);
      return;
    }

    const resStr = toDisplayString(result);
    lastOpRef.current = { op, operand: right };
    setDisplay(resStr);
    setGrandTotal((gt) => cleanFloat(gt + result));
    setSteps((prev) => [
      ...prev.slice(-98),
      {
        label: `${formatNumber(toDisplayString(left!), useGrouping)} ${op} ${formatNumber(toDisplayString(right), useGrouping)} =`,
        value: resStr,
      },
    ]);
    pushTape(
      `${formatNumber(toDisplayString(left), useGrouping)} ${op} ${formatNumber(toDisplayString(right), useGrouping)}`,
      formatNumber(resStr, useGrouping)
    );
    setAccumulator(null);
    setPendingOp(null);
    setWaitingNext(true);
    setCheckIndex(null);
  }, [
    accumulator,
    currentNumber,
    editingTaxRate,
    errorState,
    muBase,
    pendingOp,
    playClick,
    poweredOn,
    pushTape,
    stopReplay,
    useGrouping,
  ]);

  const handleMarkUp = useCallback(() => {
    if (!poweredOn || errorState) return;
    playClick('op');
    const val = currentNumber();
    if (accumulator !== null && pendingOp) {
      // Standard shopkeeper markup ratio: (A - B) / B * 100 or A / (1 - B/100)
      if (pendingOp === '÷' && val > 0 && val < 100) {
        const res = cleanFloat(accumulator / (1 - val / 100));
        const str = toDisplayString(res);
        setDisplay(str);
        pushTape(`MU ${formatNumber(toDisplayString(accumulator), useGrouping)} ÷ ${val}%`, formatNumber(str, useGrouping), 'MU');
        setAccumulator(null);
        setPendingOp(null);
        setWaitingNext(true);
        return;
      }
      if (pendingOp === '-' && val !== 0) {
        const res = cleanFloat(((accumulator - val) / val) * 100);
        const str = toDisplayString(res);
        setDisplay(str);
        pushTape(`MU% (${formatNumber(toDisplayString(accumulator), useGrouping)} - ${formatNumber(toDisplayString(val), useGrouping)})`, `${formatNumber(str, useGrouping)}%`, 'MU');
        setAccumulator(null);
        setPendingOp(null);
        setWaitingNext(true);
        return;
      }
    }
    setMuBase(val);
    setWaitingNext(true);
  }, [accumulator, currentNumber, errorState, pendingOp, playClick, poweredOn, pushTape, useGrouping]);

  const handleTax = useCallback(
    (mode: 'TAX+' | 'TAX-') => {
      if (!poweredOn || errorState) return;
      playClick('op');
      const val = currentNumber();
      const result = mode === 'TAX+'
        ? cleanFloat(val * (1 + taxRate / 100))
        : cleanFloat(val / (1 + taxRate / 100));
      const str = toDisplayString(result);
      const diff = cleanFloat(Math.abs(result - val));
      setDisplay(str);
      setTaxIndicator(mode);
      setWaitingNext(true);
      pushTape(
        `${mode} ${taxRate}% on ${formatNumber(toDisplayString(val), useGrouping)} (±${formatNumber(toDisplayString(diff), useGrouping)})`,
        formatNumber(str, useGrouping),
        mode
      );
    },
    [currentNumber, errorState, playClick, poweredOn, pushTape, taxRate, useGrouping]
  );

  const handleMemory = useCallback(
    (action: 'M+' | 'M-' | 'MRC') => {
      if (!poweredOn || errorState) return;
      playClick('op');
      const val = currentNumber();
      if (action === 'M+') {
        setMemory((m) => cleanFloat(m + val));
        setWaitingNext(true);
        setMrcArmed(false);
        pushTape(`M+ ${formatNumber(toDisplayString(val), useGrouping)}`, formatNumber(toDisplayString(cleanFloat(memory + val)), useGrouping), 'M+');
      } else if (action === 'M-') {
        setMemory((m) => cleanFloat(m - val));
        setWaitingNext(true);
        setMrcArmed(false);
        pushTape(`M- ${formatNumber(toDisplayString(val), useGrouping)}`, formatNumber(toDisplayString(cleanFloat(memory - val)), useGrouping), 'M-');
      } else {
        if (mrcArmed) {
          setMemory(0);
          setMrcArmed(false);
          pushTape('MEMORY CLEAR', '0', 'MC');
        } else {
          setDisplay(toDisplayString(memory));
          setWaitingNext(true);
          setMrcArmed(true);
        }
      }
    },
    [currentNumber, errorState, memory, mrcArmed, playClick, poweredOn, pushTape, useGrouping]
  );

  const handleGrandTotal = useCallback(() => {
    if (!poweredOn) return;
    playClick('eq');
    if (display === toDisplayString(grandTotal) && waitingNext) {
      setGrandTotal(0);
      setDisplay('0');
      pushTape('GT CLEAR', '0', 'GT');
    } else {
      setDisplay(toDisplayString(grandTotal));
      setWaitingNext(true);
      pushTape('GRAND TOTAL', formatNumber(toDisplayString(grandTotal), useGrouping), 'GT');
    }
  }, [display, grandTotal, playClick, poweredOn, pushTape, useGrouping, waitingNext]);

  const handleCheck = useCallback(
    (dir: -1 | 1) => {
      if (!poweredOn || steps.length === 0) return;
      stopReplay();
      playClick('num');
      setCheckIndex((prev) => {
        const next = prev === null ? (dir === -1 ? steps.length - 1 : 0) : Math.max(0, Math.min(steps.length - 1, prev + dir));
        setDisplay(steps[next].value);
        setWaitingNext(true);
        return next;
      });
    },
    [playClick, poweredOn, steps, stopReplay]
  );

  const handleAutoReplay = useCallback(() => {
    if (!poweredOn || steps.length === 0) return;
    if (replaying) {
      stopReplay();
      return;
    }
    playClick('op');
    setReplaying(true);
    let idx = 0;
    setCheckIndex(0);
    setDisplay(steps[0].value);
    replayTimerRef.current = window.setInterval(() => {
      idx += 1;
      if (idx >= steps.length) {
        stopReplay();
        return;
      }
      setCheckIndex(idx);
      setDisplay(steps[idx].value);
    }, 650);
  }, [playClick, poweredOn, replaying, steps, stopReplay]);

  // Physical keyboard support (only active in Shop mode)
  useEffect(() => {
    if (calcMode !== 'shop') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;

      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === '.') {
        e.preventDefault();
        handleDot();
      } else if (e.key === '+') {
        e.preventDefault();
        handleOperator('+');
      } else if (e.key === '-') {
        e.preventDefault();
        handleOperator('-');
      } else if (e.key === '*' || e.key.toLowerCase() === 'x') {
        e.preventDefault();
        handleOperator('×');
      } else if (e.key === '/') {
        e.preventDefault();
        handleOperator('÷');
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        handleEquals();
      } else if (e.key === '%') {
        e.preventDefault();
        handlePercent();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape' || e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleAllClear();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [calcMode, handleAllClear, handleBackspace, handleDigit, handleDot, handleEquals, handleOperator, handlePercent]);

  const handleCopyTape = async () => {
    const lines = tape.map((t) => `${t.expression} = ${t.result}`).join('\n');
    if (!lines) return;
    try {
      await navigator.clipboard.writeText(lines);
      setCopiedTape(true);
      window.setTimeout(() => setCopiedTape(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const formattedDisplay = poweredOn
    ? errorState
      ? 'E'
      : formatNumber(display, useGrouping)
    : '';

  const keyBase =
    'select-none cursor-pointer font-semibold rounded-md transition-all duration-100 active:translate-y-[2px] active:shadow-none flex items-center justify-center focus-visible:outline-2 focus-visible:outline-amber-400';

  const darkNumKey = `${keyBase} bg-[#2b303a] hover:bg-[#343a46] text-white border border-[#191d24] shadow-[0_3px_0_#14171d] h-12 sm:h-14 text-lg sm:text-xl font-mono tabular-nums`;
  const opKey = `${keyBase} bg-[#3d4452] hover:bg-[#495162] text-slate-100 border border-[#222730] shadow-[0_3px_0_#1c2028] h-12 sm:h-14 text-lg sm:text-xl`;
  const fnKey = `${keyBase} bg-[#22262f] hover:bg-[#2c313c] text-slate-200 border border-[#13161b] shadow-[0_3px_0_#101217] h-9 sm:h-10 text-xs font-mono tracking-tight`;
  const orangeKey = `${keyBase} bg-[#c2410c] hover:bg-[#d44d15] text-white border border-[#7c2d12] shadow-[0_3px_0_#6b240b] h-12 sm:h-14 text-sm sm:text-base font-bold`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {calcMode === 'scientific'
              ? isUr
                ? 'سائنٹیفک اور شاپ کیلکولیٹر'
                : 'Scientific & Shop Calculator'
              : isUr
                ? 'دکان کا مکمل ڈیسک ٹاپ کیلکولیٹر'
                : 'Full Shop Desktop Calculator'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {calcMode === 'scientific'
              ? isUr
                ? 'مکمل fx-991 سائنٹیفک کیلکولیٹر — sin, cos, tan, log, ln, √, ∛, xʸ, n!, π, DEG/RAD اور میموری ہسٹری۔'
                : 'Full Casio fx-991 style scientific calculator with sin/cos/tan, inverse & hyperbolic, log/ln, roots, factorials, powers, DEG/RAD, memory & history.'
              : isUr
                ? 'اصلی دکان پر استعمال ہونے والا بڑا 12-ہندسوں کا کیلکولیٹر — GT، MU، ٹیکس، میموری، چیک/درست اور حساب کی پرچی کے ساتھ۔'
                : 'Classic full-size 12-digit counter calculator with GT, MU markup, Tax±, M+/M−/MRC, Check/Correct replay, and receipt tape. Completely free & instant.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCalcMode('scientific')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer transition-colors ${
              calcMode === 'scientific'
                ? 'bg-sky-600 text-white border-sky-500'
                : 'bg-white dark:bg-[#0D132D] text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5" />
            <span>{isUr ? 'سائنٹیفک' : 'Scientific'}</span>
          </button>
          <button
            type="button"
            onClick={() => setCalcMode('shop')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer transition-colors ${
              calcMode === 'shop'
                ? 'bg-emerald-600 text-white border-emerald-500'
                : 'bg-white dark:bg-[#0D132D] text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>{isUr ? 'شاپ کیلکولیٹر' : 'Shop Counter'}</span>
          </button>
        </div>
      </div>

      {calcMode === 'scientific' ? (
        <ScientificCalculator language={language} />
      ) : (
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,560px)_1fr] gap-6 items-start">
        {/* Authentic Physical Shop Counter Desktop Calculator Body */}
        <div
          dir="ltr"
          className="w-full max-w-[560px] mx-auto xl:mx-0 rounded-2xl bg-gradient-to-b from-[#2f3540] via-[#232830] to-[#1a1e25] p-4 sm:p-6 border border-[#434a57] shadow-[0_22px_45px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.12)]"
        >
          {/* Top Metallic Bezel: Nameplate + Solar Panel */}
          <div className="flex items-center justify-between gap-4 mb-4 pb-3 border-b border-white/10">
            <div>
              <div className="text-base sm:text-lg font-extrabold tracking-[0.14em] text-slate-100">
                HASSAN
              </div>
              <div className="flex items-center gap-2 text-[10px] font-mono text-slate-400">
                <span>CT-120D</span>
                <span aria-hidden="true">·</span>
                <span>12 DIGITS</span>
                <span aria-hidden="true">·</span>
                <span>CHECK &amp; CORRECT</span>
              </div>
            </div>

            {/* Classic 4-Cell Solar Power Strip */}
            <div className="flex flex-col items-end gap-1 shrink-0">
              <div className="w-28 sm:w-36 h-8 rounded bg-[#2d1e15] border-2 border-[#16191f] shadow-inner grid grid-cols-4 overflow-hidden">
                {[0, 1, 2, 3].map((cell) => (
                  <div
                    key={cell}
                    className="h-full border-r border-[#473326] last:border-r-0 bg-gradient-to-b from-[#4a3223] via-[#3a261a] to-[#2a1b12]"
                  />
                ))}
              </div>
              <span className="text-[9px] font-mono text-slate-400 tracking-wider">TWO WAY POWER</span>
            </div>
          </div>

          {/* Tilted Recessed Monochrome Shopkeeper LCD Screen */}
          <div className="rounded-xl bg-[#14171c] p-2.5 sm:p-3 mb-5 border border-black shadow-[inset_0_4px_10px_rgba(0,0,0,0.85)]">
            <div
              className={`rounded-lg px-3.5 py-2.5 sm:py-3 min-h-[104px] flex flex-col justify-between transition-colors duration-200 border border-[#5d6854] shadow-[inset_0_3px_8px_rgba(0,0,0,0.28)] ${
                !poweredOn
                  ? 'bg-[#697262]'
                  : backlightOn
                    ? 'bg-gradient-to-b from-[#d8e8bf] to-[#c4d9a6]'
                    : 'bg-gradient-to-b from-[#c4cfb7] to-[#b2bfa4]'
              }`}
            >
              {/* LCD Status Indicators Row */}
              <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-mono font-bold text-[#1d2b19] select-none min-h-[16px]">
                <div className="flex items-center gap-2.5">
                  <span className={poweredOn && memory !== 0 ? 'opacity-100' : 'opacity-15'}>M</span>
                  <span className={poweredOn && grandTotal !== 0 ? 'opacity-100' : 'opacity-15'}>GT</span>
                  <span className={poweredOn && muBase !== null ? 'opacity-100' : 'opacity-15'}>MU</span>
                  <span className={poweredOn && taxIndicator === 'TAX+' ? 'opacity-100' : 'opacity-15'}>TAX+</span>
                  <span className={poweredOn && taxIndicator === 'TAX-' ? 'opacity-100' : 'opacity-15'}>TAX-</span>
                  <span className={poweredOn && editingTaxRate ? 'opacity-100' : 'opacity-15'}>RATE</span>
                  <span className={poweredOn && (replaying || checkIndex !== null) ? 'opacity-100' : 'opacity-15'}>
                    CHECK
                  </span>
                </div>
                <div className="flex items-center gap-2 tabular-nums">
                  {poweredOn && pendingOp && (
                    <span className="px-1.5 py-0.2 bg-[#1d2b19]/15 rounded">{pendingOp}</span>
                  )}
                  {poweredOn && steps.length > 0 && (
                    <span>
                      {String(checkIndex !== null ? checkIndex + 1 : steps.length).padStart(2, '0')}
                    </span>
                  )}
                </div>
              </div>

              {/* Active Step Context */}
              <div className="text-right text-[11px] font-mono text-[#2d3e28] min-h-[16px] truncate tabular-nums">
                {poweredOn && editingTaxRate
                  ? `SET TAX RATE (%) — Current: ${taxRate}%`
                  : poweredOn && muBase !== null
                    ? `MU COST: ${formatNumber(toDisplayString(muBase), useGrouping)} · Enter Margin % then =`
                    : poweredOn && checkIndex !== null && steps[checkIndex]
                      ? steps[checkIndex].label
                      : poweredOn && accumulator !== null && pendingOp
                        ? `${formatNumber(toDisplayString(accumulator), useGrouping)} ${pendingOp}`
                        : ''}
              </div>

              {/* Main 12-Digit LCD Readout */}
              <div className="flex items-end justify-between gap-2">
                <span className="text-xs font-mono font-bold text-[#1d2b19] select-none w-5">
                  {poweredOn && errorState ? 'E' : ''}
                </span>
                <div
                  data-testid="shop-calc-display"
                  className="font-mono font-bold text-right text-[#111c0f] tracking-tight tabular-nums leading-none overflow-hidden whitespace-nowrap"
                  style={{ fontSize: formattedDisplay.length > 13 ? '1.75rem' : formattedDisplay.length > 10 ? '2.15rem' : '2.75rem' }}
                >
                  {formattedDisplay}
                </div>
              </div>
            </div>
          </div>

          {/* Row 1: Utility / Tax / Sound / Backlight / Power */}
          <div className="grid grid-cols-6 gap-2 mb-2.5">
            <button type="button" onClick={() => setPoweredOn((p) => !p)} className={fnKey} title="Power On/Off">
              {poweredOn ? 'OFF' : 'ON'}
            </button>
            <button
              type="button"
              onClick={() => {
                playClick('op');
                setEditingTaxRate((e) => !e);
                setDisplay(String(taxRate));
                setWaitingNext(true);
              }}
              className={`${fnKey} ${editingTaxRate ? 'ring-1 ring-amber-400 text-amber-300' : ''}`}
              title="Set Tax / GST %"
            >
              RATE
            </button>
            <button type="button" onClick={() => handleTax('TAX-')} className={fnKey} title={`Remove ${taxRate}% tax`}>
              TAX−
            </button>
            <button type="button" onClick={() => handleTax('TAX+')} className={fnKey} title={`Add ${taxRate}% tax`}>
              TAX+
            </button>
            <button
              type="button"
              onClick={() => {
                playClick('num');
                setUseGrouping((g) => !g);
              }}
              className={fnKey}
              title="Toggle Comma Grouping"
            >
              DISP
            </button>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setBacklightOn((b) => !b)}
                aria-label="Toggle LCD Backlight"
                className={`${fnKey} ${backlightOn ? 'text-amber-300' : ''}`}
                title="LCD Backlight"
              >
                <SunMedium className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSoundOn((s) => !s)}
                aria-label="Toggle Key Click Sound"
                className={`${fnKey} ${soundOn ? 'text-emerald-300' : 'text-slate-500'}`}
                title="Key Sound"
              >
                {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Row 2: Shopkeeper Check & Correct + Grand Total + Mark-Up */}
          <div className="grid grid-cols-6 gap-2 mb-3">
            <button type="button" onClick={() => handleCheck(-1)} className={fnKey} title="Check previous step">
              CHK ◀
            </button>
            <button type="button" onClick={() => handleCheck(1)} className={fnKey} title="Check next step">
              CHK ▶
            </button>
            <button
              type="button"
              onClick={handleAutoReplay}
              className={`${fnKey} ${replaying ? 'ring-1 ring-emerald-400 text-emerald-300' : ''}`}
              title="Auto Replay Steps"
            >
              {replaying ? 'STOP' : 'REPLAY'}
            </button>
            <button
              type="button"
              onClick={() => {
                playClick('op');
                setCorrectMode((c) => !c);
              }}
              className={`${fnKey} ${correctMode ? 'ring-1 ring-amber-400 text-amber-300' : ''}`}
              title="Correct current step"
            >
              CORR
            </button>
            <button
              type="button"
              onClick={handleGrandTotal}
              className={`${fnKey} bg-[#1c3530] hover:bg-[#23443d] text-emerald-200 border-[#0f221e]`}
              title="Grand Total (press twice to clear)"
            >
              GT
            </button>
            <button
              type="button"
              onClick={handleMarkUp}
              className={`${fnKey} bg-[#32291c] hover:bg-[#423523] text-amber-200 border-[#1f1910]`}
              title="Mark-Up Profit Margin Pricing"
            >
              MU
            </button>
          </div>

          {/* Main Physical Keypad Grid (6 columns x 5 rows, classic giant vertical + key!) */}
          <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
            {/* Row A: MC/MRC/M-/M+/√/→ */}
            <button type="button" onClick={handleBackspace} className={opKey} aria-label="Backspace" title="Backspace (→)">
              <Delete className="w-5 h-5" />
            </button>
            <button type="button" onClick={() => handleMemory('MRC')} className={`${opKey} text-sm font-mono`} title="Memory Recall (2x to Clear)">
              MRC
            </button>
            <button type="button" onClick={() => handleMemory('M-')} className={`${opKey} text-sm font-mono`}>
              M−
            </button>
            <button type="button" onClick={() => handleMemory('M+')} className={`${opKey} text-sm font-mono`}>
              M+
            </button>
            <button type="button" onClick={handleToggleSign} className={opKey} title="Plus / Minus">
              +/−
            </button>
            <button type="button" onClick={handleSqrt} className={opKey} title="Square Root">
              √
            </button>

            {/* Row B: C/CE, 7, 8, 9, %, ÷ */}
            <button type="button" onClick={handleClearEntry} className={orangeKey} title="Clear Entry">
              C/CE
            </button>
            <button type="button" onClick={() => handleDigit('7')} className={darkNumKey}>
              7
            </button>
            <button type="button" onClick={() => handleDigit('8')} className={darkNumKey}>
              8
            </button>
            <button type="button" onClick={() => handleDigit('9')} className={darkNumKey}>
              9
            </button>
            <button type="button" onClick={handlePercent} className={opKey}>
              %
            </button>
            <button type="button" onClick={() => handleOperator('÷')} className={opKey}>
              ÷
            </button>

            {/* Row C: AC, 4, 5, 6, ×, − */}
            <button type="button" onClick={handleAllClear} className={orangeKey} title="All Clear (Esc)">
              AC
            </button>
            <button type="button" onClick={() => handleDigit('4')} className={darkNumKey}>
              4
            </button>
            <button type="button" onClick={() => handleDigit('5')} className={darkNumKey}>
              5
            </button>
            <button type="button" onClick={() => handleDigit('6')} className={darkNumKey}>
              6
            </button>
            <button type="button" onClick={() => handleOperator('×')} className={opKey}>
              ×
            </button>
            <button type="button" onClick={() => handleOperator('-')} className={opKey}>
              −
            </button>

            {/* Row D: 000? No — classic 1, 2, 3, and double-height + spanning Rows D & E */}
            <button type="button" onClick={() => handleDigit('0')} className={darkNumKey}>
              0
            </button>
            <button type="button" onClick={() => handleDigit('1')} className={darkNumKey}>
              1
            </button>
            <button type="button" onClick={() => handleDigit('2')} className={darkNumKey}>
              2
            </button>
            <button type="button" onClick={() => handleDigit('3')} className={darkNumKey}>
              3
            </button>
            {/* Iconic Giant Double-Height Shopkeeper PLUS (+) Key */}
            <button
              type="button"
              onClick={() => handleOperator('+')}
              className={`${keyBase} row-span-2 bg-[#475569] hover:bg-[#55657d] text-white border border-[#1e293b] shadow-[0_3px_0_#111827] text-3xl font-bold h-full min-h-[104px] sm:min-h-[120px]`}
              title="Plus (+)"
            >
              +
            </button>
            <button
              type="button"
              onClick={handleEquals}
              className={`${keyBase} row-span-2 bg-[#15803d] hover:bg-[#16a34a] text-white border border-[#14532d] shadow-[0_3px_0_#0e3b1f] text-3xl font-bold h-full min-h-[104px] sm:min-h-[120px]`}
              title="Equals (=)"
            >
              =
            </button>

            {/* Row E: 00, 0, ., (empty spanned by + and =) */}
            <button type="button" onClick={() => handleDigit('00')} className={`${darkNumKey} col-span-2`} title="Double Zero">
              00
            </button>
            <button type="button" onClick={() => handleDigit('0')} className={darkNumKey}>
              0
            </button>
            <button type="button" onClick={handleDot} className={darkNumKey}>
              .
            </button>
          </div>
        </div>

        {/* Thermal Paper Tape / Shop Ledger Panel */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D132D] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Printer className="w-4 h-4 text-slate-500" />
                <span>{isUr ? 'حساب کی پرچی (Tape)' : 'Calculation Receipt Tape'}</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {isUr ? `موجودہ ٹیکس ریٹ: ${taxRate}% · GT: ${formatNumber(toDisplayString(grandTotal), useGrouping)}` : `Tax Rate: ${taxRate}% · GT: ${formatNumber(toDisplayString(grandTotal), useGrouping)} · M: ${formatNumber(toDisplayString(memory), useGrouping)}`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyTape}
                disabled={tape.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                {copiedTape ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedTape ? (isUr ? 'کاپی ہو گیا' : 'Copied') : isUr ? 'کاپی' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTape([]);
                  setSteps([]);
                  setCheckIndex(null);
                }}
                disabled={tape.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 disabled:opacity-40 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isUr ? 'صاف کریں' : 'Clear'}</span>
              </button>
            </div>
          </div>

          {/* Quick Tax Rate Editor */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/50 rounded-lg px-3 py-2 border border-slate-200 dark:border-slate-800">
            <label htmlFor="shop-calc-tax" className="font-medium">
              {isUr ? 'GST / ٹیکس شرح (%)' : 'Tax / GST Rate (%)'}
            </label>
            <div className="flex items-center gap-2">
              <input
                id="shop-calc-tax"
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={taxRate}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v)) setTaxRate(Math.max(0, Math.min(100, v)));
                }}
                className="w-20 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#090E23] text-right font-mono tabular-nums text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  setGrandTotal(0);
                  setMemory(0);
                }}
                title="Reset GT & Memory"
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-200/70 dark:hover:bg-slate-800 text-[11px] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{isUr ? 'GT/M ریسیٹ' : 'Reset GT/M'}</span>
              </button>
            </div>
          </div>

          {/* Tape Rows */}
          <div className="max-h-[400px] overflow-y-auto divide-y divide-dashed divide-slate-200 dark:divide-slate-800 font-mono text-sm">
            {tape.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400 font-sans">
                {isUr
                  ? 'ابھی کوئی حساب درج نہیں ہے۔ کوئی رقم جمع یا ضرب کریں، پرچی یہاں خود بنتی جائے گی۔'
                  : 'No calculations recorded yet. Start calculating to build your receipt tape — click any line to reuse its total.'}
              </div>
            ) : (
              tape.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    const cleaned = entry.result.replace(/,/g, '').replace(/%$/, '');
                    if (cleaned && cleaned !== 'E') {
                      setDisplay(cleaned);
                      setWaitingNext(true);
                    }
                  }}
                  className="w-full py-2.5 px-2 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                  title={isUr ? 'اس رقم کو واپس اسکرین پر لائیں' : 'Click to recall this value'}
                >
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {entry.tag ? `${entry.tag} · ` : ''}
                      {entry.expression}
                    </div>
                    {entry.time && <div className="text-[10px] text-slate-400">{entry.time}</div>}
                  </div>
                  <div className="font-bold text-slate-900 dark:text-emerald-300 tabular-nums shrink-0">
                    {entry.result}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
      )}
    </div>
  );
};
