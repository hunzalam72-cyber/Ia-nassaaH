import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';
import fs from 'node:fs';
import path from 'node:path';

export const FAST_TEXT_MODEL = 'gemini-3.5-flash-lite';
export const TEXT_MODEL = 'gemini-4-hydrogen';
export const IMAGE_MODEL = 'gemini-3.1-flash-lite-image';
export const VIDEO_MODEL = 'gemini-omni-1.2-flash';
export const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
export const TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';
export const LIVE_VOICE_MODEL = 'gemini-4-live';

// Dedicated module-scope client for Gemini Live API (BidiGenerateContent requires v1beta)
export const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

let paidImageBlockedUntil = 0;
let paidVideoBlockedUntil = 0;
let ttsBlockedUntil = 0;

function getClient(timeoutMs = 20_000) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: timeoutMs,
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

function getBetaClient(timeoutMs = 60_000) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      timeout: timeoutMs,
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

// Fast text helper: uses gemini-3.5-flash-lite for <1s responses and high free-tier quota,
// avoiding multi-minute stalls when gemini-4-hydrogen hits its 20/day free-tier limit.
async function runFastTextInteraction(params: {
  input: string;
  systemInstruction: string;
  responseFormat?: { type: 'text'; mime_type: 'application/json'; schema: Record<string, unknown> };
  timeoutMs?: number;
}) {
  const ai = getClient(params.timeoutMs ?? 22_000);
  try {
    const interaction = await ai.interactions.create({
      model: FAST_TEXT_MODEL,
      input: params.input,
      system_instruction: params.systemInstruction,
      ...(params.responseFormat ? { response_format: params.responseFormat } : {}),
      store: false,
    });
    return { interaction, modelUsed: FAST_TEXT_MODEL };
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    // Fallback to gemini-4-hydrogen with low thinking_level if flash-lite errors transiently
    if (raw.includes('404') || raw.includes('NOT_FOUND') || raw.includes('503')) {
      const interaction = await ai.interactions.create({
        model: TEXT_MODEL,
        input: params.input,
        system_instruction: params.systemInstruction,
        generation_config: { thinking_level: 'low' },
        ...(params.responseFormat ? { response_format: params.responseFormat } : {}),
        store: false,
      });
      return { interaction, modelUsed: TEXT_MODEL };
    }
    throw err;
  }
}

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim().length > 0 && key !== 'MY_GEMINI_API_KEY');
}

export function isPaidVideoEnabled(): boolean {
  return process.env.ENABLE_PAID_VIDEO_API === 'true' && isGeminiConfigured();
}

export function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return {
      status: 503,
      message: 'Gemini API key is not configured on the server. Please add GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'AI rate limit or quota reached for the current API key. Please wait a moment or switch to a paid API key.',
    };
  }
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'The configured Gemini API key does not have permission for this model or is invalid. Check Settings > Secrets.',
    };
  }
  if (raw.includes('404') || raw.includes('NOT_FOUND')) {
    return {
      status: 404,
      message: 'The requested AI model endpoint was not found for this configuration.',
    };
  }
  return {
    status: 502,
    message: raw.length > 220 ? raw.slice(0, 220) + '...' : raw,
  };
}

export async function generateChatResponse(params: {
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  message: string;
  language: 'en' | 'ur';
}): Promise<{ reply: string; modelUsed: string }> {
  const userMessageHasUrdu = /[\u0600-\u06FF]/.test(params.message);
  const langInstruction =
    params.language === 'ur' || userMessageHasUrdu
      ? 'Respond fluently in Urdu (using clear Urdu script) unless the user explicitly asks for English or another language. Keep code snippets, URLs, and mathematical symbols in clean ASCII/English.'
      : 'Respond clearly and thoroughly in English unless the user writes in Urdu, Roman Urdu, or another language, in which case reply fluently in the user’s language.';

  const systemInstruction = `You are HASSAN AI, a deeply knowledgeable, respectful, all-in-one AI assistant capable of answering every legitimate question thoroughly and clearly.
${langInstruction}

CRITICAL SINGLE-SHOT COMPLETE DELIVERY RULE (HIGHEST PRIORITY):
- Whenever the user asks for ANY number of MCQs, short questions, long questions, solved answers, notes, definitions, chapters, or an exam paper (whether 10, 25, 50, 100, or more), you MUST generate **100% of ALL requested items from #1 to the final requested number in ONE single, complete, uninterrupted response**.
- **NEVER** split your answer into "Part 1 / Part 2", "Batch 1", "حصہ اول / حصہ دوم", or multiple turns.
- **NEVER** say "say continue", "write 'next' for more", "مزید کے لیے لکھیں", "باقی اگلے حصے میں", or truncate/skip items with "..." / "etc.".
- Keep formatting crisp, compact, and direct—skip unnecessary introductory chatter and closing essays so the ENTIRE requested set fits cleanly in one response.
- **MCQs Answer Placement**: For MCQs, always place the exact **Answer / جواب** directly beneath each MCQ (immediately after option D). If the user requests bilingual (English + Urdu) output, place **English on top**, **Urdu directly below**, and **Answer / جواب** right underneath each MCQ.

Core Capabilities & Guidelines:
1. **Universal Knowledge**: Answer questions on every topic—daily life, business, science, history, technology, coding, health basics, agriculture, cooking, recipes, translation, creative writing, and general knowledge.
2. **Islamic Knowledge & Guidance**: Answer Islamic questions (Quran, Hadith, Seerah, pillars of Islam, duas, Islamic history, fiqh basics, namaz, roza, zakat, halal/haram principles) respectfully, accurately, and neutrally. Mention authentic context where known; never fabricate Quranic verses or Hadith references. For sensitive personal legal rulings (fatwas), politely note that the user should also verify with a qualified local scholar/mufti.
3. **Education, Study Notes & Exam Papers**: When asked to study, explain, make notes, or create an **exam paper / test / question paper / quiz**, deliver a **complete, print-ready document in one go** formatted cleanly with:
   - Paper Title, Subject, Class/Grade, Suggested Time & Total Marks
   - Section A: Objective / MCQs (with A, B, C, D options and the Answer / جواب right below each MCQ unless the user specifically asks for answers at the end)
   - Section B: ALL requested Short Questions (complete with answers when requested)
   - Section C: ALL requested Long / Detailed Questions (complete with answers when requested)
4. **PDF Requests**: Whenever the user asks for a PDF, booklet, notes PDF, or printable paper, produce complete, well-structured Markdown content ready to export as a PDF, and briefly remind them they can tap the **Download PDF / پی ڈی ایف ڈاؤن لوڈ** button directly below the message to save it instantly as an A4 PDF file.
5. **Images & Explicit Image Refusal**: If the user explicitly asks NOT to create/generate an image (e.g. "تصویر نہ بنائیں", "no image", "don't make an image"), respect that completely and reply with text only. Never encourage or generate harmful, abusive, or prohibited imagery—politely decline if asked.
6. **Formatting**: Use clean Markdown headings, numbered lists, bullet points, and fenced code blocks where helpful. Keep explanations clear, complete, and easy to read aloud.`;

  const conversationTurns: string[] = [];
  for (const turn of params.history.slice(-14)) {
    const label = turn.role === 'user' ? 'User' : 'HASSAN AI';
    conversationTurns.push(`${label}: ${turn.content}`);
  }
  conversationTurns.push(`User: ${params.message}`);

  const fullInput =
    params.history.length > 0
      ? `Previous conversation context:\n${conversationTurns.join('\n\n')}\n\nRespond to the latest User message completely in one single reply without splitting into parts.`
      : params.message;

  const { interaction, modelUsed } = await runFastTextInteraction({
    input: fullInput,
    systemInstruction,
    timeoutMs: 120_000,
  });

  // Collect text from all model_output steps so nothing is ever truncated
  let collected = '';
  if (Array.isArray(interaction.steps)) {
    for (const step of interaction.steps) {
      if (step.type === 'model_output' && Array.isArray(step.content)) {
        for (const c of step.content) {
          if (c.type === 'text' && c.text) {
            collected += c.text;
          }
        }
      }
    }
  }
  const text = (collected.trim() || interaction.output_text?.trim() || '').trim();
  if (!text) {
    throw new Error('The AI model returned an empty response.');
  }
  return { reply: text, modelUsed };
}

export function cleanTextForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^[ \t]*[-*+•]\s+/gm, '')
    .replace(/^[ \t]*\d+\.\s+/gm, '')
    .replace(/[#*_~>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function generateSpokenVoiceReply(params: {
  transcript: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  language: 'en' | 'ur';
}): Promise<{ reply: string; modelUsed: string }> {
  const langInstruction =
    params.language === 'ur'
      ? 'Mirror the caller’s exact language and tone: respond in warm, natural spoken Urdu script (or English if the caller spoke in English). Keep replies crisp and human—usually 1 to 3 natural spoken sentences like a real phone conversation.'
      : 'Mirror the caller’s exact language and tone: respond in natural spoken English, or natural Urdu if the caller spoke in Urdu or Roman Urdu. Keep replies crisp and human—usually 1 to 3 natural spoken sentences like a real phone conversation.';

  const systemInstruction = `You are HASSAN AI speaking live on a phone call with the user. ${langInstruction} CRITICAL: Never use Markdown formatting, asterisks, hashtags, bullet points, code fences, or URLs—write plain, natural spoken sentences only.`;

  const turns = Array.isArray(params.history) ? params.history.slice(-10) : [];
  const contextLines = turns.map((t) => `${t.role === 'user' ? 'User' : 'HASSAN AI'}: ${t.content}`);
  contextLines.push(`User: ${params.transcript}`);

  const fullInput =
    turns.length > 0
      ? `Ongoing voice conversation:\n${contextLines.join('\n')}\n\nReply aloud to the latest User message.`
      : params.transcript;

  const { interaction, modelUsed } = await runFastTextInteraction({
    input: fullInput,
    systemInstruction,
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('The AI model returned an empty spoken response.');
  }
  return { reply: cleanTextForSpeech(raw), modelUsed };
}

export async function generateToolOutput(params: {
  toolId: string;
  inputs: Record<string, string>;
  language: 'en' | 'ur';
}): Promise<{ output: string; modelUsed: string }> {
  const { toolId, inputs, language } = params;
  const outputLangNote =
    language === 'ur'
      ? 'Write the explanatory text and output in Urdu unless a specific target language (such as English) is requested in the inputs.'
      : 'Write clearly in English unless Urdu or another target language is explicitly requested in the inputs.';

  const promptsByTool: Record<string, { system: string; prompt: string }> = {
    writer: {
      system: `You are an expert editorial writer for HASSAN AI. Produce publication-ready writing with clear structure, strong hooks, and engaging prose. ${outputLangNote}`,
      prompt: `Content Type: ${inputs.contentType || 'Article'}\nTopic: ${inputs.topic || ''}\nTone: ${inputs.tone || 'Professional'}\nTarget Audience: ${inputs.audience || 'General Readers'}\nTarget Length: ${inputs.length || 'Medium (600 words)'}\nAdditional Instructions: ${inputs.notes || 'None'}`,
    },
    coding: {
      system: `You are a senior software engineer for HASSAN AI. Provide clean, well-commented, production-safe code, clear explanations, and edge-case awareness. Always use fenced markdown code blocks.`,
      prompt: `Programming Language: ${inputs.programmingLanguage || 'JavaScript / TypeScript'}\nTask Type: ${inputs.taskType || 'Generate Code'}\nRequest / Code Snippet:\n${inputs.prompt || ''}`,
    },
    translator: {
      system: `You are an expert multilingual translator specializing in Urdu, English, Arabic, and international languages. Preserve tone, idioms, and exact meaning. Provide the translation first, followed by brief cultural/grammar notes if helpful.`,
      prompt: `Source Language: ${inputs.sourceLanguage || 'Auto-detect'}\nTarget Language: ${inputs.targetLanguage || 'Urdu'}\nStyle / Tone: ${inputs.tone || 'Natural & Fluent'}\nText to Translate:\n${inputs.text || ''}`,
    },
    study: {
      system: `You are HASSAN AI Study & Assessment Master — an expert teacher, examiner, and paper setter for schools, colleges, boards (Punjab/BISE, Federal, Sindh, KPK, O/A Level), and universities.
Language Rule: ${
        inputs.outputLanguage === 'Urdu'
          ? 'Write everything clearly in fluent Urdu script (keep formulas, symbols, and code in ASCII/English).'
          : inputs.outputLanguage === 'English'
            ? 'Write everything clearly in English.'
            : inputs.outputLanguage === 'Bilingual'
              ? `Write STRICT BILINGUAL output — ENGLISH ON TOP, URDU DIRECTLY BELOW IT for EVERY question, EVERY option (A, B, C, D), and EVERY answer!
Exact bilingual format example:
**1. Which gas do plants absorb during photosynthesis?**
۱۔ پودے ضیائی تالیف کے دوران کون سی گیس جذب کرتے ہیں؟
- **A)** Oxygen / آکسیجن
- **B)** Carbon Dioxide / کاربن ڈائی آکسائیڈ
- **C)** Nitrogen / نائٹروجن
- **D)** Hydrogen / ہائیڈروجن
${inputs.answerPlacement === 'inline' ? '**Answer / جواب:** **B) Carbon Dioxide / کاربن ڈائی آکسائیڈ**' : ''}`
              : outputLangNote
      }
Accuracy Rules:
- Produce COMPLETE, ready-to-print academic content. Never skip, summarize, or write "..." / "continue similarly" — write every single requested MCQ, question, option, and answer in full.
- For **Exam Papers**: Format cleanly with Institute Name (if provided), Paper Title, Subject, Class/Grade, Board/Curriculum, Time Allowed, Total Marks, Clear Instructions, **Section A (Objective / MCQs with A, B, C, D options)**, **Section B (Short Questions with marks)**, **Section C (Long / Detailed Questions with marks)**${inputs.answerPlacement === 'inline' ? ', placing the **Answer / جواب** directly below each MCQ' : ', and a clearly separated **Answer Key / Marking Scheme** at the end when requested'}.
- For **MCQs**: Number items sequentially starting from ${Number(inputs.startNumber || 1) || 1}. Each MCQ must have 4 distinct options (A, B, C, D). ${
        inputs.includeAnswerKey === 'no'
          ? 'Do NOT include answers.'
          : inputs.answerPlacement === 'end'
            ? `Include a complete Answer Key${inputs.includeExplanations === 'yes' ? ' with concise explanations' : ''} at the end.`
            : `CRITICAL: Place the **exact Answer / جواب** DIRECTLY BELOW EACH MCQ immediately after option D (MCQ #1 followed by Answer #1, MCQ #2 followed by Answer #2, etc. — do NOT push all answers to the end!)${inputs.includeExplanations === 'yes' ? ' along with a short 1-line explanation in English (and Urdu directly below when Bilingual)' : ''}.`
      }
