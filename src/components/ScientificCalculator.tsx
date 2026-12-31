import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, Delete, History, Trash2 } from 'lucide-react';
import type { Language } from '../types/hassan';

interface ScientificCalculatorProps {
  language: Language;
}

interface SciHistoryItem {
  id: number;
  expr: string;
  result: string;
  mode: 'DEG' | 'RAD';
}

/* =========================================================================
   Safe Recursive-Descent Scientific Expression Parser (Zero eval / Function)
   Supports: + - * / ^ % ! , ( ) , π , e , Ans , implicit multiplication,
   sin cos tan asin acos atan sinh cosh tanh log ln log2 sqrt cbrt abs exp
   ========================================================================= */
function factorial(n: number): number {
  if (!Number.isFinite(n) || n < 0 || n > 170) return NaN;
  if (Math.abs(n - Math.round(n)) > 1e-10) {
    // Lanczos approximation for non-integer gamma(n+1)
    const z = n + 1;
    const p = [
      676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
      12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
    ];
    if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * factorial(-z));
    let x = 0.99999999999980993;
    const t = z - 1;
    for (let i = 0; i < p.length; i++) x += p[i] / (t + i + 1);
    const w = t + p.length - 0.5;
    return Math.sqrt(2 * Math.PI) * Math.pow(w, t + 0.5) * Math.exp(-w) * x;
  }
  const k = Math.round(n);
  let res = 1;
  for (let i = 2; i <= k; i++) res *= i;
  return res;
}

type Token =
  | { type: 'num'; value: number }
  | { type: 'op'; value: string }
  | { type: 'fn'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'fact' }
  | { type: 'pct' };

const FUNC_NAMES = new Set([
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'sinh',
  'cosh',
  'tanh',
  'asinh',
  'acosh',
  'atanh',
  'log',
  'ln',
  'log2',
  'sqrt',
  'cbrt',
  'abs',
  'exp',
]);

function tokenize(raw: string, ansValue: number): Token[] {
  const s = raw
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/√/g, 'sqrt')
    .replace(/∛/g, 'cbrt')
    .replace(/π/g, 'pi')
    .replace(/\s+/g, '');

  const rawTokens: Token[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];

    // Numbers including scientific notation like 1.5E-3
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let start = i;
      let hasDot = ch === '.';
      i++;
      while (i < s.length) {
        const c = s[i];
        if (c >= '0' && c <= '9') i++;
        else if (c === '.' && !hasDot) {
          hasDot = true;
          i++;
        } else if (c === 'E' && (s[i + 1] === '+' || s[i + 1] === '-' || (s[i + 1] >= '0' && s[i + 1] <= '9'))) {
          i++;
          if (s[i] === '+' || s[i] === '-') i++;
          while (i < s.length && s[i] >= '0' && s[i] <= '9') i++;
        } else break;
      }
      const num = parseFloat(s.slice(start, i));
      if (!Number.isFinite(num)) throw new Error('Invalid number');
      rawTokens.push({ type: 'num', value: num });
      continue;
    }

    // Identifiers (functions & constants)
    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z')) {
      let start = i;
      while (i < s.length && ((s[i] >= 'a' && s[i] <= 'z') || (s[i] >= 'A' && s[i] <= 'Z') || (s[i] >= '0' && s[i] <= '9'))) {
        // avoid swallowing 'e' inside '2e' followed by func name if needed
        if (s.slice(start, i + 1) === 'pi') {
          i++;
          break;
        }
        i++;
      }
      const word = s.slice(start, i).toLowerCase();
      if (word === 'pi') rawTokens.push({ type: 'num', value: Math.PI });
      else if (word === 'e') rawTokens.push({ type: 'num', value: Math.E });
      else if (word === 'ans') rawTokens.push({ type: 'num', value: ansValue });
      else if (FUNC_NAMES.has(word)) rawTokens.push({ type: 'fn', value: word });
      else if (word === 'mod') rawTokens.push({ type: 'op', value: 'mod' });
      else throw new Error(`Unknown token: ${word}`);
      continue;
    }

    if (ch === '(') {
      rawTokens.push({ type: 'lparen' });
      i++;
    } else if (ch === ')') {
      rawTokens.push({ type: 'rparen' });
      i++;
    } else if (ch === '!') {
      rawTokens.push({ type: 'fact' });
      i++;
    } else if (ch === '%') {
      rawTokens.push({ type: 'pct' });
      i++;
    } else if ('+-*/^'.includes(ch)) {
      rawTokens.push({ type: 'op', value: ch });
      i++;
    } else {
      throw new Error(`Invalid character: ${ch}`);
    }
  }

  // Insert implicit multiplication (e.g. 2pi, 3sin(30), 2(3+4), (2)(3), 2!3)
  const out: Token[] = [];
  for (let idx = 0; idx < rawTokens.length; idx++) {
    const cur = rawTokens[idx];
    const prev = out[out.length - 1];
    if (prev) {
      const prevEndsVal =
        prev.type === 'num' || prev.type === 'rparen' || prev.type === 'fact' || prev.type === 'pct';
      const curStartsVal = cur.type === 'num' || cur.type === 'fn' || cur.type === 'lparen';
      if (prevEndsVal && curStartsVal) {
        out.push({ type: 'op', value: '*' });
      }
    }
    out.push(cur);
  }
  return out;
}

