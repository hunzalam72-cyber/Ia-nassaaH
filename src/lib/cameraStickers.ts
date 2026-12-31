export type StickerCategoryId =
  | 'all'
  | 'prank'
  | 'hair'
  | 'beard'
  | 'glasses'
  | 'hearts'
  | 'animals'
  | 'symbols'
  | 'extras';

export interface CameraStickerDef {
  id: string;
  label: string;
  labelUr: string;
  category: Exclude<StickerCategoryId, 'all'>;
  kind: 'emoji' | 'custom';
  value: string; // emoji char OR custom shape key
  defaultScale?: number;
}

export const STICKER_CATEGORIES: Array<{ id: StickerCategoryId; en: string; ur: string }> = [
  { id: 'all', en: 'All (220+)', ur: 'سب (220+)' },
  { id: 'prank', en: 'Bald / Bandage / Prank', ur: 'گنجا / پٹی / مزاحیہ' },
  { id: 'beard', en: 'Beard & Mustache', ur: 'داڑھی اور مونچھ' },
  { id: 'hair', en: 'Caps / Crown / Hair', ur: 'ٹوپی / پگڑی / تاج / بال' },
  { id: 'glasses', en: 'Glasses & Eyes', ur: 'عینک اور آنکھیں' },
  { id: 'hearts', en: 'Hearts / Fire / Party', ur: 'دل / آگ / جشن' },
  { id: 'animals', en: 'Animals & Fun', ur: 'جانور اور کارٹون' },
  { id: 'symbols', en: 'Islamic & Flags', ur: 'اسلامی اور پرچم' },
  { id: 'extras', en: 'More Stickers', ur: 'مزید سٹیکرز' },
];

const CUSTOM_PRANK_STICKERS: CameraStickerDef[] = [
  { id: 'c-bald-light', label: 'Bald Head (Light)', labelUr: 'گنجا سر (گورا)', category: 'prank', kind: 'custom', value: 'bald-light', defaultScale: 1.55 },
  { id: 'c-bald-medium', label: 'Bald Head (Medium)', labelUr: 'گنجا سر (گندمی)', category: 'prank', kind: 'custom', value: 'bald-medium', defaultScale: 1.55 },
  { id: 'c-bald-dark', label: 'Bald Head (Deep)', labelUr: 'گنجا سر (سانولا)', category: 'prank', kind: 'custom', value: 'bald-dark', defaultScale: 1.55 },
  { id: 'c-bald-shiny', label: 'Super Shiny Bald', labelUr: 'چمکتا گنجا ٹکلا', category: 'prank', kind: 'custom', value: 'bald-shiny', defaultScale: 1.6 },
  { id: 'c-bandage-head', label: 'Head Bandage / Patka', labelUr: 'سر کی پٹی / پھٹکا', category: 'prank', kind: 'custom', value: 'head-bandage', defaultScale: 1.7 },
  { id: 'c-bandaid', label: 'Face Band-Aid', labelUr: 'چہرے کی پٹی', category: 'prank', kind: 'custom', value: 'face-bandaid', defaultScale: 0.75 },
  { id: 'c-beard-full', label: 'Full Black Beard', labelUr: 'مکمل کالی داڑھی', category: 'beard', kind: 'custom', value: 'beard-full', defaultScale: 1.35 },
  { id: 'c-beard-white', label: 'Wise White Beard', labelUr: 'سفید بزرگ داڑھی', category: 'beard', kind: 'custom', value: 'beard-white', defaultScale: 1.35 },
  { id: 'c-mustache-royal', label: 'Royal Mustache', labelUr: 'شاہی مونچھیں', category: 'beard', kind: 'custom', value: 'mustache-royal', defaultScale: 1.05 },
  { id: 'c-mustache-curl', label: 'Handlebar Mustache', labelUr: 'تنی ہوئی مونچھیں', category: 'beard', kind: 'custom', value: 'mustache-curl', defaultScale: 1.15 },
  { id: 'c-shades-black', label: 'Thug Life Shades', labelUr: 'کالا چشمہ / ٹھگ لائف', category: 'glasses', kind: 'custom', value: 'shades-thug', defaultScale: 1.35 },
  { id: 'c-shades-aviator', label: 'Gold Aviator', labelUr: 'گولڈن چشمہ', category: 'glasses', kind: 'custom', value: 'shades-aviator', defaultScale: 1.35 },
  { id: 'c-pagri-royal', label: 'Traditional Pagri', labelUr: 'دیسی پگڑی', category: 'hair', kind: 'custom', value: 'pagri-royal', defaultScale: 1.65 },
  { id: 'c-crown-gold', label: 'King Crown', labelUr: 'بادشاہ کا تاج', category: 'hair', kind: 'custom', value: 'crown-gold', defaultScale: 1.3 },
  { id: 'c-topi-white', label: 'White Prayer Cap', labelUr: 'سفید ٹوپی', category: 'hair', kind: 'custom', value: 'topi-white', defaultScale: 1.45 },
  { id: 'c-blush-cute', label: 'Cute Pink Cheeks', labelUr: 'گلابی گال', category: 'prank', kind: 'custom', value: 'cute-blush', defaultScale: 1.35 },
  { id: 'c-black-eye', label: 'Cartoon Bump / Prank', labelUr: 'کارٹون چوٹ پرینک', category: 'prank', kind: 'custom', value: 'prank-bump', defaultScale: 0.7 },
  { id: 'c-red-nose', label: 'Clown Red Nose', labelUr: 'جوکر کی ناک', category: 'prank', kind: 'custom', value: 'clown-nose', defaultScale: 0.55 },
  { id: 'c-tear-drops', label: 'Funny Tears', labelUr: 'ہنسی کے آنسو', category: 'prank', kind: 'custom', value: 'funny-tears', defaultScale: 1.15 },
];