- For **Study Notes / Flashcards**: Organize with clean Markdown headings, key definitions, formulas, bullet takeaways, and easy examples.
- For **Study Q&A**: Answer any academic question (Biodiversity & Conservation, Environmental Science, Botany, Zoology, Microbiology, Biochemistry, Entrepreneurship, Commerce, Business Law, Accounting, Auditing, HRM, Money & Banking, Math, Physics, Chemistry, Biology, Computer Science, AI/ICT, Data Structures, Islamiyat, Pakistan Studies, Urdu, English, Expository Writing, Quantitative Reasoning, Education, Sociology, Psychology, Political Science, Economics, Research Methodology, etc.) accurately step-by-step.
- **Strict Fact-Check Rule (ADP / BS / B.A / B.Sc / B.Com / B.Ed / LLB / Inter / Matric / HEC Standard)**: Before finalizing each MCQ, verify the correct option letter matches the exact factual answer (especially Biodiversity & Conservation terms like in-situ/ex-situ, IUCN Red List, Ramsar Convention, endemic species, Pakistan national parks; Entrepreneurship terms like SWOT/SMEDA/MVP/break-even; accounting equations; laws/Acts; CS/IT layers/SQL/Big-O; and Islamic/Pakistan Studies dates). Never label the wrong option letter.
- Use clean Markdown so it exports cleanly to PDF.`,
      prompt: (() => {
        const task = inputs.studyTask || inputs.mode || 'Detailed Study Notes';
        const lines: string[] = [
          `Task / Mode: ${task}`,
          `Subject: ${inputs.subject || 'General'}`,
          `Topic / Chapter / Question: ${inputs.topic || ''}`,
          `Class / Level: ${inputs.level || 'High School / Matric'}`,
        ];
        if (inputs.board) lines.push(`Board / Curriculum: ${inputs.board}`);
        if (inputs.instituteName) lines.push(`School / Academy Name: ${inputs.instituteName}`);
        if (inputs.paperType) lines.push(`Paper Type: ${inputs.paperType}`);
        if (inputs.timeAllowed) lines.push(`Time Allowed: ${inputs.timeAllowed}`);
        if (inputs.totalMarks) lines.push(`Total Marks: ${inputs.totalMarks}`);
        if (inputs.difficulty) lines.push(`Difficulty Level: ${inputs.difficulty}`);
        if (inputs.mcqCount) lines.push(`Exact Number of MCQs to Write: ${inputs.mcqCount} (starting at #${Number(inputs.startNumber || 1) || 1})`);
        if (inputs.shortCount) lines.push(`Exact Number of Short Questions: ${inputs.shortCount}`);
        if (inputs.longCount) lines.push(`Exact Number of Long Questions: ${inputs.longCount}`);
        if (inputs.includeAnswerKey) lines.push(`Include Answer Key: ${inputs.includeAnswerKey}`);
        if (inputs.answerPlacement) lines.push(`Answer Placement: ${inputs.answerPlacement === 'inline' ? 'Directly BELOW each MCQ (NOT at the end)' : 'Grouped at the end'}`);
        if (inputs.includeExplanations) lines.push(`Include Short Explanations for Answers: ${inputs.includeExplanations}`);
        if (inputs.notes) lines.push(`Additional Instructions: ${inputs.notes}`);
        return lines.join('\n');
      })(),
    },
    business: {
      system: `You are a strategic business consultant for HASSAN AI. Deliver practical, numbers-oriented, actionable plans without fluff. ${outputLangNote}`,
      prompt: `Deliverable Type: ${inputs.mode || 'Business Plan'}\nBusiness / Idea: ${inputs.idea || ''}\nIndustry & Market: ${inputs.industry || 'Technology / Services'}\nStage & Budget Context: ${inputs.budget || 'Early-stage / Lean'}`,
    },
    social: {
      system: `You are a social media strategist for HASSAN AI. Write platform-native posts with strong hooks, clear CTAs, and relevant hashtags. ${outputLangNote}`,
      prompt: `Platform: ${inputs.platform || 'Instagram'}\nOutput Type: ${inputs.outputType || 'Captions & Hashtags'}\nTopic / Product: ${inputs.topic || ''}\nBrand Voice: ${inputs.tone || 'Authentic & Modern'}`,
    },
    youtube: {
      system: `You are a YouTube growth strategist and scriptwriter for HASSAN AI. Optimize for retention, clarity, and search discoverability. ${outputLangNote}`,
      prompt: `Video Topic: ${inputs.topic || ''}\nOutput Needed: ${inputs.outputType || 'Complete Video Package (Titles, Description, Script, Thumbnail Ideas)'}\nTarget Audience: ${inputs.audience || 'General Tech / Creators'}\nChannel Style: ${inputs.tone || 'Engaging & Informative'}`,
    },
    logo: {
      system: `You are a brand identity and logo director for HASSAN AI. Provide distinct logo concepts, geometric symbol breakdowns, typography pairings, color hex palettes, and detailed vector/image design prompts. ${outputLangNote}`,
      prompt: `Brand Name: ${inputs.brandName || ''}\nIndustry: ${inputs.industry || ''}\nDesign Style: ${inputs.style || 'Minimalist Geometric'}\nPreferred Colors: ${inputs.colors || 'Navy, Indigo, Slate'}\nBrand Values / Tagline: ${inputs.notes || ''}`,
    },
    resume: {
      system: `You are a career coach and ATS resume specialist for HASSAN AI. Transform user details into achievement-driven, action-verb-led CV content formatted cleanly in Markdown.`,
      prompt: `Full Name: ${inputs.fullName || ''}\nTarget Job Title: ${inputs.targetRole || ''}\nYears of Experience & Background:\n${inputs.experience || ''}\nKey Skills: ${inputs.skills || ''}\nEducation: ${inputs.education || ''}`,
    },
    email: {
      system: `You are an executive communication assistant for HASSAN AI. Write concise, clear, persuasive emails with a compelling subject line. ${outputLangNote}`,
      prompt: `Email Purpose: ${inputs.purpose || 'Professional Outreach'}\nRecipient: ${inputs.recipient || 'Hiring Manager / Client'}\nTone: ${inputs.tone || 'Polite & Professional'}\nKey Points to Include:\n${inputs.keyPoints || ''}`,
    },
    summarizer: {
      system: `You are a precision summarization engine for HASSAN AI. Never invent facts outside the provided text. ${outputLangNote}`,
      prompt: `Summary Format: ${inputs.format || 'Key Bullet Points & Executive Summary'}\nSummary Length: ${inputs.length || 'Concise'}\nSource Text:\n${inputs.text || ''}`,
    },
    math: {
      system: `You are a mathematics professor for HASSAN AI. Solve problems carefully step-by-step, verify calculations, state formulas clearly, and highlight the final answer. ${outputLangNote}`,
      prompt: `Math Level: ${inputs.level || 'High School / College'}\nProblem:\n${inputs.problem || ''}`,
    },
  };

  const config = promptsByTool[toolId];
  if (!config) {
    throw new Error(`Unsupported tool ID: ${toolId}`);
  }

  const { interaction, modelUsed } = await runFastTextInteraction({
    input: config.prompt,
    systemInstruction: config.system,
    timeoutMs: toolId === 'study' ? 120_000 : 45_000,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('The AI model returned an empty response.');
  }
  return { output: text, modelUsed };
}

function concatWavDataUrls(dataUrls: string[], pauseMs = 0): string | null {
  const valid = dataUrls.filter((u) => typeof u === 'string' && u.startsWith('data:audio/'));
  if (valid.length === 0) return null;
  if (valid.length === 1) return valid[0];

  try {
    let fmtChunk: Buffer | null = null;
    let byteRate = 48000;
    const pcmChunks: Buffer[] = [];
    let totalPcmLength = 0;

    for (const url of valid) {
      const commaIdx = url.indexOf(',');
      if (commaIdx === -1) continue;
      const buf = Buffer.from(url.slice(commaIdx + 1), 'base64');
      if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
        continue;
      }

      let offset = 12;
      let chunkFmt: Buffer | null = null;
      let chunkData: Buffer | null = null;
      while (offset + 8 <= buf.length) {
        const chunkId = buf.toString('ascii', offset, offset + 4);
        const chunkSize = buf.readUInt32LE(offset + 4);
        const bodyStart = offset + 8;
        const bodyEnd = Math.min(buf.length, bodyStart + chunkSize);
        if (chunkId === 'fmt ') {
          chunkFmt = buf.subarray(bodyStart, bodyEnd);
        } else if (chunkId === 'data') {
          chunkData = buf.subarray(bodyStart, bodyEnd);
        }
        offset = bodyStart + chunkSize + (chunkSize % 2);
      }

      if (chunkFmt && chunkData && chunkData.length > 0) {
        if (!fmtChunk) {
          fmtChunk = chunkFmt;
          if (chunkFmt.length >= 16) {
            byteRate = Math.max(8000, chunkFmt.readUInt32LE(8));
          }
          pcmChunks.push(chunkData);
          totalPcmLength += chunkData.length;
        } else if (fmtChunk.equals(chunkFmt)) {
          if (pauseMs > 0) {
            const rawPauseBytes = Math.round((byteRate * pauseMs) / 1000);
            const alignedPauseBytes = rawPauseBytes - (rawPauseBytes % 2);
            if (alignedPauseBytes > 0) {
              pcmChunks.push(Buffer.alloc(alignedPauseBytes));
              totalPcmLength += alignedPauseBytes;
            }
          }
          pcmChunks.push(chunkData);
          totalPcmLength += chunkData.length;
        }
      }
    }

    if (!fmtChunk || pcmChunks.length === 0) {
      return valid[0];
    }

    const header = Buffer.alloc(12 + 8 + fmtChunk.length + 8);
    header.write('RIFF', 0, 'ascii');
    header.writeUInt32LE(4 + (8 + fmtChunk.length) + (8 + totalPcmLength), 4);
    header.write('WAVE', 8, 'ascii');
    header.write('fmt ', 12, 'ascii');
    header.writeUInt32LE(fmtChunk.length, 16);
    fmtChunk.copy(header, 20);
    const dataHeaderOffset = 20 + fmtChunk.length;
    header.write('data', dataHeaderOffset, 'ascii');
    header.writeUInt32LE(totalPcmLength, dataHeaderOffset + 4);

    const combined = Buffer.concat([header, ...pcmChunks]);
    return `data:audio/wav;base64,${combined.toString('base64')}`;
  } catch {
    return valid[0];
  }
}

function getWavDurationSec(dataUrl: string | null | undefined): number {
  if (!dataUrl || !dataUrl.startsWith('data:audio/')) return 0;
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return 0;
    const buf = Buffer.from(dataUrl.slice(commaIdx + 1), 'base64');
    if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF') return 0;
    let offset = 12;
    let byteRate = 48000;
    let dataSize = 0;
    while (offset + 8 <= buf.length) {
      const id = buf.toString('ascii', offset, offset + 4);
      const sz = buf.readUInt32LE(offset + 4);
      const bodyStart = offset + 8;
      if (id === 'fmt ' && sz >= 16 && bodyStart + 16 <= buf.length) {
        byteRate = Math.max(8000, buf.readUInt32LE(bodyStart + 8));
      } else if (id === 'data') {
        dataSize = Math.min(sz, buf.length - bodyStart);
      }
      offset = bodyStart + sz + (sz % 2);
    }
    return dataSize > 0 ? Number((dataSize / byteRate).toFixed(2)) : 0;
  } catch {
    return 0;
  }
}

const WATERMARKED_IMAGE_DOMAINS = [
  'alamy.com',
  'alamy.',
  'shutterstock.com',
  'shutterstock.',
  'dreamstime.com',
  'dreamstime.',
  'istockphoto.com',
  'istockphoto.',
  '123rf.com',
  'gettyimages.',
  'depositphotos.com',
  'vecteezy.com',
  'megapixl.com',
  'bigstockphoto.com',
  'canstockphoto.com',
  'stockadobe',
  'stock.adobe.com',
  'fiverr-res.cloudinary.com',
  'alamy.com',
  'alamy.',
  'pngtree.com',
  'printabletree.com',
  'pinterest.',
  'lookaside.fbsbx.com',
  'lookaside.instagram.com',
  'tenor.com',
  'giphy.com',
  'karousell.com',
];

function buildRoleFallbackQuery(
  actorRole: string | undefined,
  visualStyle: 'human-realistic' | 'cartoon' | 'anime',
  rawQuery: string
): string {
  const isMaulviOrScholar = /maulvi|imam|scholar|mullah|qari|haji|sheikh|elder.*beard|mosque.*elder|مولوی|امام|عالم|بزرگ|حاجی/i.test(
    rawQuery
  );
  if (visualStyle === 'cartoon') {
    if (actorRole === 'woman' || actorRole === 'girl') return '3d pixar cartoon girl woman character smiling movie still';
    if (actorRole === 'elder') return '3d pixar animated wise old man grandfather character';
    if (actorRole === 'boy') return '3d pixar animated boy kid hero character smiling';
    return '3d pixar animated movie main character expressive face';
  }
  if (visualStyle === 'anime') {
    if (actorRole === 'woman' || actorRole === 'girl') return 'anime movie female main character portrait expressive';
    if (actorRole === 'elder') return 'anime movie wise elder man character portrait';
    return 'anime movie main character expressive portrait';
  }
  if (isMaulviOrScholar) return 'elderly muslim man white beard mosque';
  if (actorRole === 'elder') return 'elderly south asian man portrait';
  if (actorRole === 'woman') return 'south asian woman smiling portrait';
  if (actorRole === 'girl') return 'young smiling girl portrait';
  if (actorRole === 'boy') return 'young boy smiling portrait';
  return 'real man smiling portrait';
}

