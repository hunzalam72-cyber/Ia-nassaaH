import { drawCustomSticker } from './cameraStickers';

export type LensCategory = 'face' | 'color' | 'frame';

export interface CameraLensDef {
  id: string;
  en: string;
  ur: string;
  icon: string;
  category: LensCategory;
  ring: string;
  css?: string;
}

export const ALL_CAMERA_LENSES: CameraLensDef[] = [
  // ---- FACE / AR OVERLAYS (32+) ----
  { id: 'normal', en: 'Normal', ur: 'نارمل', icon: '📷', category: 'face', ring: 'from-slate-400 to-slate-600' },
  { id: 'dog', en: 'Puppy', ur: 'پپی', icon: '🐶', category: 'face', ring: 'from-amber-400 to-orange-500' },
  { id: 'cat', en: 'Kitty', ur: 'بلی', icon: '🐱', category: 'face', ring: 'from-pink-400 to-rose-500' },
  { id: 'bunny', en: 'Bunny', ur: 'خرگوش', icon: '🐰', category: 'face', ring: 'from-pink-200 to-fuchsia-400' },
  { id: 'bear', en: 'Bear', ur: 'ریچھ', icon: '🐻', category: 'face', ring: 'from-amber-600 to-amber-900' },
  { id: 'lion', en: 'Lion', ur: 'شیر', icon: '🦁', category: 'face', ring: 'from-orange-500 to-amber-700' },
  { id: 'fox', en: 'Fox', ur: 'لومڑی', icon: '🦊', category: 'face', ring: 'from-orange-400 to-red-600' },
  { id: 'panda', en: 'Panda', ur: 'پانڈا', icon: '🐼', category: 'face', ring: 'from-slate-200 to-slate-800' },
  { id: 'hearts', en: 'Hearts', ur: 'دل تاج', icon: '💖', category: 'face', ring: 'from-rose-400 to-pink-600' },
  { id: 'flowers', en: 'Flowers', ur: 'پھول تاج', icon: '🌸', category: 'face', ring: 'from-fuchsia-400 to-emerald-400' },
  { id: 'butterfly', en: 'Butterflies', ur: 'تتلی', icon: '🦋', category: 'face', ring: 'from-sky-400 to-violet-500' },
  { id: 'angel', en: 'Angel', ur: 'فرشتہ', icon: '😇', category: 'face', ring: 'from-yellow-200 to-sky-300' },
  { id: 'devil', en: 'Devil', ur: 'سینگ', icon: '😈', category: 'face', ring: 'from-red-600 to-purple-900' },
  { id: 'bald-shiny', en: 'Shiny Bald', ur: 'چمکتا گنجا', icon: '🧑‍🦲', category: 'face', ring: 'from-amber-200 to-orange-400' },
  { id: 'bald-classic', en: 'Bald Classic', ur: 'سادہ گنجا', icon: '👨‍🦲', category: 'face', ring: 'from-orange-200 to-amber-500' },
  { id: 'beard-full', en: 'Full Beard', ur: 'کالی داڑھی', icon: '🧔', category: 'face', ring: 'from-zinc-600 to-zinc-950' },
  { id: 'beard-white', en: 'White Beard', ur: 'سفید داڑھی', icon: '🎅', category: 'face', ring: 'from-slate-200 to-slate-500' },
  { id: 'mustache', en: 'Mustache', ur: 'شاہی مونچھ', icon: '🥸', category: 'face', ring: 'from-stone-600 to-stone-900' },
  { id: 'bandage', en: 'Bandage', ur: 'پھٹکا/پٹی', icon: '🤕', category: 'face', ring: 'from-red-400 to-slate-200' },
  { id: 'crown', en: 'King Crown', ur: 'بادشاہ تاج', icon: '👑', category: 'face', ring: 'from-yellow-300 to-amber-600' },
  { id: 'pagri', en: 'Pagri', ur: 'دیسی پگڑی', icon: '👳', category: 'face', ring: 'from-emerald-500 to-amber-500' },
  { id: 'topi', en: 'White Cap', ur: 'سفید ٹوپی', icon: '🧢', category: 'face', ring: 'from-slate-100 to-emerald-400' },
  { id: 'thug', en: 'Thug Shades', ur: 'کالا چشمہ', icon: '😎', category: 'face', ring: 'from-slate-800 to-black' },
  { id: 'aviator', en: 'Aviator', ur: 'گولڈ چشمہ', icon: '🕶️', category: 'face', ring: 'from-amber-400 to-slate-800' },
  { id: 'heart-eyes', en: 'Heart Eyes', ur: 'دل آنکھیں', icon: '😍', category: 'face', ring: 'from-rose-500 to-red-600' },
  { id: 'star-eyes', en: 'Star Eyes', ur: 'ستارہ آنکھیں', icon: '🤩', category: 'face', ring: 'from-yellow-400 to-orange-500' },
  { id: 'laser-eyes', en: 'Laser Eyes', ur: 'لیزر آنکھیں', icon: '⚡', category: 'face', ring: 'from-red-500 to-yellow-400' },
  { id: 'clown', en: 'Clown', ur: 'جوکر', icon: '🤡', category: 'face', ring: 'from-red-500 to-yellow-400' },
  { id: 'blush', en: 'Cute Blush', ur: 'گلابی گال', icon: '🥰', category: 'face', ring: 'from-pink-300 to-rose-400' },
  { id: 'sparkles', en: 'Sparkles', ur: 'چمک', icon: '✨', category: 'face', ring: 'from-yellow-300 to-pink-400' },
  { id: 'fire-aura', en: 'Fire Aura', ur: 'آگ ایفیکٹ', icon: '🔥', category: 'face', ring: 'from-orange-500 to-red-600' },
  { id: 'snow', en: 'Snowfall', ur: 'برفباری', icon: '❄️', category: 'face', ring: 'from-sky-200 to-blue-500' },
  { id: 'party-hats', en: 'Confetti', ur: 'پارٹی', icon: '🎉', category: 'face', ring: 'from-violet-500 to-amber-400' },

  // ---- COLOR & BEAUTY FILTERS (20+) ----
  { id: 'beauty', en: 'Beauty Glow', ur: 'بیوٹی گلو', icon: '🌟', category: 'color', ring: 'from-pink-300 to-amber-200', css: 'brightness(1.1) contrast(1.05) saturate(1.15)' },
  { id: 'porcelain', en: 'Soft Skin', ur: 'سافٹ اسکن', icon: '🤍', category: 'color', ring: 'from-rose-100 to-amber-100', css: 'brightness(1.16) contrast(0.95) saturate(0.96)' },
  { id: 'hd-sharp', en: 'HD Sharp', ur: 'HD صاف', icon: '🔭', category: 'color', ring: 'from-sky-400 to-blue-600', css: 'contrast(1.24) saturate(1.16) brightness(1.04)' },
  { id: 'hdr', en: 'HDR Pro', ur: 'HDR پرو', icon: '💎', category: 'color', ring: 'from-cyan-400 to-indigo-600', css: 'contrast(1.32) saturate(1.3) brightness(1.05)' },
  { id: 'golden', en: 'Golden Hour', ur: 'سنہرا وقت', icon: '🌅', category: 'color', ring: 'from-amber-300 to-orange-600', css: 'sepia(0.28) saturate(1.38) brightness(1.08)' },
  { id: 'sunset', en: 'Sunset', ur: 'غروب آفتاب', icon: '🌇', category: 'color', ring: 'from-rose-400 to-orange-500', css: 'sepia(0.32) hue-rotate(-14deg) saturate(1.45)' },
  { id: 'cool', en: 'Ice Cool', ur: 'آئس کول', icon: '🧊', category: 'color', ring: 'from-cyan-300 to-blue-600', css: 'contrast(1.1) saturate(1.12) hue-rotate(18deg) brightness(1.05)' },
  { id: 'emerald', en: 'Emerald', ur: 'سبز قدرتی', icon: '🌿', category: 'color', ring: 'from-emerald-400 to-teal-700', css: 'hue-rotate(30deg) saturate(1.22) contrast(1.08)' },
  { id: 'rose', en: 'Rose Tint', ur: 'گلابی ٹنٹ', icon: '🌹', category: 'color', ring: 'from-pink-400 to-rose-700', css: 'hue-rotate(-25deg) saturate(1.28) brightness(1.06)' },
  { id: 'cyberpunk', en: 'Cyber Neon', ur: 'سائبر نیون', icon: '🌆', category: 'color', ring: 'from-fuchsia-500 to-cyan-400', css: 'contrast(1.35) saturate(1.75) hue-rotate(240deg)' },
  { id: 'night', en: 'Night Vision', ur: 'نائٹ ویژن', icon: '🌙', category: 'color', ring: 'from-emerald-400 to-green-900', css: 'brightness(1.55) contrast(1.35) hue-rotate(70deg) saturate(0.9)' },
  { id: 'thermal', en: 'Thermal', ur: 'تھرمل ہیٹ', icon: '🌡️', category: 'color', ring: 'from-blue-600 via-yellow-400 to-red-600', css: 'invert(0.9) hue-rotate(190deg) saturate(2.2) contrast(1.3)' },
  { id: 'rainbow', en: 'Rainbow', ur: 'رنگیلا', icon: '🌈', category: 'color', ring: 'from-red-400 via-yellow-400 to-blue-500', css: 'saturate(1.45) contrast(1.1)' },
  { id: 'vibrant', en: 'Pop Vivid', ur: 'تیز رنگ', icon: '🎨', category: 'color', ring: 'from-yellow-400 to-fuchsia-600', css: 'saturate(1.75) contrast(1.15)' },
  { id: 'pastel', en: 'Pastel', ur: 'پیسٹل', icon: '🧁', category: 'color', ring: 'from-pink-200 to-sky-200', css: 'brightness(1.14) saturate(0.78) contrast(0.92)' },
  { id: 'vhs', en: '90s VHS', ur: 'پُرانا VHS', icon: '📼', category: 'color', ring: 'from-purple-500 to-amber-400', css: 'sepia(0.36) contrast(1.18) saturate(1.22)' },
  { id: 'vintage', en: 'Vintage', ur: 'ونٹیج', icon: '🎞️', category: 'color', ring: 'from-amber-500 to-stone-700', css: 'sepia(0.58) contrast(1.06) brightness(0.96)' },
  { id: 'sepia', en: 'Classic Sepia', ur: 'سیپیا', icon: '📜', category: 'color', ring: 'from-amber-600 to-yellow-900', css: 'sepia(0.92) contrast(1.08)' },
  { id: 'bw', en: 'Noir B&W', ur: 'بلیک اینڈ وائٹ', icon: '🖤', category: 'color', ring: 'from-neutral-400 to-neutral-900', css: 'grayscale(1) contrast(1.3)' },
  { id: 'cinema', en: 'Cinema Dark', ur: 'سنیما لک', icon: '🎬', category: 'color', ring: 'from-slate-600 to-amber-700', css: 'contrast(1.32) brightness(0.94) saturate(0.88)' },

  // ---- FUNNY WARPS & PHOTO FRAMES (14+) ----
  { id: 'big-eyes', en: 'Fish-Eye', ur: 'مضحکہ خیز', icon: '🤪', category: 'frame', ring: 'from-lime-400 to-cyan-500' },
  { id: 'wide-face', en: 'Wide Face', ur: 'چوڑا چہرہ', icon: '🥴', category: 'frame', ring: 'from-orange-400 to-red-500' },
  { id: 'tall-face', en: 'Tall Alien', ur: 'لمبا چہرہ', icon: '👽', category: 'frame', ring: 'from-emerald-400 to-violet-600' },
  { id: 'mirror-split', en: 'Twin Mirror', ur: 'ڈبل آئینہ', icon: '🪞', category: 'frame', ring: 'from-indigo-400 to-cyan-400' },
  { id: 'quad-cam', en: '4x Collage', ur: '4x کولاج', icon: '🔲', category: 'frame', ring: 'from-sky-400 to-indigo-500' },
  { id: 'half-bw', en: 'Half B&W', ur: 'آدھا رنگین', icon: '🌓', category: 'frame', ring: 'from-slate-400 to-rose-500' },
  { id: 'polaroid', en: 'Polaroid', ur: 'پولارائیڈ', icon: '🖼️', category: 'frame', ring: 'from-slate-100 to-slate-400' },
  { id: 'gold-frame', en: 'Gold Frame', ur: 'گولڈ فریم', icon: '🏆', category: 'frame', ring: 'from-yellow-300 to-amber-700' },
  { id: 'magazine', en: 'Vogue Cover', ur: 'میگزین کور', icon: '📰', category: 'frame', ring: 'from-rose-500 to-slate-900' },
  { id: 'breaking', en: 'LIVE News', ur: 'لائیو نیوز', icon: '📺', category: 'frame', ring: 'from-red-600 to-blue-800' },
  { id: 'wanted', en: 'Wanted', ur: 'وانٹڈ پوسٹر', icon: '🤠', category: 'frame', ring: 'from-amber-700 to-stone-900' },
  { id: 'eid-frame', en: 'Islamic Frame', ur: 'اسلامی فریم', icon: '🕌', category: 'frame', ring: 'from-emerald-500 to-yellow-500' },
  { id: 'heart-frame', en: 'Love Frame', ur: 'محبت فریم', icon: '❤️', category: 'frame', ring: 'from-rose-400 to-red-600' },
  { id: 'film-strip', en: 'Film Strip', ur: 'فلم اسٹرپ', icon: '📽️', category: 'frame', ring: 'from-neutral-700 to-black' },
];