function mkEmojis(
  prefix: string,
  category: Exclude<StickerCategoryId, 'all'>,
  items: string[]
): CameraStickerDef[] {
  return items.map((emoji, idx) => ({
    id: `${prefix}-${idx}`,
    label: emoji,
    labelUr: emoji,
    category,
    kind: 'emoji',
    value: emoji,
    defaultScale: 1,
  }));
}

export const CAMERA_STICKERS: CameraStickerDef[] = [
  ...CUSTOM_PRANK_STICKERS,
  ...mkEmojis('prank', 'prank', [
    '👨‍🦲', '🧑‍🦲', '👩‍🦲', '🤕', '🩹', '🤡', '🤪', '😝', '😜', '🥸',
    '🥶', '🥵', '😱', '🤯', '😵', '😵‍💫', '🤢', '🤮', '🤧', '😷',
    '😈', '👿', '💀', '☠️', '👻', '👽', '👾', '🤖', '💩', '🎃',
    '🎭', '🫦', '👅', '👄', '🦷', '👃', '👂', '🧠', '💪', '🤏',
  ]),
  ...mkEmojis('beard', 'beard', [
    '🧔', '🧔‍♂️', '🎅', '🤶', '🧙', '🧙‍♂️', '🧛', '🧟', '🧞', '🥷',
    '🤠', '👮', '🕵️', '👷', '💂', '🧑‍🌾', '🧑‍🍳', '🧑‍🎓', '🧑‍🎤', '🧑‍⚕️',
  ]),
  ...mkEmojis('hair', 'hair', [
    '👑', '🎩', '🎓', '🧢', '👒', '⛑️', '🪖', '🎀', '💈', '💇',
    '💇‍♂️', '💇‍♀️', '👱', '👱‍♂️', '👱‍♀️', '🧑‍🦰', '🧑‍🦱', '🧑‍🦳', '👳', '👳‍♂️',
    '🧕', '👸', '🤴', '👰', '🤵', '🦸', '🦹', '🧚', '🧜', '🧝',
  ]),
  ...mkEmojis('glasses', 'glasses', [
    '😎', '🕶️', '👓', '🥽', '🤓', '🧐', '👀', '👁️', '😍', '🤩',
    '🥳', '😏', '😒', '🙄', '🤨', '🥺', '😭', '😤', '😠', '😡',
    '🤬', '🥰', '😘', '😚', '🫣', '🤭', '🤫', '🫠', '😴', '🥱',
  ]),
  ...mkEmojis('hearts', 'hearts', [
    '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💖',
    '💗', '💓', '💞', '💕', '💘', '💝', '❤️‍🔥', '🔥', '✨', '⭐',
    '🌟', '💫', '⚡', '💥', '🎉', '🎊', '🎈', '🎁', '🏆', '🥇',
  ]),
  ...mkEmojis('animals', 'animals', [
    '🦁', '🐯', '🐻', '🐼', '🐨', '🐵', '🙈', '🙉', '🙊', '🐶',
    '🐱', '🐭', '🐹', '🐰', '🦊', '🦝', '🐸', '🐮', '🐷', '🦄',
    '🐴', '🦅', '🦉', '🦆', '🐧', '🐔', '🦋', '🐝', '🐞', '🐬',
  ]),
  ...mkEmojis('symbols', 'symbols', [
    '🇵🇰', '🇸🇦', '🇹🇷', '🇦🇪', '🇬🇧', '🇺🇸', '🇨🇳', '🇮🇳', '🇧🇩', '🇦🇫',
    '🌙', '☪️', '🕌', '🕋', '📿', '🤲', '☪', '☀️', '🌈', '☁️',
    '💯', '✅', '❌', '⚠️', '🎵', '🎶', '💎', '🚀', '✈️', '⚽',
  ]),
  ...mkEmojis('extras', 'extras', [
    '🍕', '🍔', '🍟', '🍦', '🍩', '🎂', '☕', '🍵', '🌹', '🌻',
    '🌺', '🌸', '🍀', '🌴', '📸', '🎬', '🎤', '🎧', '📱', '💻',
    '🚗', '🏎️', '🏍️', '🚲', '🎯', '🎮', '🕹️', '🧩', '💵', '💰',
  ]),
];