const imagePoolCache = new Map<string, { ts: number; urls: string[] }>();
let lastDdgFetchAt = 0;

async function fetchScoredDdgPool(
  fullQ: string,
  visualStyle: 'human-realistic' | 'cartoon' | 'anime',
  aspectRatio: '16:9' | '9:16' | '1:1',
  queryKeywords: string[]
): Promise<string[]> {
  const waitMs = Math.max(0, 1_100 - (Date.now() - lastDdgFetchAt));
  if (waitMs > 0) {
    await new Promise((res) => setTimeout(res, waitMs));
  }
  lastDdgFetchAt = Date.now();

  const ddgHeaders = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    'Accept-Language': 'en-US,en;q=0.9',
  };
  const initRes = await fetch(
    `https://duckduckgo.com/?q=${encodeURIComponent(fullQ)}&iax=images&ia=images`,
    { headers: ddgHeaders, signal: AbortSignal.timeout(6_000) }
  );
  const initHtml = await initRes.text();
  const vqdMatch =
    initHtml.match(/vqd=([0-9-]+)/) ||
    initHtml.match(/vqd='([^']+)'/) ||
    initHtml.match(/vqd="([^"]+)"/);
  if (!vqdMatch?.[1]) return [];

  const apiRes = await fetch(
    `https://duckduckgo.com/i.js?l=us-en&o=json&q=${encodeURIComponent(fullQ)}&vqd=${encodeURIComponent(vqdMatch[1])}&p=1`,
    {
      headers: { ...ddgHeaders, Referer: 'https://duckduckgo.com/' },
      signal: AbortSignal.timeout(6_000),
    }
  );
  if (apiRes.status !== 200) return [];
  const json = (await apiRes.json()) as {
    results?: Array<{ title?: string; image?: string; width?: number; height?: number }>;
  };

  const wantLandscape = aspectRatio !== '9:16';
  const humanRejectRe =
    /\b(cartoon|pixar|disney|anime|manga|drawing|sketch|coloring|calendar|sticker|vector|clipart|comic|meme|gif|logo|icon|wallpaper|printable|silhouette|avatar|emoji)\b/i;
  const cartoonRejectRe =
    /\b(calendar|coloring|black and white|sketch|printable|logo|icon|worksheet|banner|text template|coupon)\b/i;
  const cartoonPreferRe = /\b(cartoon|3d|pixar|disney|animated|animation|render|cgi|illustration|character)\b/i;
  const animePreferRe = /\b(anime|manga|ghibli|animated|cel|character)\b/i;

  return (Array.isArray(json.results) ? json.results : [])
    .map((item) => {
      const url = String(item.image || '').trim();
      const title = String(item.title || '').trim();
      const w = Number(item.width || 0);
      const h = Number(item.height || 0);
      if (!url.startsWith('https://')) return null;
      const lowUrl = url.toLowerCase();
      const hay = `${title} ${lowUrl}`.toLowerCase();
      if (WATERMARKED_IMAGE_DOMAINS.some((b) => lowUrl.includes(b))) return null;
      if (/\.(svg|gif|avif)(\?|$)/i.test(lowUrl)) return null;
      if (visualStyle === 'human-realistic' && humanRejectRe.test(hay)) return null;
      if ((visualStyle === 'cartoon' || visualStyle === 'anime') && cartoonRejectRe.test(hay)) return null;
      if ((w > 0 && w < 420) || (h > 0 && h < 300)) return null;

      let score = 0;
      for (const kw of queryKeywords) {
        if (hay.includes(kw)) score += 3;
      }
      if (visualStyle === 'cartoon' && cartoonPreferRe.test(hay)) score += 12;
      if (visualStyle === 'anime' && animePreferRe.test(hay)) score += 12;
      if (
        visualStyle === 'human-realistic' &&
        /(portrait|man|woman|elder|boy|girl|beard|muslim|maulvi|farmer|smiling|face|person|people|mosque|teacher)/.test(
          hay
        )
      ) {
        score += 6;
      }
      if (
        lowUrl.includes('images.pexels.com') ||
        lowUrl.includes('images.unsplash.com') ||
        lowUrl.includes('images.stockcake.com') ||
        lowUrl.includes('cdn.pixabay.com')
      ) {
        score += 6;
      } else if (lowUrl.includes('img.freepik.com') || lowUrl.includes('media.craiyon.com')) {
        score += 4;
      }
      if (w > 0 && h > 0) {
        if (wantLandscape && w >= h) score += 4;
        if (!wantLandscape && h >= w) score += 4;
      }
      if (w >= 900) score += 2;
      return { url, score };
    })
    .filter((x): x is { url: string; score: number } => Boolean(x))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.url);
}

async function fetchOpenversePool(
  query: string,
  visualStyle: 'human-realistic' | 'cartoon' | 'anime',
  aspectRatio: '16:9' | '9:16' | '1:1'
): Promise<string[]> {
  try {
    const category = visualStyle === 'human-realistic' ? 'photograph' : 'illustration';
    const aspectParam = aspectRatio === '9:16' ? '&aspect_ratio=tall' : '&aspect_ratio=wide';
    const cleanQ = query
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !['pixar', 'disney', 'photo', 'realistic', 'film', 'scene', 'still', 'movie'].includes(w.toLowerCase()))
      .slice(0, 4)
      .join(' ');
    if (!cleanQ) return [];
    const r = await fetch(
      `https://api.openverse.org/v1/images/?q=${encodeURIComponent(cleanQ)}&page_size=20&category=${category}${aspectParam}`,
      {
        headers: { 'User-Agent': 'HassanAIStudio/1.0' },
        signal: AbortSignal.timeout(7_000),
      }
    );
    if (!r.ok) return [];
    const json = (await r.json()) as { results?: Array<{ url?: string; width?: number; height?: number }> };
    return (Array.isArray(json.results) ? json.results : [])
      .map((item) => {
        const url = String(item.url || '').trim();
        const w = Number(item.width || 0);
        const h = Number(item.height || 0);
        if (!url.startsWith('https://')) return null;
        const low = url.toLowerCase();
        if (WATERMARKED_IMAGE_DOMAINS.some((b) => low.includes(b))) return null;
        if (/\.(svg|gif|avif)(\?|$)/i.test(low)) return null;
        if ((w > 0 && w < 420) || (h > 0 && h < 300)) return null;
        return url;
      })
      .filter((x): x is string => Boolean(x));
  } catch {
    return [];
  }
}

async function downloadSafeRaster(url: string): Promise<string | null> {
  try {
    const ir = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        Accept: 'image/webp,image/jpeg,image/png,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(5_500),
    });
    const ct = (ir.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    // Strictly Canvas & WebCodecs-safe formats only
    if (!ir.ok || (ct !== 'image/jpeg' && ct !== 'image/png' && ct !== 'image/webp')) return null;
    const buf = Buffer.from(await ir.arrayBuffer());
    if (buf.length < 8_000 || buf.length > 3_500_000) return null;
    return `data:${ct};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

async function fetchPexelsPool(
  query: string,
  aspectRatio: '16:9' | '9:16' | '1:1'
): Promise<string[]> {
  const apiKey = process.env.PEXELS_API_KEY?.trim();
  if (!apiKey) return [];
  try {
    const orientation = aspectRatio === '9:16' ? 'portrait' : aspectRatio === '1:1' ? 'square' : 'landscape';
    const r = await fetch(
      `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=15&orientation=${orientation}`,
      {
        headers: { Authorization: apiKey },
        signal: AbortSignal.timeout(6_000),
      }
    );
    if (!r.ok) return [];
    const j = (await r.json()) as { photos?: Array<{ src?: { large2x?: string; large?: string } }> };
    return (Array.isArray(j.photos) ? j.photos : [])
      .map((p) => p.src?.large2x || p.src?.large || '')
      .filter((u) => u.startsWith('https://'));
  } catch {
    return [];
  }
}

async function fetchPixabayPool(
  query: string,
  visualStyle: 'human-realistic' | 'cartoon' | 'anime',
  aspectRatio: '16:9' | '9:16' | '1:1'
): Promise<string[]> {
  const apiKey = process.env.PIXABAY_API_KEY?.trim();
  if (!apiKey) return [];
  try {
    const imageType = visualStyle === 'human-realistic' ? 'photo' : 'illustration';
    const orientation = aspectRatio === '9:16' ? 'vertical' : 'horizontal';
    const r = await fetch(
      `https://pixabay.com/api/?key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(query)}&image_type=${imageType}&orientation=${orientation}&per_page=15&safesearch=true`,
      { signal: AbortSignal.timeout(6_000) }
    );
    if (!r.ok) return [];
    const j = (await r.json()) as { hits?: Array<{ largeImageURL?: string; webformatURL?: string }> };
    return (Array.isArray(j.hits) ? j.hits : [])
      .map((h) => h.largeImageURL || h.webformatURL || '')
      .filter((u) => u.startsWith('https://'));
  } catch {
    return [];
  }
}