function autoCloseParens(expr: string): string {
  let depth = 0;
  for (const ch of expr) {
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
  }
  return depth > 0 ? expr + ')'.repeat(depth) : expr;
}

function evaluateExpression(raw: string, angleMode: 'DEG' | 'RAD', ansValue: number): number {
  const cleaned = autoCloseParens(raw.trim());
  if (!cleaned) return 0;
  const tokens = tokenize(cleaned, ansValue);
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];
  const toRad = (x: number) => (angleMode === 'DEG' ? (x * Math.PI) / 180 : x);
  const fromRad = (x: number) => (angleMode === 'DEG' ? (x * 180) / Math.PI : x);

  const applyFn = (name: string, x: number): number => {
    switch (name) {
      case 'sin': {
        const v = Math.sin(toRad(x));
        return Math.abs(v) < 1e-12 ? 0 : v;
      }
      case 'cos': {
        const v = Math.cos(toRad(x));
        return Math.abs(v) < 1e-12 ? 0 : v;
      }
      case 'tan': {
        if (angleMode === 'DEG' && Math.abs(((x % 180) + 180) % 180 - 90) < 1e-9) return NaN;
        const v = Math.tan(toRad(x));
        return Math.abs(v) < 1e-12 ? 0 : v;
      }
      case 'asin':
        return fromRad(Math.asin(x));
      case 'acos':
        return fromRad(Math.acos(x));
      case 'atan':
        return fromRad(Math.atan(x));
      case 'sinh':
        return Math.sinh(x);
      case 'cosh':
        return Math.cosh(x);
      case 'tanh':
        return Math.tanh(x);
      case 'asinh':
        return Math.asinh(x);
      case 'acosh':
        return Math.acosh(x);
      case 'atanh':
        return Math.atanh(x);
      case 'log':
        return Math.log10(x);
      case 'ln':
        return Math.log(x);
      case 'log2':
        return Math.log2(x);
      case 'sqrt':
        return Math.sqrt(x);
      case 'cbrt':
        return Math.cbrt(x);
      case 'abs':
        return Math.abs(x);
      case 'exp':
        return Math.exp(x);
      default:
        return NaN;
    }
  };

  function parseAddSub(): number {
    let left = parseMulDiv();
    while (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value.match(/^[+-]$/)) {
      const op = (consume() as { type: 'op'; value: string }).value;
      const right = parseMulDiv();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseMulDiv(): number {
    let left = parseUnary();
    while (
      peek()?.type === 'op' &&
      ['*', '/', 'mod'].includes((peek() as { type: 'op'; value: string }).value)
    ) {
      const op = (consume() as { type: 'op'; value: string }).value;
      const right = parseUnary();
      if (op === '*') left *= right;
      else if (op === '/') left = right === 0 ? NaN : left / right;
      else left = right === 0 ? NaN : left % right;
    }
    return left;
  }

  function parseUnary(): number {
    const tk = peek();
    if (tk?.type === 'op' && (tk.value === '+' || tk.value === '-')) {
      consume();
      return tk.value === '-' ? -parseUnary() : parseUnary();
    }
    return parsePower();
  }

  function parsePower(): number {
    const base = parsePostfix();
    if (peek()?.type === 'op' && (peek() as { type: 'op'; value: string }).value === '^') {
      consume();
      const exp = parseUnary();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parsePostfix(): number {
    let val = parsePrimary();
    while (peek()?.type === 'fact' || peek()?.type === 'pct') {
      const tk = consume();
      if (tk.type === 'fact') val = factorial(val);
      else val = val / 100;
    }
    return val;
  }

  function parsePrimary(): number {
    const tk = peek();
    if (!tk) throw new Error('Unexpected end');
    if (tk.type === 'num') {
      consume();
      return tk.value;
    }
    if (tk.type === 'fn') {
      consume();
      if (peek()?.type === 'lparen') {
        consume();
        const arg = parseAddSub();
        if (peek()?.type !== 'rparen') throw new Error('Missing )');
        consume();
        return applyFn(tk.value, arg);
      }
      const arg = parseUnary();
      return applyFn(tk.value, arg);
    }
    if (tk.type === 'lparen') {
      consume();
      const val = parseAddSub();
      if (peek()?.type !== 'rparen') throw new Error('Missing )');
      consume();
      return val;
    }
    throw new Error('Unexpected token');
  }

  const res = parseAddSub();
  if (pos < tokens.length) throw new Error('Trailing tokens');
  if (!Number.isFinite(res)) return NaN;
  const rounded = Number(res.toPrecision(12));
  return Math.abs(rounded) < 1e-13 ? 0 : rounded;
}

function formatSciResult(val: number): string {
  if (!Number.isFinite(val)) return 'Math Error';
  if (Math.abs(val) !== 0 && (Math.abs(val) >= 1e12 || Math.abs(val) < 1e-7)) {
    return val.toExponential(7).replace(/\.?0+e/, 'e');
  }
  const s = Number(val.toPrecision(11)).toString();
  return s;
}

export const ScientificCalculator: React.FC<ScientificCalculatorProps> = ({ language }) => {
  const isUr = language === 'ur';
  const [expr, setExpr] = useState<string>('');
  const [angleMode, setAngleMode] = useState<'DEG' | 'RAD'>('DEG');
  const [secondMode, setSecondMode] = useState<boolean>(false);
  const [hypMode, setHypMode] = useState<boolean>(false);
  const [memory, setMemory] = useState<number>(0);
  const [ans, setAns] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [justEvaluated, setJustEvaluated] = useState<boolean>(false);
  const [history, setHistory] = useState<SciHistoryItem[]>([]);
  const [copied, setCopied] = useState<boolean>(false);

  const livePreview = useMemo(() => {
    if (!expr.trim()) return '';
    try {
      const val = evaluateExpression(expr, angleMode, ans);
      if (!Number.isFinite(val)) return '';
      return formatSciResult(val);
    } catch {
      return '';
    }
  }, [expr, angleMode, ans]);

  const append = useCallback(
    (token: string, isOperator = false) => {
      setErrorMsg('');
      setExpr((prev) => {
        if (justEvaluated && !isOperator && !['^', '!', '%', ')'].includes(token)) {
          setJustEvaluated(false);
          return token;
        }
        setJustEvaluated(false);
        return prev + token;
      });
    },
    [justEvaluated]
  );

  const handleEquals = useCallback(() => {
    if (!expr.trim()) return;
    try {
      const val = evaluateExpression(expr, angleMode, ans);
      if (!Number.isFinite(val)) {
        setErrorMsg(isUr ? 'ریاضی غلطی (Math Error)' : 'Math Error');
        return;
      }
      const formatted = formatSciResult(val);
      setAns(val);
      setHistory((prev) => [
        { id: Date.now() + Math.random(), expr, result: formatted, mode: angleMode },
        ...prev.slice(0, 39),
      ]);
      setExpr(formatted);
      setErrorMsg('');
      setJustEvaluated(true);
    } catch {
      setErrorMsg(isUr ? 'فارمولا درست نہیں ہے' : 'Syntax Error');
    }
  }, [expr, angleMode, ans, isUr]);

  const handleBackspace = useCallback(() => {
    setErrorMsg('');
    setJustEvaluated(false);
    setExpr((prev) => prev.slice(0, -1));
  }, []);

  const handleClear = useCallback(() => {
    setExpr('');
    setErrorMsg('');
    setJustEvaluated(false);
  }, []);

  const handleMemory = (op: 'MC' | 'MR' | 'M+' | 'M-') => {
    if (op === 'MC') {
      setMemory(0);
      return;
    }
    if (op === 'MR') {
      append(formatSciResult(memory));
      return;
    }
    try {
      const cur = expr.trim() ? evaluateExpression(expr, angleMode, ans) : ans;
      if (Number.isFinite(cur)) {
        setMemory((m) => (op === 'M+' ? m + cur : m - cur));
      }
    } catch {
      // ignore invalid expression
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        append(e.key);
      } else if (e.key === '.') {
        e.preventDefault();
        append('.');
      } else if (e.key === '+') {
        e.preventDefault();
        append('+', true);
      } else if (e.key === '-') {
        e.preventDefault();
        append('-', true);
      } else if (e.key === '*') {
        e.preventDefault();
        append('×', true);
      } else if (e.key === '/') {
        e.preventDefault();
        append('÷', true);
      } else if (e.key === '^') {
        e.preventDefault();
        append('^', true);
      } else if (e.key === '(' || e.key === ')' || e.key === '!' || e.key === '%') {
        e.preventDefault();
        append(e.key, true);
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        handleEquals();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleClear();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [append, handleEquals, handleBackspace, handleClear]);

  const trigName = (base: 'sin' | 'cos' | 'tan') => {
    const prefix = secondMode ? 'a' : '';
    const suffix = hypMode ? 'h' : '';
    return `${prefix}${base}${suffix}`;
  };

  const trigLabel = (base: 'sin' | 'cos' | 'tan') => {
    const suffix = hypMode ? 'h' : '';
    return secondMode ? `${base}${suffix}⁻¹` : `${base}${suffix}`;
  };

  const btnBase =
    'rounded-xl font-semibold transition-all active:scale-95 cursor-pointer flex items-center justify-center select-none border';
  const sciKey = `${btnBase} h-10 sm:h-11 text-xs sm:text-[13px] font-mono bg-[#1f2937] hover:bg-[#2c3a4f] text-sky-200 border-[#334155] shadow-[0_2px_0_#0f172a]`;
  const memKey = `${btnBase} h-9 text-[11px] font-mono bg-[#1e293b] hover:bg-[#334155] text-amber-300 border-[#334155]`;
  const numKey = `${btnBase} h-12 sm:h-13 text-lg font-mono font-bold bg-[#334155] hover:bg-[#475569] text-white border-[#1e293b] shadow-[0_3px_0_#0f172a]`;
  const opKey = `${btnBase} h-12 sm:h-13 text-lg font-bold bg-[#475569] hover:bg-[#64748b] text-amber-200 border-[#1e293b] shadow-[0_3px_0_#0f172a]`;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,560px)_1fr] gap-6 items-start">
      {/* Physical Casio-inspired Scientific Calculator */}
      <div
        dir="ltr"
        className="w-full max-w-[560px] mx-auto xl:mx-0 rounded-2xl bg-gradient-to-b from-[#1e293b] via-[#131b2b] to-[#0b101d] p-4 sm:p-5 border border-slate-600/60 shadow-[0_22px_45px_rgba(0,0,0,0.5)] space-y-3"
      >
        {/* Top Brand + Mode Badges */}
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
          <div>
            <div className="text-sm sm:text-base font-extrabold tracking-[0.14em] text-slate-100">
              HASSAN <span className="text-sky-400">fx-991</span>
            </div>
            <div className="text-[10px] font-mono text-slate-400">SCIENTIFIC · NATURAL DISPLAY</div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAngleMode((m) => (m === 'DEG' ? 'RAD' : 'DEG'))}
              className="px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-400/50 text-sky-300 text-[11px] font-mono font-bold cursor-pointer"
            >
              {angleMode}
            </button>
            <button
              type="button"
              onClick={() => setSecondMode((v) => !v)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold cursor-pointer ${
                secondMode
                  ? 'bg-amber-500 text-slate-950 border-amber-300'
                  : 'bg-slate-800 text-slate-300 border-slate-600'
              }`}
            >
              2nd
            </button>
            <button
              type="button"
              onClick={() => setHypMode((v) => !v)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold cursor-pointer ${
                hypMode
                  ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                  : 'bg-slate-800 text-slate-300 border-slate-600'
              }`}
            >
              HYP
            </button>
          </div>
        </div>

        {/* High-Contrast Dual-Line Scientific LCD Screen */}
        <div className="rounded-xl p-3.5 bg-[#c8d8bf] border-2 border-[#475569] shadow-inner min-h-[104px] flex flex-col justify-between text-[#132018]">
          <div className="flex items-center justify-between text-[10px] font-mono font-bold opacity-80">
            <div className="flex items-center gap-2">
              <span>{angleMode}</span>
              {secondMode && <span>SHIFT</span>}
              {hypMode && <span>HYP</span>}
              {memory !== 0 && <span>M={formatSciResult(memory)}</span>}
            </div>
            <button
              type="button"
              onClick={() => {
                const text = livePreview || expr || '0';
                navigator.clipboard?.writeText(text).catch(() => {});
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1200);
              }}
              className="inline-flex items-center gap-1 hover:opacity-100 cursor-pointer"
              title="Copy result"
            >
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'COPIED' : 'COPY'}</span>
            </button>
          </div>
          <div className="text-right font-mono text-lg sm:text-2xl font-bold break-all leading-tight my-1 min-h-[28px]">
            {expr || '0'}
          </div>
          <div className="text-right font-mono text-sm sm:text-base font-bold opacity-80 min-h-[22px]">
            {errorMsg ? (
              <span className="text-rose-800">{errorMsg}</span>
            ) : livePreview && livePreview !== expr ? (
              `= ${livePreview}`
            ) : (
              `Ans = ${formatSciResult(ans)}`
            )}
          </div>
        </div>

        {/* Memory Row */}
        <div className="grid grid-cols-5 gap-1.5">
          {(['MC', 'MR', 'M+', 'M-'] as const).map((m) => (
            <button key={m} type="button" onClick={() => handleMemory(m)} className={memKey}>
              {m}
            </button>
          ))}
          <button type="button" onClick={() => append('Ans')} className={memKey}>
            Ans
          </button>
        </div>

        {/* Scientific Functions Matrix */}
        <div className="grid grid-cols-5 gap-1.5">
          <button type="button" onClick={() => append(`${trigName('sin')}(`)} className={sciKey}>
            {trigLabel('sin')}
          </button>
          <button type="button" onClick={() => append(`${trigName('cos')}(`)} className={sciKey}>
            {trigLabel('cos')}
          </button>
          <button type="button" onClick={() => append(`${trigName('tan')}(`)} className={sciKey}>
            {trigLabel('tan')}
          </button>
          <button type="button" onClick={() => append(secondMode ? 'e^(' : 'ln(')} className={sciKey}>
            {secondMode ? 'eˣ' : 'ln'}
          </button>
          <button type="button" onClick={() => append(secondMode ? '10^(' : 'log(')} className={sciKey}>
            {secondMode ? '10ˣ' : 'log'}
          </button>

          <button type="button" onClick={() => append(secondMode ? 'cbrt(' : 'sqrt(')} className={sciKey}>
            {secondMode ? '∛x' : '√x'}
          </button>
          <button type="button" onClick={() => append(secondMode ? '^3' : '^2', true)} className={sciKey}>
            {secondMode ? 'x³' : 'x²'}
          </button>
          <button type="button" onClick={() => append('^', true)} className={sciKey}>
            xʸ
          </button>
          <button type="button" onClick={() => append('!')} className={sciKey}>
            n!
          </button>
          <button type="button" onClick={() => append(secondMode ? 'log2(' : 'abs(')} className={sciKey}>
            {secondMode ? 'log₂' : '|x|'}
          </button>

          <button type="button" onClick={() => append('(')} className={sciKey}>
            (
          </button>
          <button type="button" onClick={() => append(')')} className={sciKey}>
            )
          </button>
          <button type="button" onClick={() => append('π')} className={sciKey}>
            π
          </button>
          <button type="button" onClick={() => append('e')} className={sciKey}>
            e
          </button>
          <button type="button" onClick={() => append('^(-1)', true)} className={sciKey}>
            1/x
          </button>
        </div>

        {/* Main Number Pad */}
        <div className="grid grid-cols-5 gap-2">
          <button type="button" onClick={() => append('7')} className={numKey}>7</button>
          <button type="button" onClick={() => append('8')} className={numKey}>8</button>
          <button type="button" onClick={() => append('9')} className={numKey}>9</button>
          <button
            type="button"
            onClick={handleBackspace}
            className={`${btnBase} h-12 sm:h-13 bg-amber-600 hover:bg-amber-500 text-white border-amber-800 shadow-[0_3px_0_#78350f]`}
            title="Backspace"
          >
            <Delete className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={handleClear}
            className={`${btnBase} h-12 sm:h-13 bg-rose-600 hover:bg-rose-500 text-white font-bold border-rose-800 shadow-[0_3px_0_#881337]`}
          >
            AC
          </button>

          <button type="button" onClick={() => append('4')} className={numKey}>4</button>
          <button type="button" onClick={() => append('5')} className={numKey}>5</button>
          <button type="button" onClick={() => append('6')} className={numKey}>6</button>
          <button type="button" onClick={() => append('×', true)} className={opKey}>×</button>
          <button type="button" onClick={() => append('÷', true)} className={opKey}>÷</button>

          <button type="button" onClick={() => append('1')} className={numKey}>1</button>
          <button type="button" onClick={() => append('2')} className={numKey}>2</button>
          <button type="button" onClick={() => append('3')} className={numKey}>3</button>
          <button type="button" onClick={() => append('+', true)} className={opKey}>+</button>
          <button type="button" onClick={() => append('-', true)} className={opKey}>−</button>

          <button type="button" onClick={() => append('0')} className={numKey}>0</button>
          <button type="button" onClick={() => append('.')} className={numKey}>.</button>
          <button type="button" onClick={() => append('mod', true)} className={`${sciKey} h-12 sm:h-13`}>
            mod
          </button>
          <button type="button" onClick={() => append('%', true)} className={opKey}>%</button>
          <button
            type="button"
            onClick={handleEquals}
            className={`${btnBase} h-12 sm:h-13 bg-emerald-600 hover:bg-emerald-500 text-white text-xl font-bold border-emerald-800 shadow-[0_3px_0_#064e3b]`}
          >
            =
          </button>
        </div>
      </div>

      {/* Scientific History & Quick Constants */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D132D] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <History className="w-4 h-4 text-sky-500" />
            <span>{isUr ? 'سائنٹیفک ہسٹری' : 'Scientific History'}</span>
          </h2>
          <button
            type="button"
            disabled={history.length === 0}
            onClick={() => setHistory([])}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:text-rose-500 disabled:opacity-40 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{isUr ? 'صاف کریں' : 'Clear'}</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { label: 'sin(30°)', val: 'sin(30)' },
            { label: '√144', val: 'sqrt(144)' },
            { label: 'log(1000)', val: 'log(1000)' },
            { label: '5!', val: '5!' },
            { label: '2^10', val: '2^10' },
            { label: 'π×r²', val: 'π×5^2' },
          ].map((ex) => (
            <button
              key={ex.label}
              type="button"
              onClick={() => {
                setExpr(ex.val);
                setJustEvaluated(false);
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-sky-500/20 text-xs font-mono text-slate-700 dark:text-sky-300 cursor-pointer"
            >
              {ex.label}
            </button>
          ))}
        </div>

        <div className="max-h-[380px] overflow-y-auto divide-y divide-dashed divide-slate-200 dark:divide-slate-800 font-mono text-sm">
          {history.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400 font-sans">
              {isUr
                ? 'کوئی بھی سائنٹیفک حساب لگائیں (sin, cos, log, √, n!, xʸ) — تمام جوابات یہاں محفوظ ہوں گے۔'
                : 'Calculate any scientific expression (sin, cos, log, √, n!, xʸ). Tap any history row to reuse it.'}
            </div>
          ) : (
            history.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setExpr(item.result);
                  setJustEvaluated(false);
                }}
                className="w-full py-2.5 px-2 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{item.expr}</div>
                  <div className="text-[10px] text-sky-500">{item.mode}</div>
                </div>
                <div className="font-bold text-slate-900 dark:text-emerald-300 shrink-0">{item.result}</div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
