import { jsPDF } from 'jspdf';

const URDU_ARABIC_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
const EXAM_PAPER_RE =
  /(exam paper|question paper|model paper|midterm|final exam|total marks|section\s*a|mcq|multiple choice|امتحانی پرچہ|سوالنامہ|پرچہ|کل نمبر|وقت|معروضی|مختصر سوالات|تفصیلی سوالات)/i;

function stripInlineMarkdown(line: string): string {
  return line
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^\s*\*\s+/, '• ')
    .replace(/^\s*-\s+/, '• ')
    .trimEnd();
}

function wrapTextToLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [''];
  const words = trimmed.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (ctx.measureText(word).width > maxWidth) {
        // Hard-break extraordinarily long tokens (e.g. URLs)
        let part = '';
        for (const ch of word) {
          if (ctx.measureText(part + ch).width > maxWidth && part) {
            lines.push(part);
            part = ch;
          } else {
            part += ch;
          }
        }
        current = part;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

function pickTitleFromContent(content: string, fallback: string): string {
  const lines = content.split(/\r?\n/);
  for (const raw of lines) {
    const clean = raw.replace(/^#+\s*/, '').replace(/[*_`]/g, '').trim();
    if (clean.length >= 4) {
      return clean.slice(0, 72);
    }
  }
  return fallback;
}

function sanitizeFileName(title: string): string {
  const ascii = title
    .replace(/[^a-zA-Z0-9\s-_]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .toLowerCase()
    .slice(0, 40);
  return ascii ? `hassan-ai-${ascii}.pdf` : `hassan-ai-document-${Date.now()}.pdf`;
}

export interface ExportPdfOptions {
  content: string;
  title?: string;
  instituteName?: string;
  paperMeta?: string;
  language?: 'en' | 'ur';
  imageUrl?: string;
}

/**
 * Generates a crisp, multi-page A4 PDF using browser native HarfBuzz/RTL text shaping
 * drawn onto offscreen canvases and embedded into jsPDF. Works completely inside iFrames
 * with full Urdu Nastaliq/Arabic RTL + English LTR support and zero window.open calls.
 */
export async function buildPdfArtifact(options: ExportPdfOptions): Promise<PdfArtifact> {
  const { content, language = 'en', imageUrl, instituteName, paperMeta } = options;
  const docIsRtl = URDU_ARABIC_RE.test(content) || language === 'ur';
  const isExamPaper = EXAM_PAPER_RE.test(content) || Boolean(paperMeta);
  const title = (options.title || pickTitleFromContent(content, docIsRtl ? 'حسن اے آئی دستاویز' : 'HASSAN AI Document')).slice(0, 78);

  const PAGE_W = 1240; // ~150 DPI A4 width
  const PAGE_H = 1754; // ~150 DPI A4 height
  const MARGIN_X = 86;
  const HEADER_TOP = 64;
  const FOOTER_H = 74;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;

  const pages: HTMLCanvasElement[] = [];

  const createPage = (isFirst: boolean): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; y: number } => {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    // Subtle crisp top accent stripe
    const grad = ctx.createLinearGradient(0, 0, PAGE_W, 0);
    grad.addColorStop(0, '#4F46E5');
    grad.addColorStop(1, '#0EA5E9');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, PAGE_W, 14);

    let y = HEADER_TOP;

    if (isFirst) {
      // Document header card
      const extraMetaH = instituteName || paperMeta ? 34 : 0;
      const boxH = (isExamPaper ? 186 : 128) + extraMetaH;
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(MARGIN_X, y, CONTENT_W, boxH, 16);
      ctx.fill();
      ctx.stroke();

      const headerRtl = URDU_ARABIC_RE.test(title) || URDU_ARABIC_RE.test(instituteName || '') || docIsRtl;
      ctx.direction = headerRtl ? 'rtl' : 'ltr';
      ctx.textAlign = headerRtl ? 'right' : 'left';
      const anchorX = headerRtl ? PAGE_W - MARGIN_X - 28 : MARGIN_X + 28;

      ctx.fillStyle = '#4F46E5';
      ctx.font = 'bold 20px "Inter", "Segoe UI", system-ui, sans-serif';
      const badgeLabel = instituteName
        ? `${instituteName.slice(0, 48)}  •  ${isExamPaper ? (docIsRtl ? 'امتحانی پرچہ' : 'EXAM PAPER') : 'HASSAN AI'}`
        : isExamPaper
          ? docIsRtl
            ? 'HASSAN AI  •  امتحانی پرچہ / Exam Paper'
            : 'HASSAN AI  •  EXAM / QUESTION PAPER'
          : docIsRtl
            ? 'HASSAN AI  •  مستند دستاویز / PDF'
            : 'HASSAN AI  •  STUDY & DOCUMENT PDF';
      ctx.fillText(badgeLabel, anchorX, y + 36);

      ctx.fillStyle = '#0F172A';
      ctx.font = headerRtl
        ? 'bold 34px "Noto Naskh Arabic", "Noto Nastaliq Urdu", "Segoe UI", system-ui, sans-serif'
        : 'bold 34px "Inter", "Segoe UI", system-ui, sans-serif';
      const titleLines = wrapTextToLines(ctx, title, CONTENT_W - 56);
      ctx.fillText(titleLines[0] || title, anchorX, y + 84);

      let innerY = y + 108;
      if (paperMeta) {
        ctx.fillStyle = '#475569';
        ctx.font = headerRtl
          ? 'bold 20px "Noto Naskh Arabic", "Segoe UI", system-ui, sans-serif'
          : 'bold 20px "Inter", "Segoe UI", system-ui, sans-serif';
        ctx.fillText(paperMeta.slice(0, 96), anchorX, innerY + 12);
        innerY += 32;
      }

      if (isExamPaper) {
        // Fillable student info strip
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(MARGIN_X + 28, innerY + 6);
        ctx.lineTo(PAGE_W - MARGIN_X - 28, innerY + 6);
        ctx.stroke();

        ctx.fillStyle = '#334155';
        ctx.font = docIsRtl
          ? '22px "Noto Naskh Arabic", "Segoe UI", system-ui, sans-serif'
          : '22px "Inter", "Segoe UI", system-ui, sans-serif';
        ctx.direction = docIsRtl ? 'rtl' : 'ltr';
        ctx.textAlign = docIsRtl ? 'right' : 'left';
        const lineText = docIsRtl
          ? 'نام طالب علم: ________________    رول نمبر: ____________    تاریخ: ____________'
          : 'Student Name: ____________________   Roll No: ____________   Date: ____________';
        ctx.fillText(lineText, anchorX, innerY + 46);
      } else {
        ctx.fillStyle = '#64748B';
        ctx.font = '18px "Inter", "Segoe UI", system-ui, sans-serif';
        ctx.direction = 'ltr';
        ctx.textAlign = headerRtl ? 'right' : 'left';
        const dateStr = new Date().toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });
        ctx.fillText(dateStr, anchorX, innerY + 6);
      }
      y += boxH + 34;
    } else {
      ctx.fillStyle = '#94A3B8';
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.font = '18px "Inter", "Segoe UI", system-ui, sans-serif';
      ctx.fillText('HASSAN AI', MARGIN_X, y + 12);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(MARGIN_X, y + 26);
      ctx.lineTo(PAGE_W - MARGIN_X, y + 26);
      ctx.stroke();
      y += 58;
    }

    pages.push(canvas);
    return { canvas, ctx, y };
  };

  let current = createPage(true);
  const ensureSpace = (needed: number) => {
    if (current.y + needed > PAGE_H - FOOTER_H) {
      current = createPage(false);
    }
  };

  // Optional embedded generated image on page 1
  if (imageUrl && imageUrl.startsWith('data:image/')) {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = imageUrl;
      });
      const maxImgW = CONTENT_W;
      const maxImgH = 420;
      const scale = Math.min(maxImgW / img.width, maxImgH / img.height, 1);
      const drawW = Math.round(img.width * scale);
      const drawH = Math.round(img.height * scale);
      ensureSpace(drawH + 28);
      const dx = Math.round((PAGE_W - drawW) / 2);
      current.ctx.drawImage(img, dx, current.y, drawW, drawH);
      current.ctx.strokeStyle = '#CBD5E1';
      current.ctx.lineWidth = 2;
      current.ctx.strokeRect(dx, current.y, drawW, drawH);
      current.y += drawH + 34;
    } catch {
      // Skip image gracefully if decoding fails
    }
  }

  const rawLines = content.split(/\r?\n/);
  let inCodeBlock = false;

  for (const rawLine of rawLines) {
    if (rawLine.trim().startsWith('```')) {
      inCodeBlock = !inCodeBlock;
      current.y += 10;
      continue;
    }

    if (inCodeBlock) {
      const { ctx } = current;
      ctx.font = '20px "JetBrains Mono", "Consolas", "Courier New", monospace';
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      const wrapped = wrapTextToLines(ctx, rawLine || ' ', CONTENT_W - 36);
      for (const wl of wrapped) {
        ensureSpace(32);
        current.ctx.fillStyle = '#F1F5F9';
        current.ctx.fillRect(MARGIN_X, current.y - 22, CONTENT_W, 32);
        current.ctx.fillStyle = '#0F172A';
        current.ctx.font = '20px "JetBrains Mono", "Consolas", "Courier New", monospace';
        current.ctx.direction = 'ltr';
        current.ctx.textAlign = 'left';
        current.ctx.fillText(wl, MARGIN_X + 18, current.y);
        current.y += 30;
      }
      continue;
    }

    const trimmed = rawLine.trim();
    if (!trimmed) {
      current.y += 18;
      continue;
    }

    // Horizontal divider
    if (/^[-*_]{3,}$/.test(trimmed)) {
      ensureSpace(24);
      current.ctx.strokeStyle = '#CBD5E1';
      current.ctx.lineWidth = 2;
      current.ctx.beginPath();
      current.ctx.moveTo(MARGIN_X, current.y + 6);
      current.ctx.lineTo(PAGE_W - MARGIN_X, current.y + 6);
      current.ctx.stroke();
      current.y += 26;
      continue;
    }

    // Heading detection
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = stripInlineMarkdown(headingMatch[2]);
      const lineRtl = URDU_ARABIC_RE.test(headingText);
      const fontSize = level === 1 ? 32 : level === 2 ? 27 : 23;
      const lineHeight = lineRtl ? fontSize + 20 : fontSize + 15;
      current.ctx.font = lineRtl
        ? `bold ${fontSize}px "Noto Naskh Arabic", "Noto Nastaliq Urdu", "Segoe UI", system-ui, sans-serif`
        : `bold ${fontSize}px "Inter", "Segoe UI", system-ui, sans-serif`;

      const wrapped = wrapTextToLines(current.ctx, headingText, CONTENT_W);
      current.y += level === 1 ? 14 : 10;
      for (const wl of wrapped) {
        ensureSpace(lineHeight + 8);
        current.ctx.fillStyle = level === 1 ? '#1E1B4B' : '#312E81';
        current.ctx.direction = lineRtl ? 'rtl' : 'ltr';
        current.ctx.textAlign = lineRtl ? 'right' : 'left';
        current.ctx.font = lineRtl
          ? `bold ${fontSize}px "Noto Naskh Arabic", "Noto Nastaliq Urdu", "Segoe UI", system-ui, sans-serif`
          : `bold ${fontSize}px "Inter", "Segoe UI", system-ui, sans-serif`;
        current.ctx.fillText(wl, lineRtl ? PAGE_W - MARGIN_X : MARGIN_X, current.y + fontSize);
        current.y += lineHeight;
      }
      if (level <= 2) {
        current.ctx.strokeStyle = '#C7D2FE';
        current.ctx.lineWidth = 2;
        current.ctx.beginPath();
        current.ctx.moveTo(MARGIN_X, current.y - 4);
        current.ctx.lineTo(PAGE_W - MARGIN_X, current.y - 4);
        current.ctx.stroke();
        current.y += 10;
      }
      continue;
    }

    // Normal paragraph / bullet / numbered item / table row
    const cleanText = stripInlineMarkdown(trimmed).replace(/\|/g, '  |  ');
    const lineRtl = URDU_ARABIC_RE.test(cleanText);
    const fontSize = lineRtl ? 24 : 22;
    const lineHeight = lineRtl ? 44 : 34;
    const indent = /^[•\-\d]+[\.\)]\s/.test(cleanText) ? 18 : 0;

    current.ctx.font = lineRtl
      ? `${fontSize}px "Noto Naskh Arabic", "Noto Nastaliq Urdu", "Segoe UI", system-ui, sans-serif`
      : `${fontSize}px "Inter", "Segoe UI", system-ui, sans-serif`;

    const wrapped = wrapTextToLines(current.ctx, cleanText, CONTENT_W - indent);
    for (const wl of wrapped) {
      ensureSpace(lineHeight + 6);
      current.ctx.fillStyle = '#1E293B';
      current.ctx.direction = lineRtl ? 'rtl' : 'ltr';
      current.ctx.textAlign = lineRtl ? 'right' : 'left';
      current.ctx.font = lineRtl
        ? `${fontSize}px "Noto Naskh Arabic", "Noto Nastaliq Urdu", "Segoe UI", system-ui, sans-serif`
        : `${fontSize}px "Inter", "Segoe UI", system-ui, sans-serif`;
      const x = lineRtl ? PAGE_W - MARGIN_X - indent : MARGIN_X + indent;
      current.ctx.fillText(wl, x, current.y + fontSize);
      current.y += lineHeight;
    }
    current.y += 4;
  }

  const totalPages = pages.length;
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const previewPages: string[] = [];

  pages.forEach((canvas, idx) => {
    const ctx = canvas.getContext('2d')!;
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, PAGE_H - 58);
    ctx.lineTo(PAGE_W - MARGIN_X, PAGE_H - 58);
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = '18px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.fillText('Generated by HASSAN AI', MARGIN_X, PAGE_H - 28);
    ctx.textAlign = 'right';
    ctx.fillText(`Page ${idx + 1} / ${totalPages}`, PAGE_W - MARGIN_X, PAGE_H - 28);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    if (idx > 0) pdf.addPage();
    pdf.addImage(dataUrl, 'JPEG', 0, 0, 210, 297);
    if (previewPages.length < 30) {
      previewPages.push(dataUrl);
    }
  });

  const filename = sanitizeFileName(title);
  const blob = pdf.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  return {
    blob,
    blobUrl,
    filename,
    pageCount: totalPages,
    previewPages,
  };
}

export interface PdfArtifact {
  blob: Blob;
  blobUrl: string;
  filename: string;
  pageCount: number;
  previewPages: string[];
}

export async function exportMessageToPdf(options: ExportPdfOptions): Promise<string> {
  const artifact = await buildPdfArtifact(options);
  const link = document.createElement('a');
  link.href = artifact.blobUrl;
  link.download = artifact.filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(artifact.blobUrl), 2500);
  return artifact.filename;
}