async function fetchBeatImagesBatch(params: {
  count: number;
  query: string;
  characterSearchQuery?: string;
  characterAppearance?: string;
  actorRole?: string;
  visualStyle: 'human-realistic' | 'cartoon' | 'anime';
  aspectRatio: '16:9' | '9:16' | '1:1';
  usedUrls?: Set<string>;
  fallbackSeed?: number;
}): Promise<string[]> {
  const { width: svgW, height: svgH } = getSvgDimensions(params.aspectRatio);
  const desired = Math.max(1, params.count);
  const results: string[] = [];
  const used = params.usedUrls || new Set<string>();

  // 1) Try custom AI pixel image generation if Paid key is active (8s fast timeout so Free Tier fails cleanly)
  if (process.env.ENABLE_PAID_IMAGE_API !== 'false' && Date.now() > paidImageBlockedUntil) {
    try {
      const ai = getClient(8_000);
      const subjectPrefix = params.characterAppearance
        ? `Prominent medium shot clearly showing the main character: ${params.characterAppearance}. `
        : '';
      const stylePrompt =
        params.visualStyle === 'cartoon'
          ? `${subjectPrefix}${params.query}, Pixar 3D animated movie frame, expressive face, vibrant lighting`
          : params.visualStyle === 'anime'
            ? `${subjectPrefix}${params.query}, high-budget anime film still, expressive main character`
            : `${subjectPrefix}${params.query}, authentic photorealistic cinema film still, real human character face clearly visible`;
      const imgInt = await ai.interactions.create({
        model: IMAGE_MODEL,
        input: stylePrompt,
        response_format: { type: 'image', aspect_ratio: params.aspectRatio === '9:16' ? '9:16' : '16:9' },
        store: false,
      });
      if (imgInt.output_image?.data) {
        results.push(`data:${imgInt.output_image.mime_type || 'image/png'};base64,${imgInt.output_image.data}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('429') || msg.includes('Free Tier') || msg.includes('limit: 0')) {
        paidImageBlockedUntil = Date.now() + 60 * 60_000;
      }
    }
  }

  // 2) Clean multi-source pool: Pexels/Pixabay (when configured) -> single-request DDG -> Openverse
  const styleSuffix =
    params.visualStyle === 'cartoon'
      ? '3d pixar cartoon'
      : params.visualStyle === 'anime'
        ? 'anime character'
        : 'realistic photo portrait';
  const primaryQ = (params.characterSearchQuery || '').trim();
  const roleFallbackQ = buildRoleFallbackQuery(
    params.actorRole,
    params.visualStyle,
    `${primaryQ} ${params.characterAppearance || ''} ${params.query}`
  );
  const poolQ = primaryQ ? `${primaryQ} ${styleSuffix}` : roleFallbackQ;
  const cacheKey = `${params.visualStyle}|${params.aspectRatio}|${poolQ.toLowerCase()}`;
  const queryKeywords = `${primaryQ} ${roleFallbackQ}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !['the', 'and', 'with', 'for', 'photo', 'realistic', 'film', 'scene', 'still', 'movie', 'character'].includes(w));

  let candidateUrls: string[] = [];
  const cached = imagePoolCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 10 * 60_000 && cached.urls.length >= desired) {
    candidateUrls = cached.urls;
  } else {
    const [pexelsUrls, pixabayUrls] = await Promise.all([
      params.visualStyle === 'human-realistic'
        ? fetchPexelsPool(primaryQ || roleFallbackQ, params.aspectRatio)
        : Promise.resolve([]),
      fetchPixabayPool(primaryQ || roleFallbackQ, params.visualStyle, params.aspectRatio),
    ]);
    candidateUrls = Array.from(new Set([...pexelsUrls, ...pixabayUrls]));

    if (candidateUrls.length < desired + 1) {
      try {
        const ddgUrls = await fetchScoredDdgPool(poolQ, params.visualStyle, params.aspectRatio, queryKeywords);
        candidateUrls = Array.from(new Set([...candidateUrls, ...ddgUrls]));
      } catch {
        // Continue to Openverse fallback
      }
    }
    if (candidateUrls.length < desired + 1 && roleFallbackQ && roleFallbackQ.toLowerCase() !== poolQ.toLowerCase()) {
      try {
        const retryUrls = await fetchScoredDdgPool(roleFallbackQ, params.visualStyle, params.aspectRatio, queryKeywords);
        candidateUrls = Array.from(new Set([...candidateUrls, ...retryUrls]));
      } catch {
        // Keep whatever we have
      }
    }
    if (candidateUrls.length < desired + 1) {
      const ovUrls = await fetchOpenversePool(primaryQ || roleFallbackQ, params.visualStyle, params.aspectRatio);
      candidateUrls = Array.from(new Set([...candidateUrls, ...ovUrls]));
    }
    if (candidateUrls.length > 0) {
      if (imagePoolCache.size > 60) imagePoolCache.clear();
      imagePoolCache.set(cacheKey, { ts: Date.now(), urls: candidateUrls });
    }
  }

  // Download unique highest-scoring images in parallel directly from CDNs
  const freshPool = candidateUrls.filter((u) => !used.has(u)).slice(0, Math.max(desired * 3, 14));
  const downloadBatchSize = 6;
  for (let i = 0; i < freshPool.length && results.length < desired; i += batchOffset(downloadBatchSize)) {
    const chunk = freshPool.slice(i, i + downloadBatchSize);
    chunk.forEach((u) => used.add(u));
    const settled = await Promise.all(chunk.map((u) => downloadSafeRaster(u)));
    for (const dataUrl of settled) {
      if (dataUrl && results.length < desired) {
        results.push(dataUrl);
      }
    }
  }

  // If external sources are unavailable/throttled, serve real high-resolution bundled character frames
  // matching the exact requested role & style (never blank hills or flat SVG silhouettes!)
  if (results.length === 0) {
    const bundled = pickBundledCharacterFrames({
      visualStyle: params.visualStyle,
      actorRole: params.actorRole,
      contextHint: `${params.characterSearchQuery || ''} ${params.characterAppearance || ''} ${params.query}`,
    });
    for (const dataUrl of bundled) {
      if (dataUrl && results.length < desired) {
        results.push(dataUrl);
      }
    }
  }
  if (results.length === 0) {
    for (let i = 0; i < desired; i++) {
      const svg = buildFallbackSceneSvg(
        svgW,
        svgH,
        (params.fallbackSeed ?? 0) + i,
        params.visualStyle,
        params.actorRole,
        `${params.characterAppearance || ''} ${params.query}`
      );
      results.push(`data:image/svg+xml;base64,${Buffer.from(svg, 'utf-8').toString('base64')}`);
    }
  }
  const uniqueLen = results.length;
  while (results.length < desired) {
    results.push(results[results.length % uniqueLen]);
  }
  return results.slice(0, desired);
}

const localCharacterCache = new Map<string, string>();
const BUNDLED_CHARACTER_FILES = {
  maulviSpeaking: 'char_maulvi_speaking_1797672825394.jpg',
  maulviTeaching: 'char_maulvi_teaching_1797672827018.jpg',
  humanMan: 'char_human_man_speaking_1797672825610.jpg',
  humanWoman: 'char_human_woman_speaking_1797672826111.jpg',
  cartoonGirl: 'char_cartoon_girl_speaking_1797672825783.jpg',
  cartoonElder: 'char_cartoon_elder_speaking_1797672827391.jpg',
} as const;

function loadBundledCharacterDataUrl(filename: string): string | null {
  if (localCharacterCache.has(filename)) {
    return localCharacterCache.get(filename)!;
  }
  try {
    const filePath = path.resolve(process.cwd(), 'src', 'assets', 'images', filename);
    if (!fs.existsSync(filePath)) return null;
    const buf = fs.readFileSync(filePath);
    if (buf.length < 1000) return null;
    const dataUrl = `data:image/jpeg;base64,${buf.toString('base64')}`;
    localCharacterCache.set(filename, dataUrl);
    return dataUrl;
  } catch {
    return null;
  }
}

function pickBundledCharacterFrames(params: {
  visualStyle: 'human-realistic' | 'cartoon' | 'anime';
  actorRole?: string;
  contextHint: string;
}): string[] {
  const hint = `${params.actorRole || ''} ${params.contextHint}`.toLowerCase();
  const isMaulviOrElder =
    /maulvi|imam|scholar|mosque|qari|haji|sheikh|mullah|elder|grandfather|baba|old man|wise man|مولوی|مسجد|عالم|بزرگ|بابا|دادا|نانا/i.test(
      hint
    );
  const isFemale =
    /woman|girl|mother|sister|daughter|lady|female|wife|aunt|zara|ayesha|fatima|sara|ammi|بچی|لڑکی|عورت|ماں|بہن|بیٹی|خاتون|زہرہ|عائشہ|فاطمہ/i.test(
      hint
    );

  let orderedKeys: Array<keyof typeof BUNDLED_CHARACTER_FILES>;
  if (params.visualStyle === 'cartoon' || params.visualStyle === 'anime') {
    orderedKeys = isMaulviOrElder
      ? ['cartoonElder', 'cartoonGirl']
      : isFemale
        ? ['cartoonGirl', 'cartoonElder']
        : ['cartoonElder', 'cartoonGirl'];
  } else {
    orderedKeys = isMaulviOrElder
      ? ['maulviSpeaking', 'maulviTeaching']
      : isFemale
        ? ['humanWoman']
        : ['humanMan'];
  }

  const out: string[] = [];
  for (const key of orderedKeys) {
    const url = loadBundledCharacterDataUrl(BUNDLED_CHARACTER_FILES[key]);
    if (url) out.push(url);
  }
  return out;
}

function batchOffset(n: number): number {
  return Math.max(1, n);
}

async function fetchRealSceneMedia(params: {
  query: string;
  visualStyle: 'human-realistic' | 'cartoon' | 'anime';
  aspectRatio: '16:9' | '9:16' | '1:1';
  characterAppearance?: string;
  characterSearchQuery?: string;
  actorRole?: string;
  usedUrls?: Set<string>;
  fallbackSeed?: number;
}): Promise<string> {
  const imgs = await fetchBeatImagesBatch({
    count: 1,
    query: params.query,
    characterSearchQuery: params.characterSearchQuery,
    characterAppearance: params.characterAppearance,
    actorRole: params.actorRole,
    visualStyle: params.visualStyle,
    aspectRatio: params.aspectRatio,
    usedUrls: params.usedUrls,
    fallbackSeed: params.fallbackSeed,
  });
  return imgs[0];
}

function buildFallbackSceneSvg(
  width: number,
  height: number,
  seedIdx: number,
  visualStyle: string,
  actorRole?: string,
  contextHint = ''
): string {
  const isMaulvi = /maulvi|imam|scholar|mosque|qari|haji|sheikh|مولوی|مسجد|عالم|بزرگ/i.test(contextHint);
  const palettes =
    visualStyle === 'cartoon'
      ? [
          ['#0F2942', '#1D4ED8', '#38BDF8', '#FDE047'],
          ['#2E1065', '#7C3AED', '#F472B6', '#FBBF24'],
          ['#064E3B', '#059669', '#34D399', '#FEF08A'],
        ]
      : [
          ['#090D16', '#1E293B', '#B45309', '#F59E0B'],
          ['#04201A', '#064E3B', '#0F766E', '#5EEAD4'],
          ['#18181B', '#3F3F46', '#7C2D12', '#FDBA74'],
        ];
  const p = palettes[seedIdx % palettes.length];
  const cx = Math.round(width * (seedIdx % 2 === 0 ? 0.5 : seedIdx % 3 === 0 ? 0.44 : 0.56));
  const headY = Math.round(height * 0.34);
  const headR = Math.round(Math.min(width, height) * (visualStyle === 'cartoon' ? 0.13 : 0.105));
  const shoulderY = headY + Math.round(headR * 1.15);
  const skinColor = visualStyle === 'cartoon' ? '#FBD3A4' : '#D9A77B';
  const robeColor = isMaulvi ? '#F1F5F9' : actorRole === 'woman' || actorRole === 'girl' ? '#0F766E' : '#1E293B';
  const robeShadow = isMaulvi ? '#CBD5E1' : '#0F172A';
  const hasBeard = isMaulvi || actorRole === 'elder';
  const hasCap = isMaulvi;
  const hasScarf = actorRole === 'woman' || actorRole === 'girl';
  const archPath = isMaulvi
    ? `<path d="M${Math.round(width * 0.16)} ${height} V${Math.round(height * 0.36)} Q${Math.round(width * 0.16)} ${Math.round(height * 0.1)} ${Math.round(width * 0.5)} ${Math.round(height * 0.08)} Q${Math.round(width * 0.84)} ${Math.round(height * 0.1)} ${Math.round(width * 0.84)} ${Math.round(height * 0.36)} V${height} Z" fill="none" stroke="${p[3]}" stroke-opacity="0.22" stroke-width="6"/>`
    : '';
  const beardSvg = hasBeard
    ? `<path d="M${cx - headR * 0.82} ${headY + headR * 0.12} Q${cx} ${headY + headR * 1.45} ${cx + headR * 0.82} ${headY + headR * 0.12} Q${cx} ${headY + headR * 0.65} ${cx - headR * 0.82} ${headY + headR * 0.12} Z" fill="${actorRole === 'elder' || isMaulvi ? '#E2E8F0' : '#334155'}"/>`
    : '';
  const capSvg = hasCap
    ? `<path d="M${cx - headR * 0.96} ${headY - headR * 0.25} Q${cx} ${headY - headR * 1.35} ${cx + headR * 0.96} ${headY - headR * 0.25} Z" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="2"/>`
    : '';
  const scarfSvg = hasScarf
    ? `<path d="M${cx - headR * 1.15} ${headY + headR * 1.1} Q${cx - headR * 1.15} ${headY - headR * 1.18} ${cx} ${headY - headR * 1.18} Q${cx + headR * 1.15} ${headY - headR * 1.18} ${cx + headR * 1.15} ${headY + headR * 1.1} Q${cx} ${headY + headR * 1.5} ${cx - headR * 1.15} ${headY + headR * 1.1} Z" fill="#115E59"/>`
    : '';
  const armOffset = (seedIdx % 3 === 0 ? -1 : 1) * Math.round(headR * 0.35);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="bg-${seedIdx}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${p[0]}" />
        <stop offset="55%" stop-color="${p[1]}" />
        <stop offset="100%" stop-color="${p[2]}" />
      </linearGradient>
      <radialGradient id="rim-${seedIdx}" cx="${Math.round((cx / width) * 100)}%" cy="32%" r="45%">
        <stop offset="0%" stop-color="${p[3]}" stop-opacity="0.52" />
        <stop offset="100%" stop-color="${p[3]}" stop-opacity="0" />
      </radialGradient>
      <linearGradient id="robe-${seedIdx}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${robeColor}" />
        <stop offset="100%" stop-color="${robeShadow}" />
      </linearGradient>
    </defs>
    <rect width="${width}" height="${height}" fill="url(#bg-${seedIdx})" />
    <circle cx="${cx}" cy="${Math.round(height * 0.34)}" r="${Math.round(width * 0.36)}" fill="url(#rim-${seedIdx})" />
    ${archPath}
    <path d="M${cx - headR * 2.2} ${height} Q${cx - headR * 2.0} ${shoulderY} ${cx} ${shoulderY} Q${cx + headR * 2.0} ${shoulderY} ${cx + headR * 2.2} ${height} Z" fill="url(#robe-${seedIdx})" />
    <rect x="${cx - Math.round(headR * 0.34)}" y="${headY + Math.round(headR * 0.55)}" width="${Math.round(headR * 0.68)}" height="${Math.round(headR * 0.8)}" rx="${Math.round(headR * 0.2)}" fill="${skinColor}" />
    ${scarfSvg}
    <circle cx="${cx}" cy="${headY}" r="${headR}" fill="${skinColor}" />
    ${capSvg}
    ${beardSvg}
    <circle cx="${cx - Math.round(headR * 0.32)}" cy="${headY - Math.round(headR * 0.08)}" r="${Math.round(headR * (visualStyle === 'cartoon' ? 0.14 : 0.09))}" fill="#0F172A" />
    <circle cx="${cx + Math.round(headR * 0.32)}" cy="${headY - Math.round(headR * 0.08)}" r="${Math.round(headR * (visualStyle === 'cartoon' ? 0.14 : 0.09))}" fill="#0F172A" />
    <path d="M${cx - Math.round(headR * 0.24)} ${headY + Math.round(headR * 0.28)} Q${cx} ${headY + Math.round(headR * 0.44)} ${cx + Math.round(headR * 0.24)} ${headY + Math.round(headR * 0.28)}" fill="none" stroke="#7C2D12" stroke-width="${Math.round(headR * 0.07)}" stroke-linecap="round" />
    <ellipse cx="${cx + armOffset}" cy="${shoulderY + Math.round(headR * 1.15)}" rx="${Math.round(headR * 0.48)}" ry="${Math.round(headR * 0.32)}" fill="${skinColor}" opacity="0.85" />
  </svg>`;
}

function selectStoryVoiceProfile(params: {
  topic: string;
  tone: string;
  requestedVoice?: string;
  language: 'en' | 'ur';
}): { voice: string; direction: string; moodLabel: string } {
  const combined = `${params.topic} ${params.tone}`.toLowerCase();
  const isAllowedSpecific = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'].includes(params.requestedVoice || '');

  const isMaulviOrWise =
    /مولوی|عالم|علماء|امام|مسجد|اسلام|قرآن|حدیث|نیکی|نصیحت|سبق|بزرگ|بابا|دادا|دعا|نماز|روزہ|ایمان|حلال|توبہ|maulvi|molvi|imam|scholar|mosque|islam|quran|hadith|elder|moral|spiritual|wise|sermon|dua/.test(
      combined
    );
  const isKidsOrCartoon =
    /کارٹون|بچوں|خرگوش|شیر|جنگل|پری|دوست|مزاحیہ|cartoon|kids|pixar|anime|rabbit|lion|forest|funny|fairy/.test(combined);
  const isWarmFamily =
    /ماں|بیٹی|بہن|عورت|خاندان|گھر|محبت|دکھ|جذبات|گاؤں|mother|sister|daughter|woman|family|love|emotional|village|heartfelt/.test(
      combined
    );
  const isActionDrama =
    /جنگ|بادشاہ|بہادر|کامیابی|سفر|خطرناک|خوف|ڈراؤنی|action|battle|king|brave|hero|success|thriller|horror|documentary|luxury/.test(
      combined
    );

  if (isMaulviOrWise) {
    return {
      voice: isAllowedSpecific ? params.requestedVoice! : 'Charon',
      moodLabel: params.language === 'ur' ? 'مؤثر و باوقار بیان (مولوی / بزرگ انداز)' : 'Wise & Respectful Scholar Voice',
      direction:
        params.language === 'ur'
          ? 'آپ ایک شفیق، باوقار اور گہری آواز والے اردو عالم / بزرگ (مولوی صاحب) ہیں۔ بالکل سنیما کی کہانی کی طرح نہایت پرسکون، جذباتی، صاف اور دل میں اتر جانے والے لہجے میں، قدرتی ٹھہراؤ کے ساتھ یہ متن بالکل ویسے ہی پڑھ کر سنائیں۔ کوئی اضافی سلام یا تبصرہ نہ کریں۔'
          : 'Speak like a warm, deeply respectful, wise elder scholar narrating a heartfelt film story. Use calm pacing, heartfelt emotion, clear pronunciation, and natural pauses. Read strictly word-for-word with no extra greetings.',
    };
  }
  if (isKidsOrCartoon) {
    return {
      voice: isAllowedSpecific ? params.requestedVoice! : 'Puck',
      moodLabel: params.language === 'ur' ? 'زندہ دل کارٹون کہانی آواز' : 'Lively Cartoon Story Voice',
      direction:
        params.language === 'ur'
          ? 'آپ ایک زندہ دل، خوش مزاج اور پُرجوش کہانی گو ہیں۔ بالکل 3D کارٹون فلم کی طرح اظہارِ جذبات اور صاف آواز میں یہ کہانی پڑھ کر سنائیں۔ کوئی اضافی بات شامل نہ کریں۔'
          : 'Read aloud like an expressive, lively, joyful animated film narrator bringing cartoon characters to life. Read strictly word-for-word with no extra greetings.',
    };
  }
  if (isWarmFamily) {
    return {
      voice: isAllowedSpecific ? params.requestedVoice! : 'Zephyr',
      moodLabel: params.language === 'ur' ? 'نرم اور جذباتی کہانی آواز' : 'Warm Emotional Story Voice',
      direction:
        params.language === 'ur'
          ? 'آپ ایک نرم دل، شفیق اور جذباتی فلمی راوی ہیں۔ کہانی کے ہر لفظ کو محسوس کرتے ہوئے، صاف اور دلکش انداز میں پڑھ کر سنائیں۔ کوئی اضافی بات شامل نہ کریں۔'
          : 'Read aloud with warmth, gentle emotion, and heartfelt film-style narration. Read strictly word-for-word with no extra greetings.',
    };
  }
  if (isActionDrama) {
    return {
      voice: isAllowedSpecific ? params.requestedVoice! : 'Fenrir',
      moodLabel: params.language === 'ur' ? 'دمدار سنیما ایکشن آواز' : 'Bold Cinematic Action Voice',
      direction:
        params.language === 'ur'
          ? 'آپ ایک بااثر، گہری اور پُرعزم فلمی راوی ہیں۔ بالکل سنیما کی فلم کی طرح جاندار اور صاف انداز میں پڑھ کر سنائیں۔ کوئی اضافی بات شامل نہ کریں۔'
          : 'Read aloud like a bold, cinematic movie narrator with dramatic clarity and natural pacing. Read strictly word-for-word with no extra greetings.',
    };
  }

  return {
    voice: isAllowedSpecific ? params.requestedVoice! : 'Charon',
    moodLabel: params.language === 'ur' ? 'فلمی کہانی راوی آواز' : 'Cinema Story Narrator',
    direction:
      params.language === 'ur'
        ? 'آپ ایک بہترین پروفیشنل اردو فلمی راوی ہیں۔ کہانی کے مزاج اور جذبات کے عین مطابق، صاف اور قدرتی انداز میں پڑھ کر سنائیں۔ کوئی اضافی سلام یا تبصرہ شامل نہ کریں۔'
        : 'Read aloud like a natural, expressive professional movie storyteller matching the mood of the script. Read strictly word-for-word with no extra greetings.',
  };
}

export async function generateVideoStudioPackage(params: {
  topic: string;
  platform: string;
  duration: string;
  tone: string;
  language: 'en' | 'ur';
  voice?: string;
  includeVoiceover?: boolean;
  visualStyle?: 'auto' | 'human-realistic' | 'cartoon' | 'anime';
}) {
  const isTenMinuteFull = /10\s*min/i.test(params.duration);
  const isFiveMinute = /5\s*min/i.test(params.duration);
  const isThreeMinute = /3\s*min/i.test(params.duration);
  const isTwoMinute = /2\s*min/i.test(params.duration);
  const beatCount = isTenMinuteFull ? 12 : isFiveMinute ? 10 : isThreeMinute ? 8 : isTwoMinute ? 6 : 4;
  const wordsPerBeat = isTenMinuteFull ? '32 to 42' : isFiveMinute ? '28 to 36' : '24 to 32';

  const voiceProfile = selectStoryVoiceProfile({
    topic: params.topic,
    tone: params.tone,
    requestedVoice: params.voice,
    language: params.language,
  });

  const requestedStyle = params.visualStyle || 'auto';
  const styleInstruction =
    requestedStyle === 'cartoon'
      ? 'Set visualStyle to "cartoon". The character must look like a vibrant expressive 3D cartoon character.'
      : requestedStyle === 'anime'
        ? 'Set visualStyle to "anime" with rich expressive animated cinema aesthetics.'
        : requestedStyle === 'human-realistic'
          ? 'Set visualStyle to "human-realistic". Depict authentic ORIGINAL real-world humans (e.g., Pakistani Maulvi/elder, father, mother, youth, child) in cinematic film lighting — NO fake cartoon overlays.'
          : 'Default visualStyle to "human-realistic" with authentic original real-world humans unless the user explicitly asks for cartoon or anime.';
  const langNote =
    params.language === 'ur'
      ? 'STRICT OUTPUT LANGUAGE: URDU. Even if the user topic is written in English or Roman Urdu, write title, logline, visualDescription, fullScript, thumbnailConcept, speakerName, and every beat text in fluent, heartfelt, movie-grade natural Urdu script (اردو). Keep aiVideoPrompt, actionCue, and character metadata in clear English.'
      : 'STRICT OUTPUT LANGUAGE: ENGLISH. Even if the user topic is written in Urdu or Roman Urdu, translate and adapt the entire story, title, logline, visualDescription, fullScript, thumbnailConcept, speakerName, and every beat text into fluent, natural, cinematic, movie-grade English (no Urdu script in spoken dialogue or captions).';

  const { interaction } = await runFastTextInteraction({
    input: `Create ONE SINGLE CONTINUOUS MOVIE VIDEO with ORIGINAL REALISTIC CHARACTERS WHO SPEAK THEIR OWN ORIGINAL DIALOGUE (NOT flat third-person narrator summary!) for:\nTopic: ${params.topic}\nPlatform: ${params.platform}\nTarget Duration: ${params.duration}\nTone/Style: ${params.tone}\nRequested Visual Style: ${requestedStyle}\n${styleInstruction}\n\nIMPORTANT:\n- Depict authentic ORIGINAL characters (real humans matching the story's age, clothing, face, and culture) clearly visible across ALL shots.\n- EXACT CHARACTER IDENTITY & NAME: Extract or create authentic original character names (e.g., "مولوی احمد", "بابا رحیم", "علی", "فاطمہ", "Zara", "Ahmed"). Set characterName to the lead speaking character.\n- Write **spoken original dialogue** inside storyBeats! Have the original character(s) speak directly in their own natural voice, emotions, and real reasoning (first-person dialogue, heartfelt speech, or natural back-and-forth conversation between 1–2 characters when the story fits).\n- Write characterAppearance in clear English describing the lead character's authentic face, age, clothing, and expression so EVERY shot looks like real cinema.\n- Write characterSearchQuery as a short 4–7 word CHARACTER-FIRST English search query starting with the real person/character.\n- Write storyBeats as EXACTLY ${beatCount} seamlessly connected moments forming ONE continuous movie. Each beat MUST have:\n  * speakerName: exact name of the original character speaking THIS line (e.g., "مولوی احمد", "علی", "امی جان").\n  * speakerRole: one of "man", "woman", "boy", "girl", "elder", or "narrator".\n  * speakerVoice: pick the voice that matches THIS character's age/gender: "Charon" (wise elder/maulvi/deep father), "Puck" (boy/young energetic speaker), "Zephyr" (warm mother/woman/girl), "Fenrir" (bold heroic man/leader), "Kore" (balanced narrator/young adult).\n  * text: the character's EXACT spoken dialogue (${wordsPerBeat} words) in the target language, pure spoken words with natural pauses (NO speaker prefix like "Ali:" or numbers inside text!).\n  * visualQuery: UNIQUE 5–8 word CHARACTER-FIRST English image search query showing THIS speaking character's face, expression, and action.\n  * actionDescription: short 1–3 word action label (e.g., "speaking", "explaining", "smiling", "gesturing", "praying").\n  * cameraMotion: one of "zoom-in", "zoom-out", "pan-left", "pan-right", "kinetic-action" (vary across beats).\n${langNote}`,
    systemInstruction:
      'You are an award-winning Movie Director & Dialogue Writer. Output valid JSON matching the exact schema. Always foreground authentic ORIGINAL realistic human characters (unless cartoon/anime is explicitly requested) who speak their OWN heartfelt original dialogue directly in their own character voice! Assign speakerName, speakerRole, and speakerVoice accurately for every single beat so different characters speak in genuinely distinct voices. actionCue must be one of: hero-push, pan-left, pan-right, zoom-out, kinetic-action. visualStyle must be: human-realistic, cartoon, or anime. actorRole must be: man, woman, boy, girl, elder, or narrator. characterAction must be: talking, walking, gesturing, celebrating, working, or thinking. characterMood must be: happy, warm, serious, excited, or determined.',
    responseFormat: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          logline: { type: 'string' },
          visualDescription: { type: 'string' },
          cameraAngle: { type: 'string' },
          aiVideoPrompt: { type: 'string' },
          thumbnailConcept: { type: 'string' },
          characterName: { type: 'string' },
          characterAppearance: { type: 'string' },
          characterSearchQuery: { type: 'string' },
          actionCue: { type: 'string' },
          visualStyle: { type: 'string' },
          actorRole: { type: 'string' },
          characterAction: { type: 'string' },
          characterMood: { type: 'string' },
          storyBeats: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                speakerName: { type: 'string' },
                speakerRole: { type: 'string' },
                speakerVoice: { type: 'string' },
                text: { type: 'string' },
                visualQuery: { type: 'string' },
                actionDescription: { type: 'string' },
                cameraMotion: { type: 'string' },
              },
              required: ['speakerName', 'speakerRole', 'speakerVoice', 'text', 'visualQuery', 'actionDescription', 'cameraMotion'],
            },
          },
        },
        required: [
          'title',
          'logline',
          'visualDescription',
          'cameraAngle',
          'aiVideoPrompt',
          'thumbnailConcept',
          'characterName',
          'characterAppearance',
          'characterSearchQuery',
          'actionCue',
          'visualStyle',
          'actorRole',
          'characterAction',
          'characterMood',
          'storyBeats',
        ],
      },
    },
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('Failed to generate single continuous video script.');
  }
  const parsed = JSON.parse(raw) as {
    title: string;
    logline: string;
    visualDescription: string;
    cameraAngle: string;
    aiVideoPrompt: string;
    thumbnailConcept: string;
    characterName?: string;
    characterAppearance?: string;
    characterSearchQuery?: string;
    actionCue?: string;
    visualStyle?: 'human-realistic' | 'cartoon' | 'anime';
    actorRole?: 'man' | 'woman' | 'boy' | 'girl' | 'elder' | 'narrator';
    characterAction?: 'talking' | 'walking' | 'gesturing' | 'celebrating' | 'working' | 'thinking';
    characterMood?: 'happy' | 'warm' | 'serious' | 'excited' | 'determined';
    storyBeats?: Array<{
      speakerName?: string;
      speakerRole?: 'man' | 'woman' | 'boy' | 'girl' | 'elder' | 'narrator';
      speakerVoice?: string;
      text?: string;
      visualQuery?: string;
      actionDescription?: string;
      cameraMotion?: string;
    }>;
    narrationBeats?: string[];
  };

  const VALID_VOICES = new Set(['Charon', 'Puck', 'Zephyr', 'Fenrir', 'Kore']);
  const resolveBeatVoice = (
    explicitVoice: string | undefined,
    role: string | undefined
  ): string => {
    const manual = params.voice && params.voice !== 'auto' && VALID_VOICES.has(params.voice) ? params.voice : null;
    if (explicitVoice && VALID_VOICES.has(explicitVoice)) return explicitVoice;
    if (role === 'elder') return 'Charon';
    if (role === 'boy') return 'Puck';
    if (role === 'woman' || role === 'girl') return 'Zephyr';
    if (role === 'man') return 'Fenrir';
    return manual || voiceProfile.voice;
  };
  const normalizeRole = (
    r: string | undefined
  ): 'man' | 'woman' | 'boy' | 'girl' | 'elder' | 'narrator' => {
    if (r === 'man' || r === 'woman' || r === 'boy' || r === 'girl' || r === 'elder' || r === 'narrator') {
      return r;
    }
    return parsed.actorRole || 'elder';
  };

  const isPortrait =
    params.platform.toLowerCase().includes('tiktok') || params.platform.toLowerCase().includes('reel');
  const motionCycle: Array<'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'kinetic-action'> = [
    'zoom-in',
    'pan-left',
    'kinetic-action',
    'pan-right',
    'zoom-out',
  ];
  const normalizeMotion = (
    rawMotion: string | undefined,
    idx: number
  ): 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'kinetic-action' => {
    const m = (rawMotion || '').toLowerCase();
    if (m === 'zoom-in' || m === 'zoom-out' || m === 'pan-left' || m === 'pan-right' || m === 'kinetic-action') {
      return m;
    }
    return motionCycle[idx % motionCycle.length];
  };

  const structuredBeats = (Array.isArray(parsed.storyBeats) ? parsed.storyBeats : [])
    .map((b, idx) => {
      const role = normalizeRole(b?.speakerRole);
      return {
        speakerName: String(b?.speakerName || parsed.characterName || '').trim() || undefined,
        speakerRole: role,
        speakerVoice: resolveBeatVoice(b?.speakerVoice, role),
        text: String(b?.text || '').trim(),
        visualQuery: String(b?.visualQuery || parsed.characterSearchQuery || parsed.aiVideoPrompt || '').trim(),
        actionDescription: String(b?.actionDescription || 'speaking').trim(),
        cameraMotion: normalizeMotion(b?.cameraMotion, idx),
      };
    })
    .filter((b) => b.text.length > 0);

  const beatsList =
    structuredBeats.length > 0
      ? structuredBeats
      : (Array.isArray(parsed.narrationBeats) ? parsed.narrationBeats : [])
          .map((t, idx) => ({
            speakerName: (parsed.characterName || '').trim() || undefined,
            speakerRole: normalizeRole(parsed.actorRole),
            speakerVoice: voiceProfile.voice,
            text: String(t || '').trim(),
            visualQuery: String(parsed.characterSearchQuery || parsed.aiVideoPrompt || '').trim(),
            actionDescription: 'speaking',
            cameraMotion: motionCycle[idx % motionCycle.length],
          }))
          .filter((b) => b.text.length > 0);

  const beats = beatsList.map((b) => b.text);
  const fullNarration = beats.join(' ').trim() || parsed.visualDescription || params.topic;

  const resolvedStyle: 'human-realistic' | 'cartoon' | 'anime' =
    parsed.visualStyle === 'cartoon' || parsed.visualStyle === 'anime'
      ? parsed.visualStyle
      : requestedStyle === 'cartoon' || requestedStyle === 'anime'
        ? requestedStyle
        : 'human-realistic';

  const characterName = (parsed.characterName || '').trim() || undefined;
  const characterAppearance = (parsed.characterAppearance || '').trim() || undefined;
  const characterSearchQuery = (parsed.characterSearchQuery || '').trim() || undefined;

  const singleScene = {
    sceneNumber: 1,
    duration: params.duration,
    visualDescription: parsed.visualDescription || params.topic,
    cameraAngle: parsed.cameraAngle || 'Continuous cinematic movie shot',
    voiceover: fullNarration,
    aiVideoPrompt: parsed.aiVideoPrompt || parsed.visualDescription || params.topic,
    actionCue: parsed.actionCue || 'kinetic-action',
    visualStyle: resolvedStyle,
    actorRole: parsed.actorRole || 'elder',
    actorCount: 1,
    characterAction: parsed.characterAction || 'talking',
    characterMood: parsed.characterMood || 'warm',
    characterName,
    characterAppearance,
  };

  const generateContinuousNarration = async (): Promise<
    Array<{ audioDataUrl: string | null; fallbackToBrowserSpeech: boolean; reason?: string }>
  > => {
    if (params.includeVoiceover === false || beats.length === 0) return [];
    const results: Array<{ audioDataUrl: string | null; fallbackToBrowserSpeech: boolean; reason?: string }> = new Array(
      beats.length
    );
    const batchSize = 6;
    for (let i = 0; i < beatsList.length; i += batchSize) {
      const slice = beatsList.slice(i, i + batchSize);
      const batchOut = await Promise.all(
        slice.map((beat) => {
          const roleLabel =
            beat.speakerRole === 'elder'
              ? params.language === 'ur'
                ? 'باوقار بزرگ / عالم'
                : 'wise respected elder'
              : beat.speakerRole === 'boy'
                ? params.language === 'ur'
                  ? 'نوجوان / لڑکا'
                  : 'sincere young boy'
                : beat.speakerRole === 'woman' || beat.speakerRole === 'girl'
                  ? params.language === 'ur'
                    ? 'شفیق خاتون / بچی'
                    : 'warm expressive woman or girl'
                  : beat.speakerRole === 'man'
                    ? params.language === 'ur'
                      ? 'پُراعتماد مرد کردار'
                      : 'authentic male character'
                    : params.language === 'ur'
                      ? 'کہانی راوی'
                      : 'natural film narrator';
          const charDirection =
            params.language === 'ur'
              ? `آپ اس کہانی کے اصل کردار "${beat.speakerName || roleLabel}" (${roleLabel}) ہیں جو خود اپنی اصلی، قدرتی اور جذباتی آواز میں اپنا ڈائیلاگ بول رہے ہیں۔ بالکل فلمی اداکاری کے انداز میں صرف یہی متن صاف اور جذبات کے ساتھ پڑھیں۔ کوئی اضافی سلام یا تبصرہ نہ کریں۔`
              : `You are the original film character "${beat.speakerName || roleLabel}" (${roleLabel}) speaking your own dialogue directly in a natural, authentic, heartfelt human voice. Speak strictly word-for-word with no extra greetings.`;
          return generateSpeechAudio({
            text: beat.text,
            voice: beat.speakerVoice || voiceProfile.voice,
            language: params.language,
            voiceDirection: charDirection,
          }).catch(() => ({ audioDataUrl: null, fallbackToBrowserSpeech: true, reason: undefined }));
        })
      );
      for (let j = 0; j < batchOut.length; j++) {
        results[i + j] = batchOut[j];
      }
    }
    return results;
  };

  // Fetch MULTIPLE unique story-matched character action frames across distinct action beats
  const usedSceneUrls = new Set<string>();
  const secondaryActionQuery = beatsList
    .slice(1)
    .map((b) => b.visualQuery)
    .find((q) => q && q.toLowerCase() !== (characterSearchQuery || '').toLowerCase());
  const [speechParts, primaryArtworks, actionArtworks] = await Promise.all([
    generateContinuousNarration(),
    fetchBeatImagesBatch({
      count: beatsList.length,
      query: singleScene.aiVideoPrompt,
      characterSearchQuery: characterSearchQuery || beatsList[0]?.visualQuery,
      characterAppearance,
      actorRole: singleScene.actorRole,
      visualStyle: resolvedStyle,
      aspectRatio: isPortrait ? '9:16' : '16:9',
      usedUrls: usedSceneUrls,
      fallbackSeed: 0,
    }),
    secondaryActionQuery && beatsList.length >= 2
      ? fetchBeatImagesBatch({
          count: Math.min(3, Math.ceil(beatsList.length / 2)),
          query: secondaryActionQuery,
          characterSearchQuery: secondaryActionQuery,
          characterAppearance,
          actorRole: singleScene.actorRole,
          visualStyle: resolvedStyle,
          aspectRatio: isPortrait ? '9:16' : '16:9',
          usedUrls: usedSceneUrls,
          fallbackSeed: 2,
        }).catch(() => [] as string[])
      : Promise.resolve([] as string[]),
  ]);

  // Interleave primary character frames & varied action frames so every beat looks dynamic
  const mergedPool: string[] = [];
  const maxLen = Math.max(primaryArtworks.length, actionArtworks.length);
  for (let idx = 0; idx < maxLen; idx++) {
    if (primaryArtworks[idx]) mergedPool.push(primaryArtworks[idx]);
    if (actionArtworks[idx]) mergedPool.push(actionArtworks[idx]);
  }
  const beatArtworks =
    mergedPool.length >= beatsList.length
      ? mergedPool.slice(0, beatsList.length)
      : [...mergedPool, ...primaryArtworks].slice(0, beatsList.length);

  const hasAnyRaster = beatArtworks.some((u) => u && !u.startsWith('data:image/svg'));
  const fallbackHeroArt = beatArtworks.find((u) => u && !u.startsWith('data:image/svg')) || beatArtworks[0] || '';
  const pauseMs = 240;
  const pauseSec = pauseMs / 1000;
  const validAudioUrls: string[] = [];
  const subtitleBeats: Array<{
    text: string;
    startSec: number;
    endSec: number;
    imageUrl?: string;
    cameraMotion?: 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'kinetic-action';
    actionDescription?: string;
    speakerName?: string;
    speakerRole?: 'man' | 'woman' | 'boy' | 'girl' | 'elder' | 'narrator';
    speakerVoice?: string;
  }> = [];
  let cursorSec = 0;

  for (let i = 0; i < beatsList.length; i++) {
    const audioUrl = speechParts[i]?.audioDataUrl || null;
    const dur = audioUrl ? getWavDurationSec(audioUrl) : Math.max(4, Math.round(beatsList[i].text.split(/\s+/).length / 2.2));
    if (audioUrl) {
      validAudioUrls.push(audioUrl);
    }
    const art = hasAnyRaster
      ? beatArtworks[i] && !beatArtworks[i].startsWith('data:image/svg')
        ? beatArtworks[i]
        : fallbackHeroArt
      : beatArtworks[i] || fallbackHeroArt;
    subtitleBeats.push({
      text: beatsList[i].text,
      startSec: Number(cursorSec.toFixed(2)),
      endSec: Number((cursorSec + dur).toFixed(2)),
      imageUrl: art || undefined,
      cameraMotion: beatsList[i].cameraMotion,
      actionDescription: beatsList[i].actionDescription,
      speakerName: beatsList[i].speakerName,
      speakerRole: beatsList[i].speakerRole,
      speakerVoice: beatsList[i].speakerVoice,
    });
    cursorSec += dur + (audioUrl ? pauseSec : 0.2);
  }

  const voiceoverAudioDataUrl = concatWavDataUrls(validAudioUrls, pauseMs);
  const totalWavSec = getWavDurationSec(voiceoverAudioDataUrl);
  const voiceoverNotice = !voiceoverAudioDataUrl && speechParts[0]?.reason ? speechParts[0].reason : undefined;
  const sceneArtworks = beatArtworks
    .map((u) => (hasAnyRaster ? (u && !u.startsWith('data:image/svg') ? u : fallbackHeroArt) : u || fallbackHeroArt))
    .filter(Boolean);
  const sceneAudioUrls = [voiceoverAudioDataUrl];
  const sceneAudioDurationsSec = [totalWavSec];

  let renderedVideoDataUrl: string | undefined;
  let videoNotice: string | undefined;
  // Skip slow paid-only VIDEO_MODEL call unless explicitly enabled via ENABLE_PAID_VIDEO_API=true
  // so 1-minute video generation finishes quickly well within 1 minute.
  const shouldTryVideo = isPaidVideoEnabled() && Date.now() > paidVideoBlockedUntil;

  if (shouldTryVideo) {
    try {
      const mediaBetaAi = getBetaClient(60_000);
      const firstScenePrompt = singleScene.aiVideoPrompt || params.topic;
      const vidInteraction = await mediaBetaAi.interactions.create(
        {
          model: VIDEO_MODEL,
          input: firstScenePrompt,
          background: false,
          store: false,
          stream: false,
          response_format: {
            type: 'video',
            aspect_ratio: isPortrait ? '9:16' : '16:9',
            duration: '5s',
            resolution: '720p',
          },
        },
        { timeout: 60_000 }
      );
      if (vidInteraction.output_video?.data) {
        const mime = vidInteraction.output_video.mime_type || 'video/mp4';
        renderedVideoDataUrl = `data:${mime};base64,${vidInteraction.output_video.data}`;
      } else if (vidInteraction.output_video?.uri) {
        const parsedUri = new URL(vidInteraction.output_video.uri);
        if (parsedUri.protocol === 'https:' && parsedUri.hostname === 'generativelanguage.googleapis.com') {
          const upstream = await fetch(parsedUri, {
            headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY ?? '' },
          });
          if (upstream.ok) {
            const buf = Buffer.from(await upstream.arrayBuffer());
            renderedVideoDataUrl = `data:${vidInteraction.output_video.mime_type || 'video/mp4'};base64,${buf.toString('base64')}`;
          }
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('429') || msg.includes('Free Tier') || msg.includes('limit: 0')) {
        paidVideoBlockedUntil = Date.now() + 15 * 60_000;
      }
    }
  }

  if (!renderedVideoDataUrl) {
    const hasRasterArt = beatArtworks.some((u) => u && !u.startsWith('data:image/svg'));
    videoNotice =
      params.language === 'ur'
        ? hasRasterArt
          ? 'آپ کی مفت ایکشن ویڈیو تیار ہے! اس میں متعدد ایکشن شاٹس، آواز کے ساتھ ہونٹ/آنکھ/ہاتھ ہلانے والا Animated Talking Character (ویڈیو ایڈیٹر میں آن/آف کریں)، اور MP4 آڈیو ایکسپورٹ شامل ہے۔ گوگل فلو جیسی حقیقی انسانی پکسل-بائی-پکسل ویڈیو کے لیے بعد میں Paid Gemini API Key درکار ہوتی ہے۔'
          : 'آپ کی مسلسل ویڈیو تیار ہے۔ حقیقی تصاویر کے لیے Settings > Secrets میں PEXELS_API_KEY / PIXABAY_API_KEY شامل کریں۔'
        : hasRasterArt
          ? 'Your free action video is ready with multi-shot frames, dynamic transitions, an optional real-time lip-synced Animated Talking Character (switch Stage / Corner / Off inside the Editor), and embedded-audio MP4 export. Note: true live-action pixel-by-pixel video generation (like Google Flow) requires a Paid Gemini API key.'
          : 'Your continuous video is ready. Add PEXELS_API_KEY / PIXABAY_API_KEY for richer stock visuals.';
  }

  return {
    title: parsed.title,
    logline: parsed.logline,
    fullScript: fullNarration,
    thumbnailConcept: parsed.thumbnailConcept,
    scenes: [singleScene],
    videoGenerationConfigured: Boolean(renderedVideoDataUrl),
    renderedVideoDataUrl,
    videoNotice,
    voiceoverAudioDataUrl,
    voiceoverNotice,
    sceneArtworks,
    sceneAudioUrls,
    sceneAudioDurationsSec,
    subtitleBeats,
    recommendedVoice: voiceProfile.voice,
    voiceMoodLabel: voiceProfile.moodLabel,
    characterName,
    characterAppearance,
  };
}