export function drawCameraLensOverlay(
  ctx: CanvasRenderingContext2D,
  lens: string,
  W: number,
  H: number,
  t: number
) {
  const cx = W / 2;
  const cy = H / 2;
  const faceR = Math.min(W, H) * 0.24;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  switch (lens) {
    case 'beauty': {
      const g = ctx.createRadialGradient(cx, cy, faceR * 0.2, cx, cy, Math.max(W, H) * 0.65);
      g.addColorStop(0, 'rgba(255, 224, 236, 0.16)');
      g.addColorStop(1, 'rgba(255, 190, 210, 0.03)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      break;
    }

    case 'dog': {
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(cx + side * faceR * 0.72, cy - faceR * 0.86);
        ctx.rotate(side * (0.28 + Math.sin(t * 2.5) * 0.04));
        ctx.fillStyle = '#8B5A2B';
        ctx.strokeStyle = '#5C3A1E';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(0, faceR * 0.22, faceR * 0.28, faceR * 0.48, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#1E1B18';
      ctx.beginPath();
      ctx.ellipse(cx, cy + faceR * 0.18, faceR * 0.22, faceR * 0.15, 0, 0, Math.PI * 2);
      ctx.fill();
      const tongueLen = faceR * (0.34 + Math.sin(t * 5) * 0.04);
      ctx.fillStyle = '#FB7185';
      ctx.beginPath();
      ctx.moveTo(cx - faceR * 0.14, cy + faceR * 0.4);
      ctx.quadraticCurveTo(cx, cy + faceR * 0.4 + tongueLen * 1.4, cx + faceR * 0.14, cy + faceR * 0.4);
      ctx.fill();
      break;
    }

    case 'cat': {
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(cx + side * faceR * 0.62, cy - faceR * 0.92);
        ctx.fillStyle = '#18181B';
        ctx.beginPath();
        ctx.moveTo(-faceR * 0.28, faceR * 0.28);
        ctx.lineTo(side * faceR * 0.08, -faceR * 0.34);
        ctx.lineTo(faceR * 0.28, faceR * 0.28);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FDA4AF';
        ctx.beginPath();
        ctx.moveTo(-faceR * 0.15, faceR * 0.22);
        ctx.lineTo(side * faceR * 0.05, -faceR * 0.16);
        ctx.lineTo(faceR * 0.15, faceR * 0.22);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#FB7185';
      ctx.beginPath();
      ctx.moveTo(cx - faceR * 0.1, cy + faceR * 0.12);
      ctx.lineTo(cx + faceR * 0.1, cy + faceR * 0.12);
      ctx.lineTo(cx, cy + faceR * 0.25);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 3;
      for (const side of [-1, 1]) {
        for (const dy of [-0.08, 0.02, 0.12]) {
          ctx.beginPath();
          ctx.moveTo(cx + side * faceR * 0.28, cy + faceR * (0.18 + dy * 0.4));
          ctx.lineTo(cx + side * faceR * 0.88, cy + faceR * (0.15 + dy * 1.4));
          ctx.stroke();
        }
      }
      break;
    }

    case 'bunny': {
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(cx + side * faceR * 0.46, cy - faceR * 1.12);
        ctx.rotate(side * (0.14 + Math.sin(t * 2.2) * 0.05));
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, 0, faceR * 0.2, faceR * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FDA4AF';
        ctx.beginPath();
        ctx.ellipse(0, 0, faceR * 0.1, faceR * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#FB7185';
      ctx.beginPath();
      ctx.arc(cx, cy + faceR * 0.16, faceR * 0.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'bear': {
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#78350F';
        ctx.beginPath();
        ctx.arc(cx + side * faceR * 0.68, cy - faceR * 0.8, faceR * 0.26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#D97706';
        ctx.beginPath();
        ctx.arc(cx + side * faceR * 0.68, cy - faceR * 0.8, faceR * 0.14, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#FDE68A';
      ctx.beginPath();
      ctx.ellipse(cx, cy + faceR * 0.24, faceR * 0.28, faceR * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#18181B';
      ctx.beginPath();
      ctx.ellipse(cx, cy + faceR * 0.18, faceR * 0.14, faceR * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'lion': {
      const petals = 14;
      for (let i = 0; i < petals; i++) {
        const a = (i / petals) * Math.PI * 2;
        ctx.fillStyle = i % 2 === 0 ? '#D97706' : '#B45309';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * faceR * 0.92, cy - faceR * 0.05 + Math.sin(a) * faceR * 0.98, faceR * 0.32, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'fox': {
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(cx + side * faceR * 0.66, cy - faceR * 0.94);
        ctx.fillStyle = '#EA580C';
        ctx.beginPath();
        ctx.moveTo(-faceR * 0.28, faceR * 0.32);
        ctx.lineTo(side * faceR * 0.12, -faceR * 0.38);
        ctx.lineTo(faceR * 0.28, faceR * 0.32);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FEF3C7';
        ctx.beginPath();
        ctx.moveTo(-faceR * 0.14, faceR * 0.22);
        ctx.lineTo(side * faceR * 0.06, -faceR * 0.14);
        ctx.lineTo(faceR * 0.14, faceR * 0.22);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      break;
    }

    case 'panda': {
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#18181B';
        ctx.beginPath();
        ctx.arc(cx + side * faceR * 0.72, cy - faceR * 0.84, faceR * 0.26, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(cx + side * faceR * 0.34, cy - faceR * 0.1, faceR * 0.2, faceR * 0.14, side * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#18181B';
      ctx.beginPath();
      ctx.ellipse(cx, cy + faceR * 0.2, faceR * 0.13, faceR * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'hearts': {
      for (let i = 0; i < 9; i++) {
        const ang = Math.PI + (i / 8) * Math.PI;
        const bob = Math.sin(t * 3 + i) * 8;
        ctx.font = `${Math.round(faceR * (i % 2 === 0 ? 0.3 : 0.22))}px sans-serif`;
        ctx.fillText(i % 2 === 0 ? '💖' : '💕', cx + Math.cos(ang) * faceR * 0.92, cy - faceR * 0.48 + Math.sin(ang) * faceR * 0.48 + bob);
      }
      break;
    }

    case 'flowers': {
      const fl = ['🌸', '🌺', '🌼', '🌹', '🌻', '🌷', '🌸', '🌺', '🌼'];
      fl.forEach((f, i) => {
        const ang = Math.PI + (i / (fl.length - 1)) * Math.PI;
        ctx.font = `${Math.round(faceR * 0.3)}px sans-serif`;
        ctx.fillText(f, cx + Math.cos(ang) * faceR * 0.96, cy - faceR * 0.56 + Math.sin(ang) * faceR * 0.36);
      });
      break;
    }

    case 'butterfly': {
      for (let i = 0; i < 7; i++) {
        const ang = Math.PI + (i / 6) * Math.PI;
        const flt = Math.sin(t * 6 + i * 1.4) * 10;
        ctx.font = `${Math.round(faceR * 0.32)}px sans-serif`;
        ctx.fillText('🦋', cx + Math.cos(ang) * faceR * 1.02, cy - faceR * 0.5 + Math.sin(ang) * faceR * 0.48 + flt);
      }
      break;
    }

    case 'angel': {
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 10;
      ctx.shadowColor = '#FACC15';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.ellipse(cx, cy - faceR * 1.15 + Math.sin(t * 2) * 5, faceR * 0.62, faceR * 0.16, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      break;
    }

    case 'devil': {
      ctx.fillStyle = '#DC2626';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + side * faceR * 0.42, cy - faceR * 0.72);
        ctx.quadraticCurveTo(cx + side * faceR * 0.75, cy - faceR * 1.05, cx + side * faceR * 0.66, cy - faceR * 1.32);
        ctx.quadraticCurveTo(cx + side * faceR * 0.38, cy - faceR * 1.04, cx + side * faceR * 0.2, cy - faceR * 0.8);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }

    case 'bald-shiny':
    case 'bald-classic':
      ctx.translate(cx, cy - faceR * 0.62);
      drawCustomSticker(ctx, lens === 'bald-shiny' ? 'bald-shiny' : 'bald-medium', faceR * 2.15);
      break;

    case 'beard-full':
      ctx.translate(cx, cy + faceR * 0.42);
      drawCustomSticker(ctx, 'beard-full', faceR * 1.78);
      break;

    case 'beard-white':
      ctx.translate(cx, cy + faceR * 0.42);
      drawCustomSticker(ctx, 'beard-white', faceR * 1.78);
      break;

    case 'mustache':
      ctx.translate(cx, cy + faceR * 0.26);
      drawCustomSticker(ctx, 'mustache-curl', faceR * 1.35);
      break;

    case 'bandage':
      ctx.save();
      ctx.translate(cx, cy - faceR * 0.62);
      drawCustomSticker(ctx, 'head-bandage', faceR * 2.1);
      ctx.restore();
      ctx.save();
      ctx.translate(cx + faceR * 0.38, cy + faceR * 0.14);
      drawCustomSticker(ctx, 'face-bandaid', faceR * 0.72);
      ctx.restore();
      break;

    case 'crown':
      ctx.translate(cx, cy - faceR * 0.96);
      drawCustomSticker(ctx, 'crown-gold', faceR * 1.55);
      break;

    case 'pagri':
      ctx.translate(cx, cy - faceR * 0.78);
      drawCustomSticker(ctx, 'pagri-royal', faceR * 2.15);
      break;

    case 'topi':
      ctx.translate(cx, cy - faceR * 0.78);
      drawCustomSticker(ctx, 'topi-white', faceR * 1.85);
      break;

    case 'thug':
      ctx.translate(cx, cy - faceR * 0.1);
      drawCustomSticker(ctx, 'shades-thug', faceR * 1.6);
      break;

    case 'aviator':
      ctx.translate(cx, cy - faceR * 0.1);
      drawCustomSticker(ctx, 'shades-aviator', faceR * 1.6);
      break;

    case 'heart-eyes':
      ctx.font = `${Math.round(faceR * 0.46)}px sans-serif`;
      ctx.fillText('❤️', cx - faceR * 0.34, cy - faceR * 0.1);
      ctx.fillText('❤️', cx + faceR * 0.34, cy - faceR * 0.1);
      break;

    case 'star-eyes':
      ctx.font = `${Math.round(faceR * 0.46)}px sans-serif`;
      ctx.fillText('⭐', cx - faceR * 0.34, cy - faceR * 0.1);
      ctx.fillText('⭐', cx + faceR * 0.34, cy - faceR * 0.1);
      break;

    case 'laser-eyes':
      for (const side of [-1, 1]) {
        const ex = cx + side * faceR * 0.34;
        const ey = cy - faceR * 0.1;
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.92)';
        ctx.lineWidth = 10;
        ctx.shadowColor = '#EF4444';
        ctx.shadowBlur = 20;
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex + side * W * 0.4, H);
        ctx.stroke();
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.arc(ex, ey, 14, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      break;

    case 'clown':
      ctx.translate(cx, cy + faceR * 0.12);
      drawCustomSticker(ctx, 'clown-nose', faceR * 0.65);
      break;

    case 'blush':
      ctx.translate(cx, cy + faceR * 0.12);
      drawCustomSticker(ctx, 'cute-blush', faceR * 1.9);
      break;

    case 'sparkles':
      for (let i = 0; i < 12; i++) {
        const sx = ((i * 97 + t * 25) % W);
        const sy = ((i * 151) % (H * 0.85)) + Math.sin(t * 3 + i) * 14;
        ctx.font = `${Math.round(18 + (i % 3) * 10)}px sans-serif`;
        ctx.fillText('✨', sx, sy);
      }
      break;

    case 'fire-aura':
      for (let i = 0; i < 10; i++) {
        const fx = (W / 9) * i;
        const fy = H - 30 - Math.abs(Math.sin(t * 6 + i)) * 34;
        ctx.font = `${Math.round(faceR * 0.36)}px sans-serif`;
        ctx.fillText('🔥', fx, fy);
      }
      break;

    case 'snow':
      ctx.fillStyle = 'rgba(255,255,255,0.86)';
      for (let i = 0; i < 36; i++) {
        const sx = ((i * 83 + Math.sin(t + i) * 28) % W + W) % W;
        const sy = ((i * 61 + t * (45 + (i % 4) * 18)) % H);
        ctx.beginPath();
        ctx.arc(sx, sy, 3 + (i % 4), 0, Math.PI * 2);
        ctx.fill();
      }
      break;

    case 'party-hats':
      const pIcons = ['🎉', '🎊', '🎈', '⭐', '✨'];
      for (let i = 0; i < 18; i++) {
        const px = ((i * 113 + Math.sin(t * 1.5 + i) * 24) % W + W) % W;
        const py = ((i * 79 + t * 65) % H);
        ctx.font = '26px sans-serif';
        ctx.fillText(pIcons[i % pIcons.length], px, py);
      }
      break;

    case 'rainbow': {
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, 'rgba(255,0,128,0.2)');
      grad.addColorStop(0.5, 'rgba(255,214,0,0.16)');
      grad.addColorStop(1, 'rgba(0,224,255,0.2)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      break;
    }

    case 'vhs': {
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 20px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('PLAY ▶', 24, 40);
      ctx.fillText(new Date().toLocaleDateString('en-GB'), 24, H - 24);
      break;
    }

    case 'polaroid':
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 34;
      ctx.strokeRect(17, 17, W - 34, H - 34);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, H - 108, W, 108);
      ctx.fillStyle = '#1E293B';
      ctx.font = 'italic bold 26px Georgia, serif';
      ctx.fillText('HASSAN SNAP  •  ' + new Date().toLocaleDateString('en-GB'), W / 2, H - 52);
      break;

    case 'gold-frame':
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 22;
      ctx.strokeRect(11, 11, W - 22, H - 22);
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 4;
      ctx.strokeRect(28, 28, W - 56, H - 56);
      break;

    case 'magazine':
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = 'bold 88px Georgia, serif';
      ctx.fillText('STYLE', W / 2, 74);
      ctx.fillStyle = '#FACC15';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('SPECIAL EDITION  •  HASSAN AI CAMERA', W / 2, H - 40);
      break;

    case 'breaking':
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(0, H - 104, W, 52);
      ctx.fillStyle = '#1E3A8A';
      ctx.fillRect(0, H - 52, W, 52);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 26px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('● LIVE  BREAKING NEWS', 24, H - 78);
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('HASSAN AI CAMERA EXCLUSIVE REPORT', 24, H - 26);
      break;

    case 'wanted':
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 24;
      ctx.strokeRect(12, 12, W - 24, H - 24);
      ctx.fillStyle = '#78350F';
      ctx.fillRect(0, 0, W, 86);
      ctx.fillRect(0, H - 86, W, 86);
      ctx.fillStyle = '#FEF3C7';
      ctx.font = 'bold 48px Georgia, serif';
      ctx.fillText('WANTED', W / 2, 44);
      ctx.font = 'bold 30px Georgia, serif';
      ctx.fillText('REWARD: $1,000,000', W / 2, H - 42);
      break;

    case 'eid-frame':
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 18;
      ctx.strokeRect(9, 9, W - 18, H - 18);
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 4;
      ctx.strokeRect(24, 24, W - 48, H - 48);
      ctx.fillStyle = 'rgba(6, 78, 59, 0.85)';
      ctx.fillRect(W / 2 - 170, H - 96, 340, 56);
      ctx.fillStyle = '#FDE047';
      ctx.font = 'bold 28px "Noto Naskh Arabic", sans-serif';
      ctx.fillText('عید مبارک  •  ماشاءاللہ', W / 2, H - 68);
      break;

    case 'heart-frame':
      for (let i = 0; i < 10; i++) {
        const px = 38 + (i / 9) * (W - 76);
        ctx.font = '28px sans-serif';
        ctx.fillText('❤️', px, 34);
        ctx.fillText('💖', px, H - 34);
      }
      break;

    case 'film-strip':
      ctx.fillStyle = '#09090B';
      ctx.fillRect(0, 0, 44, H);
      ctx.fillRect(W - 44, 0, 44, H);
      ctx.fillStyle = '#F8FAFC';
      for (let y = 20; y < H - 20; y += 54) {
        ctx.fillRect(10, y, 24, 30);
        ctx.fillRect(W - 34, y, 24, 30);
      }
      break;
  }
  ctx.restore();
}