/**
 * Draws custom vector prank/hair/beard/bandage/glasses overlays cleanly onto a Canvas 2D context.
 * Centered at (0, 0), base nominal size ~100px so scaling/rotation work identically to emojis.
 */
export function drawCustomSticker(ctx: CanvasRenderingContext2D, value: string, size: number) {
  const s = size / 100;
  ctx.save();
  ctx.scale(s, s);

  switch (value) {
    case 'bald-light':
    case 'bald-medium':
    case 'bald-dark':
    case 'bald-shiny': {
      const base =
        value === 'bald-light' ? '#F3CFAF' : value === 'bald-medium' ? '#D6A278' : value === 'bald-dark' ? '#966242' : '#E7BC96';
      const dark =
        value === 'bald-light' ? '#CFA079' : value === 'bald-medium' ? '#A6724D' : value === 'bald-dark' ? '#663E25' : '#B5835A';
      const grad = ctx.createRadialGradient(-18, -28, 6, 0, -4, 62);
      grad.addColorStop(0, '#FFF5E8');
      grad.addColorStop(0.28, base);
      grad.addColorStop(1, dark);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, -6, 52, 40, 0, Math.PI, 0, false);
      ctx.quadraticCurveTo(52, 22, 34, 24);
      ctx.quadraticCurveTo(0, 8, -34, 24);
      ctx.quadraticCurveTo(-52, 22, -52, -6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Glossy specular shine
      ctx.fillStyle = value === 'bald-shiny' ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.52)';
      ctx.beginPath();
      ctx.ellipse(-18, -24, value === 'bald-shiny' ? 16 : 11, 7, -0.45, 0, Math.PI * 2);
      ctx.fill();
      if (value === 'bald-shiny') {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText('✦', -28, -24);
        ctx.fillText('✦', 12, -32);
      }
      break;
    }

    case 'head-bandage': {
      // White medical wrap / patka with subtle red spot
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-56, -24, 112, 38, 18);
      ctx.fill();
      ctx.stroke();

      // Diagonal gauze wraps
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 3;
      for (const x of [-34, -12, 12, 34]) {
        ctx.beginPath();
        ctx.moveTo(x - 8, -22);
        ctx.lineTo(x + 8, 12);
        ctx.stroke();
      }
      // Small cartoon medical red patch / knot
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.ellipse(22, -6, 12, 8, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FCA5A5';
      ctx.beginPath();
      ctx.ellipse(20, -8, 5, 3, 0.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'face-bandaid': {
      ctx.rotate(-0.25);
      ctx.fillStyle = '#F1C27D';
      ctx.strokeStyle = '#B45309';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-42, -16, 84, 32, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FEF3C7';
      ctx.fillRect(-14, -12, 28, 24);
      ctx.fillStyle = '#D97706';
      for (const x of [-32, -24, 24, 32]) {
        for (const y of [-6, 6]) {
          ctx.beginPath();
          ctx.arc(x, y, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }

    case 'beard-full':
    case 'beard-white': {
      const col = value === 'beard-white' ? '#E2E8F0' : '#18181B';
      const hi = value === 'beard-white' ? '#FFFFFF' : '#3F3F46';
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(-48, -22);
      ctx.quadraticCurveTo(-52, 24, -22, 42);
      ctx.quadraticCurveTo(0, 54, 22, 42);
      ctx.quadraticCurveTo(52, 24, 48, -22);
      ctx.lineTo(36, -14);
      ctx.quadraticCurveTo(34, 10, 0, 12);
      ctx.quadraticCurveTo(-34, 10, -36, -14);
      ctx.closePath();
      ctx.fill();
      // Mustache arch on top
      ctx.fillStyle = hi;
      ctx.beginPath();
      ctx.ellipse(-14, -6, 16, 7, -0.15, 0, Math.PI * 2);
      ctx.ellipse(14, -6, 16, 7, 0.15, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'mustache-royal':
    case 'mustache-curl': {
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.bezierCurveTo(-18, -24, -46, -10, -54, value === 'mustache-curl' ? -24 : 8);
      ctx.quadraticCurveTo(-48, 22, -22, 12);
      ctx.quadraticCurveTo(-6, 10, 0, 4);
      ctx.quadraticCurveTo(6, 10, 22, 12);
      ctx.quadraticCurveTo(48, 22, 54, value === 'mustache-curl' ? -24 : 8);
      ctx.bezierCurveTo(46, -10, 18, -24, 0, -4);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'shades-thug': {
      ctx.fillStyle = '#09090B';
      ctx.fillRect(-52, -16, 44, 24);
      ctx.fillRect(8, -16, 44, 24);
      ctx.fillRect(-8, -12, 16, 8);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-44, -12, 8, 4);
      ctx.fillRect(-34, -6, 8, 4);
      ctx.fillRect(16, -12, 8, 4);
      ctx.fillRect(26, -6, 8, 4);
      break;
    }

    case 'shades-aviator': {
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 4;
      const g = ctx.createLinearGradient(0, -18, 0, 20);
      g.addColorStop(0, '#0F172A');
      g.addColorStop(1, '#334155');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(-26, 2, 22, 18, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(26, 2, 22, 18, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-6, -8);
      ctx.lineTo(6, -8);
      ctx.stroke();
      break;
    }

    case 'pagri-royal': {
      ctx.fillStyle = '#065F46';
      ctx.beginPath();
      ctx.ellipse(0, -4, 58, 30, 0, Math.PI, 0, false);
      ctx.quadraticCurveTo(56, 20, 0, 12);
      ctx.quadraticCurveTo(-56, 20, -58, -4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-48, 0);
      ctx.quadraticCurveTo(0, -24, 48, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-36, 12);
      ctx.quadraticCurveTo(0, -12, 36, 12);
      ctx.stroke();
      // Gold crest pin
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(0, -10, 9, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'crown-gold': {
      const cg = ctx.createLinearGradient(0, -34, 0, 26);
      cg.addColorStop(0, '#FEF08A');
      cg.addColorStop(1, '#D97706');
      ctx.fillStyle = cg;
      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-44, 22);
      ctx.lineTo(-50, -22);
      ctx.lineTo(-20, 2);
      ctx.lineTo(0, -34);
      ctx.lineTo(20, 2);
      ctx.lineTo(50, -22);
      ctx.lineTo(44, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(0, 8, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3B82F6';
      ctx.beginPath();
      ctx.arc(-24, 10, 5, 0, Math.PI * 2);
      ctx.arc(24, 10, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'topi-white': {
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 6, 52, 16, 0, 0, Math.PI);
      ctx.lineTo(-52, -16);
      ctx.quadraticCurveTo(0, -34, 52, -16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.5;
      for (let x = -38; x <= 38; x += 12) {
        ctx.beginPath();
        ctx.moveTo(x, -12);
        ctx.lineTo(x, 8);
        ctx.stroke();
      }
      break;
    }

    case 'cute-blush': {
      for (const cx of [-34, 34]) {
        const bg = ctx.createRadialGradient(cx, 0, 2, cx, 0, 22);
        bg.addColorStop(0, 'rgba(244, 63, 94, 0.7)');
        bg.addColorStop(1, 'rgba(244, 63, 94, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(cx, 0, 22, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'prank-bump': {
      ctx.fillStyle = '#F87171';
      ctx.strokeStyle = '#B91C1C';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FECACA';
      ctx.beginPath();
      ctx.ellipse(-7, -8, 8, 5, -0.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'clown-nose': {
      const ng = ctx.createRadialGradient(-8, -8, 3, 0, 0, 24);
      ng.addColorStop(0, '#FCA5A5');
      ng.addColorStop(0.4, '#EF4444');
      ng.addColorStop(1, '#991B1B');
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'funny-tears': {
      ctx.fillStyle = '#38BDF8';
      ctx.strokeStyle = '#0284C7';
      ctx.lineWidth = 2;
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sx * 18, -14);
        ctx.quadraticCurveTo(sx * 46, -6, sx * 42, 24);
        ctx.quadraticCurveTo(sx * 24, 28, sx * 18, -14);
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
  }
  ctx.restore();
}