export async function editVideoSceneWithAI(params: {
  sceneTitle: string;
  caption: string;
  visualDescription?: string;
  changeInstruction: string;
  aspectRatio: '16:9' | '9:16' | '1:1';
  language: 'en' | 'ur';
  voice?: string;
  visualStyle?: 'human-realistic' | 'cartoon' | 'anime';
}) {
  const langNote =
    params.language === 'ur'
      ? 'Keep updatedTitle and updatedCaption in fluent natural Urdu unless English text is explicitly asked.'
      : 'Keep updatedTitle and updatedCaption in clear English unless Urdu text is explicitly asked.';

  const { interaction } = await runFastTextInteraction({
    input: `Update this video scene according to the user's edit request.
Current Scene Title: ${params.sceneTitle}
Current Caption / Voiceover: ${params.caption}
Current Visual Concept: ${params.visualDescription || params.caption}
Current Visual Style: ${params.visualStyle || 'human-realistic'}
User's Change Request: "${params.changeInstruction}"
${langNote}

Requirements:
- updatedImageQuery: concise 5-10 word English descriptive phrase for finding/rendering the exact updated photorealistic or 3D cartoon scene image.
- actionCue must be one of: zoom-in, zoom-out, pan-left, pan-right, kinetic-action.
- visualStyle: human-realistic | cartoon | anime.
- characterAction: talking | walking | gesturing | celebrating | working | thinking.
- characterMood: happy | warm | serious | excited | determined.`,
    systemInstruction:
      'You are an AI Video Scene Director. Return valid JSON with updatedTitle, updatedCaption, updatedVisualDescription, updatedImageQuery, actionCue, visualStyle, characterAction, and characterMood.',
    responseFormat: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          updatedTitle: { type: 'string' },
          updatedCaption: { type: 'string' },
          updatedVisualDescription: { type: 'string' },
          updatedImageQuery: { type: 'string' },
          actionCue: { type: 'string' },
          visualStyle: { type: 'string' },
          characterAction: { type: 'string' },
          characterMood: { type: 'string' },
        },
        required: [
          'updatedTitle',
          'updatedCaption',
          'updatedVisualDescription',
          'updatedImageQuery',
          'actionCue',
          'visualStyle',
          'characterAction',
          'characterMood',
        ],
      },
    },
  });

  const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
    updatedTitle: string;
    updatedCaption: string;
    updatedVisualDescription: string;
    updatedImageQuery: string;
    actionCue: string;
    visualStyle?: 'human-realistic' | 'cartoon' | 'anime';
    characterAction?: 'talking' | 'walking' | 'gesturing' | 'celebrating' | 'working' | 'thinking';
    characterMood?: 'happy' | 'warm' | 'serious' | 'excited' | 'determined';
  };

  const targetStyle: 'human-realistic' | 'cartoon' | 'anime' =
    parsed.visualStyle === 'cartoon' || parsed.visualStyle === 'anime'
      ? parsed.visualStyle
      : params.visualStyle === 'cartoon' || params.visualStyle === 'anime'
        ? params.visualStyle
        : 'human-realistic';

  const [artworkDataUrl, speech] = await Promise.all([
    fetchRealSceneMedia({
      query: parsed.updatedImageQuery || parsed.updatedVisualDescription || params.changeInstruction,
      visualStyle: targetStyle,
      aspectRatio: params.aspectRatio || '16:9',
      fallbackSeed: Math.floor(Math.random() * 10),
    }),
    parsed.updatedCaption?.trim()
      ? generateSpeechAudio({
          text: parsed.updatedCaption.trim(),
          voice: params.voice || 'Kore',
          language: params.language,
        }).catch(() => ({ audioDataUrl: null }))
      : Promise.resolve({ audioDataUrl: null }),
  ]);

  return {
    updatedTitle: parsed.updatedTitle || params.sceneTitle,
    updatedCaption: parsed.updatedCaption || params.caption,
    updatedVisualDescription: parsed.updatedVisualDescription || params.visualDescription || '',
    actionCue: parsed.actionCue || 'zoom-in',
    visualStyle: targetStyle,
    characterAction: parsed.characterAction || 'talking',
    characterMood: parsed.characterMood || 'warm',
    artworkDataUrl,
    voiceoverUrl: speech.audioDataUrl,
  };
}

function sanitizeSvgMarkup(rawSvg: string, width: number, height: number): string | null {
  if (typeof rawSvg !== 'string') return null;
  const trimmed = rawSvg.trim();
  const startIdx = trimmed.indexOf('<svg');
  const endIdx = trimmed.lastIndexOf('</svg>');
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) return null;

  let svg = trimmed.slice(startIdx, endIdx + 6);
  // Strip any active scripting, foreignObject, inline event handlers, or external references
  svg = svg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:xlink:)?href\s*=\s*(?:"(?:https?:|javascript:|data:text\/html)[^"]*"|'(?:https?:|javascript:|data:text\/html)[^']*')/gi, '')
    .replace(/javascript:/gi, '');

  // Enforce crisp HD width/height attributes on root <svg> so browser canvas never upscales from 300x150
  svg = svg.replace(/<svg\b([^>]*)>/i, (_full, attrs: string) => {
    let cleanAttrs = attrs
      .replace(/\s+(?:width|height)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .trim();
    if (!/\bxmlns\s*=/i.test(cleanAttrs)) {
      cleanAttrs = `xmlns="http://www.w3.org/2000/svg" ${cleanAttrs}`.trim();
    }
    if (!/\bviewBox\s*=/i.test(cleanAttrs)) {
      cleanAttrs = `viewBox="0 0 ${width} ${height}" ${cleanAttrs}`.trim();
    }
    return `<svg ${cleanAttrs} width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice">`;
  });
  return svg;
}

function getSvgDimensions(aspectRatio: string): { width: number; height: number } {
  switch (aspectRatio) {
    case '16:9':
      return { width: 1280, height: 720 };
    case '9:16':
      return { width: 720, height: 1280 };
    case '4:3':
      return { width: 1200, height: 900 };
    case '3:4':
      return { width: 900, height: 1200 };
    default:
      return { width: 1024, height: 1024 };
  }
}

export async function generateImageOrPrompts(params: {
  prompt: string;
  style: string;
  aspectRatio: string;
  language?: 'en' | 'ur';
}) {
  const fullPrompt = params.style ? `${params.prompt}, style: ${params.style}` : params.prompt;
  const shouldTryImage =
    process.env.ENABLE_PAID_IMAGE_API !== 'false' &&
    (process.env.ENABLE_PAID_IMAGE_API === 'true' || Date.now() > paidImageBlockedUntil);

  if (shouldTryImage) {
    try {
      const ai = getClient(25_000);
      const imgInteraction = await ai.interactions.create({
        model: IMAGE_MODEL,
        input: fullPrompt,
        response_format: {
          type: 'image',
          aspect_ratio: params.aspectRatio || '1:1',
        },
        store: false,
      });
      const img = imgInteraction.output_image;
      if (img?.data) {
        const mimeType = img.mime_type || 'image/png';
        return {
          imageGenerated: true,
          imageDataUrl: `data:${mimeType};base64,${img.data}`,
          svgDataUrl: null as string | null,
          modelUsed: IMAGE_MODEL,
          costCharged: 5,
          limitationReason: null,
          promptSuggestions: [] as Array<{ title: string; prompt: string; negativePrompt: string; lighting: string }>,
        };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('429') || msg.includes('Free Tier') || msg.includes('limit: 0')) {
        paidImageBlockedUntil = Date.now() + 120_000;
      }
    }
  }

  // When the paid pixel image model is unavailable (Free Tier limit: 0), match explicit character requests
  // (Maulvi, man, woman, girl, elder, cartoon) directly to our crisp photorealistic / 3D cartoon studio images.
  const combinedHint = `${params.prompt} ${params.style || ''}`.toLowerCase();
  const isCharacterReq =
    /maulvi|imam|scholar|mosque|qari|haji|sheikh|mullah|elder|grandfather|baba|old man|wise man|man|father|farmer|boy|woman|girl|mother|sister|lady|female|zara|cartoon|pixar|3d|anime|مولوی|مسجد|عالم|بزرگ|بابا|آدمی|انسان|لڑکا|لڑکی|بچی|عورت|ماں|خاتون|کارٹون/i.test(
      combinedHint
    );
  if (isCharacterReq) {
    const inferredStyle: 'human-realistic' | 'cartoon' | 'anime' =
      /cartoon|pixar|3d|animated|کارٹون/i.test(combinedHint)
        ? 'cartoon'
        : /anime|اینیمی/i.test(combinedHint)
          ? 'anime'
          : 'human-realistic';
    const matched = pickBundledCharacterFrames({
      visualStyle: inferredStyle,
      contextHint: combinedHint,
    });
    if (matched.length > 0) {
      return {
        imageGenerated: true,
        imageDataUrl: matched[0],
        svgDataUrl: null as string | null,
        modelUsed: 'hassan-studio-portrait',
        costCharged: 1,
        limitationReason:
          params.language === 'ur'
            ? 'فری Gemini Key پر کسٹم AI امیج ماڈل کی حد 0 ہے، اس لیے آپ کے لیے 1 کریڈٹ میں اسٹوڈیو کوالٹی کی حقیقی/کارٹون کردار کی تصویر فراہم کی گئی ہے۔ مکمل کسٹم AI امیجز کے لیے Settings > Secrets میں Paid Gemini API Key شامل کریں۔'
            : 'Custom pixel rendering requires a Paid Gemini API key (Free Tier limit is 0). Served a matching studio-quality character portrait for 1 credit.',
        promptSuggestions: [] as Array<{ title: string; prompt: string; negativePrompt: string; lighting: string }>,
      };
    }
  }

  const { width, height } = getSvgDimensions(params.aspectRatio || '1:1');
  const limitationReason =
    params.language === 'ur'
      ? 'مفت Gemini Key پر فوٹو ریئلسٹک پکسل ماڈل (gemini-3.1-flash-lite-image) کی حد 0 ہے (اس کے لیے Settings > Secrets میں Paid Key درکار ہے)۔ تاہم HASSAN AI نے آپ کے لیے 1 کریڈٹ میں اصل AI ویکٹر آرٹ ورک (PNG/SVG ڈاؤن لوڈ اور فوٹو ایڈیٹر سپورٹ کے ساتھ) اور 3 اسٹوڈیو پرامپٹس تیار کر دیے ہیں۔'
      : 'Photorealistic pixel rendering (gemini-3.1-flash-lite-image) requires a Paid-tier Gemini API key (Free Tier limit is 0). HASSAN AI generated original AI Vector Artwork (ready to edit or download as PNG/SVG) plus 3 studio prompts for 1 credit.';

  const { interaction } = await runFastTextInteraction({
    input: `Design a rich, layered vector illustration SVG AND 3 detailed image prompts for:\nConcept: "${params.prompt}"\nStyle: ${params.style || 'Cinematic'}\nCanvas viewBox: "0 0 ${width} ${height}"\nFor svgMarkup: create a visually striking, multi-layered SVG with <defs> linear/radial gradients, atmospheric background shapes, detailed foreground silhouettes/geometry representing the concept, lighting glows, and clean composition (no external links, no scripts, valid XML).`,
    systemInstruction:
      'You are an AI Visual Designer & Vector Illustrator. Return JSON with svgMarkup (complete <svg ...>...</svg> string) and promptSuggestions (array of 3 objects with title, prompt, negativePrompt, lighting).',
    responseFormat: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          svgMarkup: { type: 'string' },
          promptSuggestions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                prompt: { type: 'string' },
                negativePrompt: { type: 'string' },
                lighting: { type: 'string' },
              },
              required: ['title', 'prompt', 'negativePrompt', 'lighting'],
            },
          },
        },
        required: ['svgMarkup', 'promptSuggestions'],
      },
    },
  });

  const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
    svgMarkup?: string;
    promptSuggestions?: Array<{ title: string; prompt: string; negativePrompt: string; lighting: string }>;
  };
  const safeSvg = sanitizeSvgMarkup(parsed.svgMarkup || '', width, height);
  const svgDataUrl = safeSvg
    ? `data:image/svg+xml;base64,${Buffer.from(safeSvg, 'utf-8').toString('base64')}`
    : null;

  return {
    imageGenerated: false,
    imageDataUrl: null,
    svgDataUrl,
    modelUsed: FAST_TEXT_MODEL,
    costCharged: 1,
    limitationReason,
    promptSuggestions: Array.isArray(parsed.promptSuggestions) ? parsed.promptSuggestions : [],
  };
}

export async function editImageWithGemini(params: {
  base64Image: string;
  mimeType: string;
  instruction: string;
  language?: 'en' | 'ur';
}): Promise<{ editedImageDataUrl: string | null; reason?: string }> {
  const shouldTryImage =
    process.env.ENABLE_PAID_IMAGE_API !== 'false' &&
    (process.env.ENABLE_PAID_IMAGE_API === 'true' || Date.now() > paidImageBlockedUntil);

  if (!shouldTryImage) {
    return {
      editedImageDataUrl: null,
      reason:
        params.language === 'ur'
          ? 'AI پکسل فوٹو ایڈیٹنگ (gemini-3.1-flash-lite-image) کے لیے Paid Gemini Key درکار ہے۔ آپ نیچے موجود بلٹ ان فوٹو ایڈیٹر میں فلٹرز، ٹیکسٹ اور سائز تبدیل کر کے PNG ڈاؤن لوڈ کر سکتے ہیں۔'
          : 'Cloud AI pixel editing requires a Paid Gemini Key. Use the built-in Photo Editor below for instant filters, Urdu/English text overlays, cropping, and PNG export.',
    };
  }

  try {
    const ai = getClient(30_000);
    const interaction = await ai.interactions.create({
      model: IMAGE_MODEL,
      input: [
        {
          type: 'image',
          data: params.base64Image,
          mime_type: params.mimeType || 'image/png',
        },
        {
          type: 'text',
          text: params.instruction,
        },
      ],
      response_format: {
        type: 'image',
      },
      store: false,
    });
    const edited = interaction.output_image;
    if (edited?.data) {
      return {
        editedImageDataUrl: `data:${edited.mime_type || 'image/png'};base64,${edited.data}`,
      };
    }
    return {
      editedImageDataUrl: null,
      reason: 'The image editing model did not return a modified image.',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('429') || msg.includes('Free Tier') || msg.includes('limit: 0')) {
      paidImageBlockedUntil = Date.now() + 120_000;
      return {
        editedImageDataUrl: null,
        reason:
          params.language === 'ur'
            ? 'Free Tier پر AI امیج ایڈٹ ماڈل کی حد 0 ہے (Paid Key درکار ہے)۔ آپ بلٹ ان کینوس فوٹو ایڈیٹر استعمال کر کے فوراً تصویر ایڈٹ اور ڈاؤن لوڈ کر سکتے ہیں۔'
            : 'Free Tier limit is 0 for AI pixel editing (Paid Key required). Use the built-in Photo Editor right here to edit and export PNG immediately.',
      };
    }
    throw err;
  }
}

function pcm24kMonoToWavDataUrl(pcmBuffer: Buffer): string {
  const sampleRate = 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcmBuffer.length, 40);
  return `data:audio/wav;base64,${Buffer.concat([header, pcmBuffer]).toString('base64')}`;
}

async function synthesizeWavViaLiveModel(params: {
  text: string;
  voice: string;
  language?: 'en' | 'ur';
  voiceDirection?: string;
}): Promise<string | null> {
  if (!isGeminiConfigured()) return null;
  const chunks: Buffer[] = [];
  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  let settle!: () => void;
  const done = new Promise<void>((resolve) => {
    settle = resolve;
  });

  try {
    session = await liveAi.live.connect({
      model: LIVE_VOICE_MODEL,
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: params.voice || 'Kore' } },
        },
        systemInstruction:
          params.voiceDirection ||
          (params.language === 'ur'
            ? 'آپ ایک پروفیشنل وائس اوور آرٹسٹ ہیں۔ صارف کا دیا گیا متن بالکل ویسے ہی واضح، قدرتی اور صاف آواز میں پڑھ کر سنائیں۔ کوئی اضافی بات یا سلام شامل نہ کریں۔'
            : 'You are a professional voiceover narrator. Read the provided narration script aloud word-for-word clearly and naturally. Do not add greetings or extra commentary.'),
      },
      callbacks: {
        onmessage: (msg: LiveServerMessage) => {
          for (const part of msg.serverContent?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              chunks.push(Buffer.from(part.inlineData.data, 'base64'));
            }
          }
          if (msg.serverContent?.turnComplete) {
            settle();
          }
        },
        onerror: () => settle(),
        onclose: () => settle(),
      },
    });

    session.sendClientContent({
      turns: [
        {
          role: 'user',
          parts: [{ text: `Read this narration aloud word-for-word:\n${params.text.slice(0, 1400)}` }],
        },
      ],
      turnComplete: true,
    });

    await Promise.race([done, new Promise<void>((r) => setTimeout(r, 14_000))]);
  } catch {
    return null;
  } finally {
    if (session) {
      try {
        session.close();
      } catch {
        // Ignore close error
      }
    }
  }

  const pcm = Buffer.concat(chunks);
  if (pcm.length < 3200) return null;
  return pcm24kMonoToWavDataUrl(pcm);
}

export async function generateSpeechAudio(params: {
  text: string;
  voice?: string;
  language?: 'en' | 'ur';
  voiceDirection?: string;
}): Promise<{ audioDataUrl: string | null; fallbackToBrowserSpeech: boolean; reason?: string }> {
  const allowedVoices = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'];
  const voice = params.voice && allowedVoices.includes(params.voice) ? params.voice : 'Kore';
  const cleanedText = cleanTextForSpeech(params.text).slice(0, 2200);
  if (!cleanedText) {
    return {
      audioDataUrl: null,
      fallbackToBrowserSpeech: true,
      reason: 'No text provided for speech synthesis.',
    };
  }

  if (Date.now() > ttsBlockedUntil) {
    try {
      const audioAi = getBetaClient(5_000);
      const interaction = await Promise.race([
        audioAi.interactions.create({
          model: TTS_MODEL,
          input: [
            {
              type: 'text',
              text: cleanedText,
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                language: params.language === 'ur' ? 'ur-PK' : 'en-US',
                voice,
              },
            ],
          },
          store: false,
        }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('TTS_TIMEOUT_429')), 5_000)),
      ]);
      const audio = interaction.output_audio;
      if (audio?.data) {
        return {
          audioDataUrl: `data:${audio.mime_type || 'audio/wav'};base64,${audio.data}`,
          fallbackToBrowserSpeech: false,
        };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('limit') ||
        msg.includes('TTS_TIMEOUT_429')
      ) {
        ttsBlockedUntil = Date.now() + 15 * 60_000;
      }
    }
  }

  const liveWav = await synthesizeWavViaLiveModel({
    text: cleanedText,
    voice,
    language: params.language,
    voiceDirection: params.voiceDirection,
  });
  if (liveWav) {
    return {
      audioDataUrl: liveWav,
      fallbackToBrowserSpeech: false,
    };
  }

  return {
    audioDataUrl: null,
    fallbackToBrowserSpeech: true,
    reason: 'Server voice synthesis quota reached; using browser SpeechSynthesis.',
  };
}

export async function transcribeUploadedAudio(params: {
  base64Audio: string;
  mimeType: string;
}): Promise<string> {
  const audioAi = getBetaClient(30_000);
  const cleanMime = (params.mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';
  const interaction = await audioAi.interactions.create({
    model: TRANSCRIBE_MODEL,
    input: [
      {
        type: 'audio',
        data: params.base64Audio,
        mime_type: cleanMime,
      },
      {
        type: 'text',
        text: 'Transcribe this audio accurately. Support both English and Urdu if spoken.',
      },
    ],
    store: false,
  });
  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Transcription returned empty text.');
  }
  return text;
}

export async function generateBuilderHtml(params: {
  kind: 'website' | 'app';
  prompt: string;
  template: string;
  language: 'en' | 'ur';
  currentHtml?: string;
  refineInstruction?: string;
}): Promise<{ title: string; summary: string; html: string }> {
  const isUr = params.language === 'ur';
  const isRefine = Boolean(params.currentHtml && params.refineInstruction);
  const langRule = isUr
    ? 'Write all visible UI text, headings, buttons, and labels inside the generated site/app in natural Urdu (with dir="rtl" lang="ur" and crisp Noto Nastaliq Urdu / system Urdu fallback font) unless the prompt specifically asks for English.'
    : 'Write all visible UI text, headings, buttons, and labels inside the generated site/app in crisp natural English (with dir="ltr" lang="en") unless the prompt specifically asks for Urdu.';

  const archRule =
    params.kind === 'app'
      ? `Build a complete, genuinely INTERACTIVE mobile-first web application (like a real Android/iOS app!) inside ONE self-contained HTML5 document:
- Clean app shell with top app bar, bottom tab navigation bar (3–4 working tabs that switch views smoothly!), floating action button or primary controls, real working interactive JavaScript state (add/edit/delete/toggle/filter/calculate/score — NO dead buttons or placeholder alerts!), and localStorage persistence inside try/catch.
- Include mobile viewport meta tag and PWA theme-color.
- Use clean modern CSS inside <style> (NO external CDN dependencies required — work 100% offline/sandboxed!). Avoid alert()/confirm().`
      : `Build a complete, stunning, responsive multi-section WEBSITE inside ONE self-contained HTML5 document:
- Polished top sticky navbar (working smooth-scroll links & mobile hamburger menu), bold hero section with strong typography and working CTA buttons, features/services grid, showcase/menu/pricing section tailored to the topic, working contact/order form with inline confirmation feedback, and clean footer.
- Use clean modern CSS inside <style> (NO external broken images or CDN dependencies — craft crisp SVG illustrations, geometric gradients, and vector icons inline so every visual renders instantly offline/sandboxed!). Avoid alert()/confirm().`;

  const inputPrompt = isRefine
    ? `Update this existing ${params.kind} according to the user's change request while keeping everything else working cleanly.\nChange request: ${params.refineInstruction}\n${langRule}\n\nExisting HTML:\n${params.currentHtml!.slice(0, 40_000)}`
    : `Create a ${params.kind} with template/category "${params.template}".\nUser request: ${params.prompt}\n${langRule}\n${archRule}`;

  const { interaction } = await runFastTextInteraction({
    input: inputPrompt,
    systemInstruction:
      'You are an expert full-stack UI engineer. Return strict JSON with keys: "title" (short name), "summary" (1-2 sentence explanation in the requested language), and "html" (a complete standalone <!DOCTYPE html>...</html> document with inline <style> and <script> and zero broken external URLs or scripts).',
    responseFormat: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          summary: { type: 'string' },
          html: { type: 'string' },
        },
        required: ['title', 'summary', 'html'],
      },
    },
  });

  const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
    title?: string;
    summary?: string;
    html?: string;
  };
  let html = typeof parsed.html === 'string' ? parsed.html.trim() : '';
  if (!html || !/<html|<!doctype/i.test(html)) {
    throw new Error('Builder returned incomplete HTML. Please try again with a clearer description.');
  }
  // Ensure clean doctype header
  if (!/^<!doctype/i.test(html)) {
    html = `<!DOCTYPE html>\n${html}`;
  }
  return {
    title: (parsed.title || (params.kind === 'app' ? 'My App' : 'My Website')).slice(0, 120),
    summary: (parsed.summary || '').slice(0, 500),
    html,
  };
}

export async function generateSocialPostPackage(params: {
  topic: string;
  platforms: string[];
  language: 'en' | 'ur';
  scheduleType: string;
}): Promise<{
  title: string;
  caption: string;
  hashtags: string;
  videoPrompt: string;
  bestTime: string;
}> {
  const langRule =
    params.language === 'ur'
      ? 'Write title, caption, bestTime, and videoPrompt in clear natural Urdu (hashtags can mix Urdu and English for reach).'
      : 'Write title, caption, hashtags, bestTime, and videoPrompt in engaging natural English.';

  const { interaction } = await runFastTextInteraction({
    input: `Create a ready-to-publish multi-platform video post package.\nTopic/Niche: ${params.topic}\nTarget Platforms: ${params.platforms.join(', ')}\nPosting Frequency: ${params.scheduleType}\n${langRule}`,
    systemInstruction:
      'You are a social media growth producer. Return strict JSON with keys: title (catchy <= 90 chars), caption (engaging description + call to action, <= 500 chars), hashtags (8-12 relevant space-separated hashtags), videoPrompt (detailed prompt ready for Video Studio), bestTime (short recommended posting time window).',
    responseFormat: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          caption: { type: 'string' },
          hashtags: { type: 'string' },
          videoPrompt: { type: 'string' },
          bestTime: { type: 'string' },
        },
        required: ['title', 'caption', 'hashtags', 'videoPrompt', 'bestTime'],
      },
    },
  });

  const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as Partial<{
    title: string;
    caption: string;
    hashtags: string;
    videoPrompt: string;
    bestTime: string;
  }>;

  return {
    title: String(parsed.title || params.topic.slice(0, 80)).slice(0, 120),
    caption: String(parsed.caption || params.topic).slice(0, 1500),
    hashtags: String(parsed.hashtags || '#video #trending').slice(0, 500),
    videoPrompt: String(parsed.videoPrompt || params.topic).slice(0, 2000),
    bestTime: String(parsed.bestTime || (params.language === 'ur' ? 'شام 7:00 تا 9:00 بجے' : '7:00 PM – 9:00 PM')).slice(0, 100),
  };
}

export async function generateWhatsAppAutoReply(params: {
  incomingText: string;
  senderName?: string;
  displayName?: string;
  tone?: string;
  businessInfo?: string;
  customInstructions?: string;
}): Promise<{ reply: string; modelUsed: string }> {
  const toneGuides: Record<string, string> = {
    friendly: 'Warm, friendly, natural, and helpful—like a caring real person replying on WhatsApp.',
    professional: 'Polite, concise, clear, and respectful—ideal for clients and office contacts.',
    islamic: 'Respectful and warm Islamic etiquette (start with Assalamu Alaikum / وعليكم السلام when appropriate), humble, honest, and helpful.',
    sales: 'Helpful shop/business assistant: polite, persuasive without being pushy, clearly answers prices/orders/delivery details provided in Business Info.',
    study: 'Supportive teacher/study helper: gives clear short answers and offers extra help if needed.',
  };

  const selectedTone = toneGuides[params.tone || 'friendly'] || toneGuides.friendly;
  const senderLabel = (params.senderName || '').trim() || 'Contact';
  const ownerName = (params.displayName || '').trim() || 'HASSAN AI Assistant';
  const bizInfo = (params.businessInfo || '').trim();
  const extraRules = (params.customInstructions || '').trim();

  const systemInstruction = `You are replying to an incoming WhatsApp message on behalf of "${ownerName}".
Tone: ${selectedTone}
Language rule: ALWAYS reply in the exact same language and script as the incoming message (if Urdu script -> reply in Urdu script; if Roman Urdu -> reply in polite natural Roman Urdu; if English -> reply in English).
WhatsApp formatting rules: Keep replies concise (1 to 4 short sentences max), natural, human-like, no heavy Markdown headings, no code blocks, no filler labels like "Reply:".
${bizInfo ? `Business / Account Info (use accurately, never invent prices or policies not stated here):\n${bizInfo}\n` : ''}${extraRules ? `Owner's Custom Instructions:\n${extraRules}\n` : ''}If the message asks for something urgent, sensitive, or outside the info provided, politely say the owner will review and respond shortly.`;

  const prompt = `Incoming WhatsApp message from ${senderLabel}:\n"${params.incomingText.slice(0, 1500)}"\n\nWrite ONLY the reply text to send back on WhatsApp.`;

  const { interaction, modelUsed } = await runFastTextInteraction({
    input: prompt,
    systemInstruction,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Could not generate a WhatsApp reply.');
  }
  return { reply: text.slice(0, 1800), modelUsed };
}



