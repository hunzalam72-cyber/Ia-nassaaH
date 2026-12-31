import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileDown,
  FileQuestion,
  FileText,
  GraduationCap,
  HelpCircle,
  Image as ImageIcon,
  ListChecks,
  Loader2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  ADP_SUBJECT_DEFS,
  ADP_TRACKS,
  DEGREE_PROGRAMS,
  SEMESTER_OPTIONS,
  VERIFIED_ADP_MCQS,
  buildAdpPackMarkdown,
  type AdpTrackId,
} from '../data/adpSubjects';
import { buildPdfArtifact, type PdfArtifact } from '../lib/pdfExport';
import { MarkdownRenderer } from './MarkdownRenderer';
import type { Language, UserProfile } from '../types/hassan';

interface StudyStudioWorkspaceProps {
  language: Language;
  user: UserProfile | null;
  onCreditsUpdated: (credits: number) => void;
  onRequireAuth: () => void;
}

type StudyTab = 'adp' | 'paper' | 'mcqs' | 'notes' | 'qa' | 'diagram';

const SUBJECTS = [
  'Biodiversity & Conservation',
  'Environmental Science & Ecology',
  'Botany (Plant Sciences)',
  'Zoology (Animal Sciences)',
  'Microbiology & Genetics',
  'Biochemistry & Cell Biology',
  'Entrepreneurship',
  'Introduction to Business',
  'Principles of Management',
  'Human Resource Management (HRM)',
  'Money, Banking & Finance',
  'Financial Accounting',
  'Cost Accounting & Taxation',
  'Auditing & Assurance',
  'Marketing Management',
  'Business Law',
  'Economy of Pakistan',
  'Mathematics',
  'Quantitative Reasoning',
  'Physics',
  'Chemistry',
  'Biology',
  'Computer Science / IT',
  'Artificial Intelligence & ICT',
  'Programming Fundamentals',
  'Data Structures & Algorithms',
  'Database Systems (DBMS)',
  'Computer Networking & OS',
  'Software Engineering / AI',
  'Islamiyat / Islamic Studies',
  'Pakistan Studies',
  'Urdu',
  'English',
  'Expository Writing',
  'Communication Skills',
  'Research Methodology',
  'Civics & International Relations',
  'Education',
  'Sociology',
  'Psychology',
  'Political Science',
  'History',
  'Geography',
  'Economics',
  'Accounting / Finance',
  'Commerce / Business Studies',
  'Mass Communication',
  'General Science',
  'Statistics',
  'Arabic / Quran',
  'Law / Jurisprudence',
  'Medical / Anatomy / Physiology',
  'Other (Custom Subject)',
];

const LEVELS = [
  'ADP (Associate Degree Program — Arts)',
  'ADP (Associate Degree Program — Science)',
  'ADP (Associate Degree Program — Commerce / IT)',
  'B.A / B.Sc / B.Com',
  'BS (Semester 1–4)',
  'BS (Semester 5–8)',
  'M.A / M.Sc',
  'M.Phil / MS',
  'PhD / Research Level',
  'B.Ed / M.Ed (Education)',
  'BBA / MBA',
  'LLB (Law)',
  'MBBS / BDS / Pharm-D / Nursing / DPT',
  'DAE / Technical Diploma',
  'Class 12 (2nd Year / F.Sc / ICS / F.A / I.Com)',
  'Class 11 (1st Year / F.Sc / ICS / F.A / I.Com)',
  'Class 10 (Matric / SSC Part II)',
  'Class 9 (Matric / SSC Part I)',
  'Class 6–8 (Middle)',
  'Class 1–5 (Primary)',
  'O Level / IGCSE',
  'A Level',
  'Dars-e-Nizami / Alim Course',
  'CSS / PMS / PPSC / FPSC / NTS',
  'MDCAT / ECAT / GAT / HAT Entry Test',
  'Other (Custom Class / Degree)',
];

const BOARDS = [
  'University / HEC Semester System',
  'Punjab / BISE Pattern',
  'Federal Board (FBISE)',
  'Sindh Board',
  'KPK Board',
  'Balochistan / AJK Board',
  'Cambridge (O/A Level)',
  'PPSC / FPSC / NTS / Competitive',
  'General / Academy Test',
];

const PAPER_TYPES = [
  'Full Exam Paper (Objective + Subjective)',
  'ADP / University Semester Final Paper',
  'Midterm Exam Paper',
  'Board Pattern Model Paper / Guess Paper',
  'Monthly / Weekly Test',
  'Chapter-wise Test',
  'Objective Only Paper (MCQs)',
  'Subjective Only Paper (Short + Long)',
  'Solved Past Paper Style',
  'Assignment / Worksheet',
  'Practical / Viva Questions Sheet',
];

const NOTES_MODES = [
  'Detailed Study Notes (Full Chapter)',
  'Simple Easy Explanation for Beginners',
  'Short Summary & Revision Sheet',
  'Important Definitions & Formulas List',
  'Flashcards (Question & Answer)',
  'Exam Prep Important Long & Short Questions',
];

const MCQ_BATCH_SIZE = 25;
const VOLUME_BATCH_LIMIT = 8; // 8 batches (~200 MCQs) per crisp PDF volume to protect mobile RAM

interface McqBatchRecord {
  batchIndex: number;
  startNum: number;
  endNum: number;
  content: string;
}

export const StudyStudioWorkspace: React.FC<StudyStudioWorkspaceProps> = ({
  language,
  user,
  onCreditsUpdated,
  onRequireAuth,
}) => {
  const isUr = language === 'ur';

  const [tab, setTab] = useState<StudyTab>('adp');
  const [adpDegree, setAdpDegree] = useState<string>('adp');
  const [adpSemester, setAdpSemester] = useState<string>('all');
  const [adpTrack, setAdpTrack] = useState<AdpTrackId>('all');
  const [adpSubjectFilter, setAdpSubjectFilter] = useState<string>('all');
  const [adpSearch, setAdpSearch] = useState('');
  const [adpAiPerSubject, setAdpAiPerSubject] = useState<number>(5);
  const [adpAiExtras, setAdpAiExtras] = useState<Record<string, string>>({});
  const [adpProgress, setAdpProgress] = useState<{ done: number; total: number; current: string } | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  const [subject, setSubject] = useState('Biodiversity & Conservation');
  const [customSubject, setCustomSubject] = useState('');
  const [level, setLevel] = useState('ADP (Associate Degree Program — Commerce / IT)');
  const [customLevel, setCustomLevel] = useState('');
  const [board, setBoard] = useState('University / HEC Semester System');
  const [instituteName, setInstituteName] = useState('');
  const [paperType, setPaperType] = useState('ADP / University Semester Final Paper');
  const [notesMode, setNotesMode] = useState('Detailed Study Notes (Full Chapter)');
  const [timeAllowed, setTimeAllowed] = useState('2 Hours');
  const [totalMarks, setTotalMarks] = useState('60');
  const [difficulty, setDifficulty] = useState('Balanced (Board Standard)');
  const [outputLanguage, setOutputLanguage] = useState<'Auto' | 'Urdu' | 'English' | 'Bilingual'>(
    'Bilingual'
  );

  // Counts
  const [paperMcqCount, setPaperMcqCount] = useState<number>(15);
  const [shortCount, setShortCount] = useState<number>(8);
  const [longCount, setLongCount] = useState<number>(3);
  const [targetMcqTotal, setTargetMcqTotal] = useState<number>(50);
  const [includeAnswerKey, setIncludeAnswerKey] = useState(true);
  const [answerBelowEach, setAnswerBelowEach] = useState(true);
  const [includeExplanations, setIncludeExplanations] = useState(true);

  // Prompts
  const [topic, setTopic] = useState('');
  const [extraNotes, setExtraNotes] = useState('');
  const [diagramPrompt, setDiagramPrompt] = useState('');

  // Generation state
  const [loading, setLoading] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState('');
  const [diagramLoading, setDiagramLoading] = useState(false);

  // Content state (standard single output + paginated MCQ batches)
  const [output, setOutput] = useState('');
  const [mcqBatches, setMcqBatches] = useState<McqBatchRecord[]>([]);
  const [generatedMcqTotal, setGeneratedMcqTotal] = useState(0);
  const [activeMcqPage, setActiveMcqPage] = useState(0);

  // Diagram state
  const [diagramUrl, setDiagramUrl] = useState<string | null>(null);
  const [diagramIsVector, setDiagramIsVector] = useState(false);
  const [diagramCaption, setDiagramCaption] = useState('');

  // Live PDF preview & modal viewer state
  const [pdfArtifact, setPdfArtifact] = useState<PdfArtifact | null>(null);
  const [pdfBuilding, setPdfBuilding] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfViewPage, setPdfViewPage] = useState(0);
  const [pdfViewMode, setPdfViewMode] = useState<'pages' | 'native'>('pages');

  // Misc UI state
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const speakAbortRef = useRef(0);
  const stopBatchRef = useRef(false);
  const pauseBatchRef = useRef(false);
  const pdfSectionRef = useRef<HTMLDivElement | null>(null);

  const resolvedSubject =
    subject === 'Other (Custom Subject)' ? customSubject.trim() || 'General Subject' : subject;
  const resolvedLevel =
    level === 'Other (Custom Class / Degree)' ? customLevel.trim() || 'General Class' : level;

  // Cleanup created PDF blob URLs on unmount or replace
  useEffect(() => {
    return () => {
      if (pdfArtifact?.blobUrl) {
        URL.revokeObjectURL(pdfArtifact.blobUrl);
      }
    };
  }, [pdfArtifact]);

  // Live elapsed timer during fast parallel generation
  useEffect(() => {
    if (!loading) return;
    setElapsedSec(0);
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [loading]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const stopSpeaking = () => {
    speakAbortRef.current++;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

  const adpTrackSubjects =
    adpTrack === 'all' ? ADP_SUBJECT_DEFS : ADP_SUBJECT_DEFS.filter((s) => s.track === adpTrack);
  const adpActiveSubjects =
    adpSubjectFilter === 'all'
      ? adpTrackSubjects
      : adpTrackSubjects.filter((s) => s.id === adpSubjectFilter);
  const adpPack = buildAdpPackMarkdown({
    subjects: adpActiveSubjects.length > 0 ? adpActiveSubjects : adpTrackSubjects,
    aiExtrasBySubject: adpAiExtras,
    search: adpSearch,
    includeAnswer: includeAnswerKey,
    includeExplanation: includeExplanations,
  });

  const getCurrentDisplayText = (): string => {
    if (tab === 'adp') {
      return adpPack.markdown;
    }
    if (tab === 'mcqs' && mcqBatches.length > 0) {
      const batch = mcqBatches[Math.min(activeMcqPage, mcqBatches.length - 1)];
      return batch ? batch.content : '';
    }
    return output;
  };

  const getCombinedFullText = (batchesOverride?: McqBatchRecord[]): string => {
    if (tab === 'adp') {
      return adpPack.markdown;
    }
    const list = batchesOverride || mcqBatches;
    if (tab === 'mcqs' && list.length > 0) {
      return list.map((b) => b.content).join('\n\n---\n\n');
    }
    return output;
  };

  const toggleReadAloud = () => {
    if (speaking) {
      stopSpeaking();
      return;
    }
    const sourceText = getCurrentDisplayText();
    if (!sourceText.trim() || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const cleaned = sourceText
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[#*_~>|`]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return;
    const sentences = cleaned.split(/(?<=[.!?؟۔\n])\s+/);
    const chunks: string[] = [];
    let cur = '';
    for (const s of sentences) {
      if ((cur + ' ' + s).trim().length <= 155) {
        cur = (cur + ' ' + s).trim();
      } else {
        if (cur) chunks.push(cur);
        cur = s.trim();
      }
    }
    if (cur) chunks.push(cur);

    const token = ++speakAbortRef.current;
    window.speechSynthesis.cancel();
    setSpeaking(true);
    const hasUrdu = /[\u0600-\u06FF]/.test(sourceText);
    const targetLang = hasUrdu || outputLanguage === 'Urdu' || isUr ? 'ur' : 'en';
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => v.lang.toLowerCase().startsWith(targetLang)) ||
      (targetLang === 'ur' ? voices.find((v) => v.lang.toLowerCase().startsWith('hi')) : null) ||
      voices[0];

    let idx = 0;
    const next = () => {
      if (speakAbortRef.current !== token) return;
      if (idx >= chunks.length) {
        setSpeaking(false);
        return;
      }
      const u = new SpeechSynthesisUtterance(chunks[idx++]);
      u.lang = targetLang === 'ur' ? 'ur-PK' : 'en-US';
      u.rate = 0.98;
      if (preferred) u.voice = preferred;
      u.onend = next;
      u.onerror = next;
      window.speechSynthesis.speak(u);
      window.speechSynthesis.resume?.();
    };
    next();
  };

  const buildInlinePdf = async (params?: {
    contentOverride?: string;
    titleOverride?: string;
    volumeLabel?: string;
    autoScroll?: boolean;
  }) => {
    const content = params?.contentOverride ?? getCombinedFullText();
    if (!content.trim() && !diagramUrl) return null;
    setPdfBuilding(true);
    try {
      const degreeObj = DEGREE_PROGRAMS.find((d) => d.id === adpDegree) || DEGREE_PROGRAMS[0];
      const semObj = SEMESTER_OPTIONS.find((s) => s.id === adpSemester) || SEMESTER_OPTIONS[0];
      const metaBase =
        tab === 'adp'
          ? `${degreeObj.labelEn}  |  ${semObj.labelEn}${params?.volumeLabel ? `  |  ${params.volumeLabel}` : ''}`
          : tab === 'paper'
            ? `${resolvedSubject}  |  ${resolvedLevel}  |  ${isUr ? 'وقت:' : 'Time:'} ${timeAllowed}  |  ${isUr ? 'کل نمبر:' : 'Marks:'} ${totalMarks}`
            : `${resolvedSubject}  |  ${resolvedLevel}${params?.volumeLabel ? `  |  ${params.volumeLabel}` : ''}`;

      const titleFallback =
        params?.titleOverride ||
        (tab === 'adp'
          ? `${degreeObj.labelEn} (${semObj.id === 'all' ? 'All Semesters' : semObj.labelEn}) — Bilingual MCQs`
          : tab === 'paper'
            ? `${resolvedSubject} — ${topic.slice(0, 42) || paperType}`
            : tab === 'mcqs'
              ? `${resolvedSubject} MCQs (${generatedMcqTotal || targetMcqTotal})`
              : `${resolvedSubject} — ${topic.slice(0, 46)}`);

      const artifact = await buildPdfArtifact({
        content: content || diagramCaption || titleFallback,
        title: titleFallback,
        instituteName: instituteName.trim() || undefined,
        paperMeta: metaBase,
        language: outputLanguage === 'Urdu' ? 'ur' : outputLanguage === 'English' ? 'en' : language,
        imageUrl: diagramUrl || undefined,
      });

      setPdfArtifact(artifact);
      setPdfViewPage(0);
      if (params?.autoScroll) {
        setTimeout(() => {
          pdfSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 120);
      }
      return artifact;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build PDF.');
      return null;
    } finally {
      setPdfBuilding(false);
    }
  };

  const triggerDownloadArtifact = (artifact: PdfArtifact) => {
    const link = document.createElement('a');
    link.href = artifact.blobUrl;
    link.download = artifact.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadPdfVolume = async (volumeIndex: number) => {
    const startIdx = volumeIndex * VOLUME_BATCH_LIMIT;
    const slice = mcqBatches.slice(startIdx, startIdx + VOLUME_BATCH_LIMIT);
    if (slice.length === 0) return;
    const qStart = slice[0].startNum;
    const qEnd = slice[slice.length - 1].endNum;
    const content = slice.map((b) => b.content).join('\n\n---\n\n');
    const artifact = await buildInlinePdf({
      contentOverride: content,
      titleOverride: `${resolvedSubject} MCQs Q${qStart}-${qEnd}`,
      volumeLabel: `Part ${volumeIndex + 1} (Q${qStart}–Q${qEnd})`,
    });
    if (artifact) {
      triggerDownloadArtifact(artifact);
    }
  };

  const runStudyBatch = async (inputs: Record<string, string>) => {
    const res = await apiRequest<{ output: string; creditsRemaining?: number }>('/api/ai/tool', {
      method: 'POST',
      body: JSON.stringify({
        toolId: 'study',
        language,
        inputs,
      }),
    });
    if (typeof res.creditsRemaining === 'number') {
      onCreditsUpdated(res.creditsRemaining);
    }
    return res.output;
  };

  const runMcqBatchLoop = async (mode: 'fresh' | 'resume' | 'append-one') => {
    if (!topic.trim()) {
      setError(
        isUr
          ? 'براہِ کرم موضوع، باب یا سلیبس لکھیں۔'
          : 'Please enter a topic, chapter, or syllabus.'
      );
      return;
    }

    stopSpeaking();
    setError(null);
    setSaved(false);
    setLoading(true);
    setIsPaused(false);
    stopBatchRef.current = false;
    pauseBatchRef.current = false;

    const clampedTarget = Math.max(1, Math.min(20000, Math.round(Number(targetMcqTotal) || 25)));
    let currentBatches: McqBatchRecord[] = mode === 'fresh' ? [] : [...mcqBatches];
    let currentTotal = mode === 'fresh' ? 0 : generatedMcqTotal;

    if (mode === 'fresh') {
      setMcqBatches([]);
      setGeneratedMcqTotal(0);
      setActiveMcqPage(0);
      setPdfArtifact(null);
    }

    const goal = mode === 'append-one' ? currentTotal + MCQ_BATCH_SIZE : Math.max(clampedTarget, currentTotal + (mode === 'resume' ? 0 : 0));

    try {
      const jobs: Array<{ batchIdx: number; startNum: number; endNum: number; countNow: number }> = [];
      let cursorNum = currentTotal;
      let nextIdx = currentBatches.length + 1;
      while (cursorNum < goal) {
        const countNow = Math.min(MCQ_BATCH_SIZE, goal - cursorNum);
        jobs.push({
          batchIdx: nextIdx++,
          startNum: cursorNum + 1,
          endNum: cursorNum + countNow,
          countNow,
        });
        cursorNum += countNow;
      }

      let nextJobPtr = 0;
      let completedCount = 0;
      let fatalError: unknown = null;
      const concurrency = Math.min(4, jobs.length);

      const worker = async () => {
        while (true) {
          if (stopBatchRef.current || fatalError) return;
          while (pauseBatchRef.current && !stopBatchRef.current && !fatalError) {
            await new Promise((r) => setTimeout(r, 200));
          }
          if (stopBatchRef.current || fatalError) return;

          const jobIdx = nextJobPtr++;
          if (jobIdx >= jobs.length) return;
          const job = jobs[jobIdx];

          setLoadingStatus(
            isUr
              ? `تیز رفتار موڈ: ${completedCount}/${jobs.length} بیچ مکمل (سوال #${job.startNum}–#${job.endNum})...`
              : `Turbo Mode: ${completedCount}/${jobs.length} batches done (Q#${job.startNum}–#${job.endNum})...`
          );

          try {
            const text = await runStudyBatch({
              studyTask: `Generate EXACTLY ${job.countNow} unique Multiple Choice Questions (MCQs) with 4 distinct options (A, B, C, D)`,
              subject: resolvedSubject,
              level: resolvedLevel,
              board,
              topic: topic.trim(),
              difficulty,
              mcqCount: String(job.countNow),
              startNumber: String(job.startNum),
              includeAnswerKey: includeAnswerKey ? 'yes' : 'no',
              answerPlacement: includeAnswerKey ? (answerBelowEach ? 'inline' : 'end') : 'none',
              includeExplanations: includeExplanations ? 'yes' : 'no',
              outputLanguage,
              notes: `${extraNotes.trim()} Batch #${job.batchIdx}: Cover fresh sub-topics, definitions, applications, dates, and concepts so MCQs do NOT repeat earlier batches.`.trim(),
            });

            const newRecord: McqBatchRecord = {
              batchIndex: job.batchIdx,
              startNum: job.startNum,
              endNum: job.endNum,
              content: text,
            };
            currentBatches = [...currentBatches, newRecord].sort((a, b) => a.startNum - b.startNum);
            currentTotal = currentBatches.reduce((sum, b) => sum + (b.endNum - b.startNum + 1), 0);
            completedCount += 1;
            setMcqBatches(currentBatches);
            setGeneratedMcqTotal(currentTotal);
            setActiveMcqPage(currentBatches.length - 1);
            setLoadingStatus(
              isUr
                ? `تیز رفتار موڈ: ${completedCount}/${jobs.length} بیچ مکمل (${currentTotal} MCQs تیار)`
                : `Turbo Mode: ${completedCount}/${jobs.length} batches done (${currentTotal} MCQs ready)`
            );
          } catch (err) {
            fatalError = err;
            return;
          }
        }
      };

      await Promise.all(Array.from({ length: concurrency }, () => worker()));
      if (fatalError) throw fatalError;

      // Auto-build inline PDF directly below (first volume if huge bank)
      if (currentBatches.length > 0) {
        const previewBatches = currentBatches.slice(0, VOLUME_BATCH_LIMIT);
        const combinedPreview = previewBatches.map((b) => b.content).join('\n\n---\n\n');
        const label =
          currentBatches.length > VOLUME_BATCH_LIMIT
            ? `Part 1 (Q1–Q${previewBatches[previewBatches.length - 1].endNum})`
            : undefined;
        setLoadingStatus(isUr ? 'پی ڈی ایف تیار ہو رہا ہے...' : 'Building inline PDF preview...');
        await buildInlinePdf({
          contentOverride: combinedPreview,
          volumeLabel: label,
          autoScroll: false,
        });
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} (${currentTotal > 0 ? `${currentTotal} MCQs saved below — you can Resume or Download PDF!` : ''})`
          : 'Stopped due to a temporary error.'
      );
      if (currentBatches.length > 0) {
        const previewBatches = currentBatches.slice(0, VOLUME_BATCH_LIMIT);
        await buildInlinePdf({
          contentOverride: previewBatches.map((b) => b.content).join('\n\n---\n\n'),
        });
      }
    } finally {
      setLoading(false);
      setIsPaused(false);
      setLoadingStatus('');
    }
  };

  const runAdpAllSubjectsGeneration = async () => {
    const targets = adpActiveSubjects.length > 0 ? adpActiveSubjects : adpTrackSubjects;
    if (targets.length === 0) return;

    stopSpeaking();
    setError(null);
    setSaved(false);
    setLoading(true);
    setIsPaused(false);
    stopBatchRef.current = false;
    pauseBatchRef.current = false;

    const perSubject = Math.max(5, Math.min(25, Math.round(Number(adpAiPerSubject) || 10)));
    const nextExtras: Record<string, string> = { ...adpAiExtras };
    setAdpProgress({ done: 0, total: targets.length, current: targets[0].nameEn });

    try {
      const degreeObj = DEGREE_PROGRAMS.find((d) => d.id === adpDegree) || DEGREE_PROGRAMS[0];
      const semObj = SEMESTER_OPTIONS.find((s) => s.id === adpSemester) || SEMESTER_OPTIONS[0];
      const concurrency = Math.min(6, targets.length);
      let nextPtr = 0;
      let doneCount = 0;
      let fatalError: unknown = null;
      const failedSubjects: string[] = [];

      const worker = async () => {
        while (true) {
          if (stopBatchRef.current || fatalError) return;
          while (pauseBatchRef.current && !stopBatchRef.current && !fatalError) {
            await new Promise((r) => setTimeout(r, 200));
          }
          if (stopBatchRef.current || fatalError) return;

          const idx = nextPtr++;
          if (idx >= targets.length) return;
          const subj = targets[idx];
          const existingCount = (VERIFIED_ADP_MCQS[subj.id] || []).length;

          setLoadingStatus(
            isUr
              ? `⚡ تیز رفتار موڈ: ${doneCount}/${targets.length} مضامین مکمل — ${subj.nameUr}...`
              : `⚡ Turbo: ${doneCount}/${targets.length} subjects done — ${subj.nameEn}...`
          );

          const payload = {
            studyTask: `Generate EXACTLY ${perSubject} accurate, exam-standard ${degreeObj.labelEn} (${semObj.labelEn}) Multiple Choice Questions (MCQs) with 4 distinct options (A, B, C, D). Double-check every answer letter is 100% factually correct.`,
            subject: subj.nameEn,
            level: `${degreeObj.labelEn} — ${semObj.labelEn}`,
            board: 'University / HEC Semester & Annual System',
            topic: `${subj.syllabusPrompt} Target level/term: ${semObj.labelEn}.`,
            difficulty,
            mcqCount: String(perSubject),
            startNumber: String(existingCount + 1),
            includeAnswerKey: includeAnswerKey ? 'yes' : 'no',
            answerPlacement: includeAnswerKey ? (answerBelowEach ? 'inline' : 'end') : 'none',
            includeExplanations: includeExplanations ? 'yes' : 'no',
            outputLanguage: 'Bilingual',
            notes: `Strict Bilingual format: English question on TOP, Urdu translation directly BELOW, options A-D bilingual, and exact Answer / جواب immediately beneath EACH MCQ. Focus on theory, definitions, and past-paper concepts for ${degreeObj.labelEn} (${semObj.labelEn}).`,
          };

          let text = '';
          try {
            text = await runStudyBatch(payload);
          } catch (firstErr) {
            const msg = firstErr instanceof Error ? firstErr.message.toLowerCase() : '';
            if (msg.includes('credit') || msg.includes('sign in') || msg.includes('log in') || msg.includes('guest trial')) {
              fatalError = firstErr;
              return;
            }
            // Retry once on transient timeout/network hiccup
            try {
              text = await runStudyBatch(payload);
            } catch {
              failedSubjects.push(subj.nameEn);
              doneCount += 1;
              setAdpProgress({ done: doneCount, total: targets.length, current: subj.nameEn });
              continue;
            }
          }

          nextExtras[subj.id] = nextExtras[subj.id]
            ? `${nextExtras[subj.id]}\n\n---\n\n${text}`
            : text;
          doneCount += 1;
          setAdpAiExtras({ ...nextExtras });
          setAdpProgress({ done: doneCount, total: targets.length, current: subj.nameEn });
          setLoadingStatus(
            isUr
              ? `⚡ تیز رفتار موڈ: ${doneCount}/${targets.length} مضامین مکمل!`
              : `⚡ Turbo: ${doneCount}/${targets.length} subjects done!`
          );
        }
      };

      await Promise.all(Array.from({ length: concurrency }, () => worker()));
      if (fatalError) throw fatalError;
      if (failedSubjects.length > 0) {
        setError(
          isUr
            ? `${targets.length - failedSubjects.length}/${targets.length} مضامین تیار ہو گئے۔ کچھ مضامین عارضی خرابی کی وجہ سے رہ گئے: ${failedSubjects.slice(0, 4).join(', ')}`
            : `Completed ${targets.length - failedSubjects.length}/${targets.length} subjects. Retrying skipped subjects later: ${failedSubjects.slice(0, 4).join(', ')}`
        );
      }

      const finalPack = buildAdpPackMarkdown({
        subjects: targets,
        aiExtrasBySubject: nextExtras,
        search: adpSearch,
        includeAnswer: includeAnswerKey,
        includeExplanation: includeExplanations,
      });
      if (finalPack.markdown.trim()) {
        setLoadingStatus(isUr ? 'مکمل PDF تیار ہو رہا ہے...' : 'Building combined PDF...');
        await buildInlinePdf({
          contentOverride: finalPack.markdown,
          titleOverride: `ADP All Subjects Bilingual MCQs (${targets.length} Subjects)`,
          autoScroll: false,
        });
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} (${Object.keys(nextExtras).length} subjects saved below!)`
          : 'Stopped due to a temporary error.'
      );
    } finally {
      setLoading(false);
      setIsPaused(false);
      setLoadingStatus('');
    }
  };

  const handleGenerateStandard = async () => {
    if (loading) return;
    if (!topic.trim()) {
      setError(
        isUr
          ? 'براہِ کرم موضوع، باب یا اپنا سوال لکھیں۔'
          : 'Please enter a topic, chapter name, or study question.'
      );
      return;
    }

    stopSpeaking();
    setError(null);
    setSaved(false);
    setLoading(true);
    setPdfArtifact(null);

    try {
      let text = '';
      if (tab === 'paper') {
        setLoadingStatus(isUr ? 'مکمل امتحانی پرچہ تیار ہو رہا ہے...' : 'Building full exam paper...');
        text = await runStudyBatch({
          studyTask: 'Create a Complete Printable Exam / Question Paper',
          paperType,
          instituteName: instituteName.trim(),
          subject: resolvedSubject,
          level: resolvedLevel,
          board,
          topic: topic.trim(),
          timeAllowed,
          totalMarks,
          difficulty,
          mcqCount: String(Math.max(0, Math.min(50, Math.round(Number(paperMcqCount) || 0)))),
          shortCount: String(Math.max(0, Math.min(25, Math.round(Number(shortCount) || 0)))),
          longCount: String(Math.max(0, Math.min(10, Math.round(Number(longCount) || 0)))),
          includeAnswerKey: includeAnswerKey ? 'yes' : 'no',
          answerPlacement: includeAnswerKey ? (answerBelowEach ? 'inline' : 'end') : 'none',
          includeExplanations: includeExplanations ? 'yes' : 'no',
          outputLanguage,
          notes: extraNotes.trim(),
        });
      } else if (tab === 'notes') {
        setLoadingStatus(isUr ? 'مکمل اسٹڈی نوٹس بن رہے ہیں...' : 'Creating structured study notes...');
        text = await runStudyBatch({
          studyTask: notesMode,
          subject: resolvedSubject,
          level: resolvedLevel,
          board,
          topic: topic.trim(),
          difficulty,
          outputLanguage,
          notes: extraNotes.trim(),
        });
      } else if (tab === 'qa') {
        setLoadingStatus(isUr ? 'تفصیلی جواب تیار ہو رہا ہے...' : 'Solving your study question...');
        text = await runStudyBatch({
          studyTask: 'Answer this academic / study question completely and clearly step-by-step',
          subject: resolvedSubject,
          level: resolvedLevel,
          board,
          topic: topic.trim(),
          outputLanguage,
          notes: extraNotes.trim(),
        });
      }

      setOutput(text);
      if (text) {
        setLoadingStatus(isUr ? 'پی ڈی ایف تیار ہو رہا ہے...' : 'Building inline PDF preview...');
        await buildInlinePdf({ contentOverride: text });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate study material.');
    } finally {
      setLoading(false);
      setLoadingStatus('');
    }
  };

  const handleGenerateDiagram = async (customPrompt?: string) => {
    const promptToUse = (customPrompt || diagramPrompt || topic).trim();
    if (!promptToUse) {
      setError(
        isUr
          ? 'تصویر یا ڈایاگرام کے لیے موضوع لکھیں۔'
          : 'Please describe the diagram or educational image you want.'
      );
      return;
    }
    if (!user) {
      onRequireAuth();
      return;
    }
    setDiagramLoading(true);
    setError(null);
    try {
      const fullPrompt = `Clean educational textbook diagram and illustration for ${resolvedSubject} (${resolvedLevel}): ${promptToUse}. Clear crisp white background, accurate school-book style visual, sharp focus, easy to print inside a study PDF.`;
      const res = await apiRequest<{
        imageGenerated: boolean;
        imageDataUrl: string | null;
        svgDataUrl: string | null;
        limitationReason: string | null;
        creditsRemaining: number;
      }>('/api/ai/image', {
        method: 'POST',
        body: JSON.stringify({
          prompt: fullPrompt,
          style: 'Clean Educational Illustration',
          aspectRatio: '16:9',
          language,
        }),
      });
      const url = res.imageDataUrl || res.svgDataUrl || null;
      if (url) {
        setDiagramUrl(url);
        setDiagramIsVector(!res.imageDataUrl && Boolean(res.svgDataUrl));
        setDiagramCaption(promptToUse);
      }
      if (res.limitationReason) setError(res.limitationReason);
      if (typeof res.creditsRemaining === 'number') onCreditsUpdated(res.creditsRemaining);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate educational image.');
    } finally {
      setDiagramLoading(false);
    }
  };

  const handleCopy = () => {
    const text = getCombinedFullText();
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSave = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const text = getCombinedFullText();
    if (!text.trim()) return;
    try {
      await apiRequest('/api/saved', {
        method: 'POST',
        body: JSON.stringify({
          toolId: 'study',
          toolName: isUr ? 'AI اسٹڈی و اسسمنٹ' : 'AI Study & Assessment',
          title: `${resolvedLevel} • ${resolvedSubject}: ${topic.slice(0, 40) || tab}`,
          prompt: topic.slice(0, 200),
          content: text.slice(0, 250000),
        }),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch {
      setError(isUr ? 'محفوظ کرنے میں مسئلہ پیش آیا۔' : 'Could not save item.');
    }
  };

  const hasContent = Boolean(
    (tab === 'adp' && adpPack.markdown.trim()) || output.trim() || mcqBatches.length > 0 || diagramUrl
  );
  const progressPct =
    targetMcqTotal > 0 ? Math.min(100, Math.round((generatedMcqTotal / targetMcqTotal) * 100)) : 0;
  const volumeCount = Math.ceil(mcqBatches.length / VOLUME_BATCH_LIMIT);
  const adpAiGeneratedSubjectsCount = Object.keys(adpAiExtras).length;
  const adpTotalVerifiedCount = adpActiveSubjects.reduce(
    (acc, s) => acc + (VERIFIED_ADP_MCQS[s.id]?.length || 0),
    0
  );

  const TABS: Array<{ id: StudyTab; icon: React.ReactNode; en: string; ur: string }> = [
    { id: 'adp', icon: <GraduationCap className="w-4 h-4" />, en: `All Degrees & Subjects (${ADP_SUBJECT_DEFS.length})`, ur: `تمام ڈگریاں اور مضامین (${ADP_SUBJECT_DEFS.length})` },
    { id: 'mcqs', icon: <ListChecks className="w-4 h-4" />, en: 'Unlimited MCQs', ur: 'لامحدود MCQs' },
    { id: 'paper', icon: <FileQuestion className="w-4 h-4" />, en: 'Exam Paper', ur: 'امتحانی پرچہ' },
    { id: 'notes', icon: <BookOpen className="w-4 h-4" />, en: 'Study Notes', ur: 'اسٹڈی نوٹس' },
    { id: 'qa', icon: <HelpCircle className="w-4 h-4" />, en: 'Ask Question', ur: 'سوال پوچھیں' },
    { id: 'diagram', icon: <ImageIcon className="w-4 h-4" />, en: 'Diagram / Image', ur: 'تصویر / ڈایاگرام' },
  ];

  const isOutputRtl = outputLanguage === 'Urdu' || (outputLanguage === 'Auto' && isUr);

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      {/* Header */}
      <div className="rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-500/10 via-white to-sky-500/10 dark:from-indigo-950/50 dark:via-[#0D132D] dark:to-sky-950/30 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-indigo-600 dark:text-indigo-400 text-xs font-semibold">
            <GraduationCap className="w-4 h-4" />
            <span>{isUr ? 'آل کلاسز اسسمنٹ اسٹوڈیو (ADP، BS، میٹرک تا PhD)' : 'ALL-CLASS ASSESSMENT & PDF STUDIO'}</span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {isUr
              ? 'ہر کلاس کے پیپر، 10 ہزار+ MCQs اور نیچے لائیو کھلنے والا پی ڈی ایف'
              : 'Every Class & Degree (ADP–PhD) • Bulk MCQs • Live In-App PDF'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
            {isUr
              ? 'ADP، BS، B.Ed، F.Sc، میٹرک، MBBS، LLB یا کوئی بھی اپنی کلاس منتخب کریں — پیپر اور MCQs کے نیچے اصل PDF فوراً کھل کر نظر آئے گا۔'
              : 'Create exams, notes, diagrams, and bulk MCQ banks (up to 20,000 in resumable batches of 25) with a live viewable PDF right below.'}
          </p>
        </div>

        <div className="shrink-0">
          <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
            {isUr ? 'پیپر / جواب کی زبان' : 'Output Language'}
          </label>
          <select
            value={outputLanguage}
            onChange={(e) => setOutputLanguage(e.target.value as 'Auto' | 'Urdu' | 'English' | 'Bilingual')}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090E23] text-xs font-semibold text-slate-900 dark:text-white"
          >
            <option value="Auto">{isUr ? 'خودکار (Auto)' : 'Auto'}</option>
            <option value="Urdu">{isUr ? 'اردو (Urdu)' : 'Urdu (اردو)'}</option>
            <option value="English">{isUr ? 'انگریزی (English)' : 'English'}</option>
            <option value="Bilingual">{isUr ? 'دونوں (اردو + انگریزی)' : 'Bilingual (Urdu + EN)'}</option>
          </select>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              setError(null);
            }}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              tab === item.id
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-white dark:bg-[#0D132D] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-indigo-500/50'
            }`}
          >
            {item.icon}
            <span>{isUr ? item.ur : item.en}</span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Controls Panel */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D132D] p-5 space-y-4">
          {tab === 'adp' ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5 space-y-1">
                <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  {isUr
                    ? `✓ ${ADP_SUBJECT_DEFS.length} مضامین بمع Biodiversity & Conservation اور Entrepreneurship فوری تیار!`
                    : `✓ ${ADP_SUBJECT_DEFS.length} Subjects incl. Biodiversity & Conservation & Entrepreneurship Ready!`}
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {isUr
                    ? `${adpTotalVerifiedCount} تصدیق شدہ دو لسانی MCQs (اوپر انگریزی، نیچے اردو، اور ہر سوال کے فوراً نیچے درست جواب) — ADP، BS، B.A/B.Sc، B.Ed، LLB، انٹر اور میٹرک کے تمام سمسٹرز (1st, 2nd, 3rd, 4th, 5th–8th) کے لیے۔`
                    : `${adpTotalVerifiedCount} hand-checked bilingual MCQs (English top, Urdu below, Answer right underneath each MCQ) for ADP, BS, B.A/B.Sc/B.Com, B.Ed, LLB, Inter, Matric & all semesters.`}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {isUr ? 'ڈگری / پروگرام' : 'Degree / Program'}
                  </label>
                  <select
                    value={adpDegree}
                    onChange={(e) => setAdpDegree(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs text-slate-900 dark:text-white"
                  >
                    {DEGREE_PROGRAMS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {isUr ? d.labelUr : d.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {isUr ? 'سمسٹر / سال / پیپر' : 'Semester / Year / Paper'}
                  </label>
                  <select
                    value={adpSemester}
                    onChange={(e) => setAdpSemester(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs text-slate-900 dark:text-white"
                  >
                    {SEMESTER_OPTIONS.map((sem) => (
                      <option key={sem.id} value={sem.id}>
                        {isUr ? sem.labelUr : sem.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {isUr ? 'گروپ / ٹریک منتخب کریں' : 'Track / Group'}
                </label>
                <select
                  value={adpTrack}
                  onChange={(e) => {
                    setAdpTrack(e.target.value as AdpTrackId);
                    setAdpSubjectFilter('all');
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs sm:text-sm text-slate-900 dark:text-white"
                >
                  {ADP_TRACKS.map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {isUr ? tr.labelUr : tr.labelEn}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {isUr ? 'مضمون فلٹر (یا سب ایک ساتھ)' : 'Subject Filter (or All Together)'}
                </label>
                <select
                  value={adpSubjectFilter}
                  onChange={(e) => setAdpSubjectFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs sm:text-sm text-slate-900 dark:text-white"
                >
                  <option value="all">
                    {isUr
                      ? `تمام ${adpTrackSubjects.length} مضامین ایک ساتھ (بمع Biodiversity & Entrepreneurship)`
                      : `All ${adpTrackSubjects.length} Subjects Together`}
                  </option>
                  {adpTrackSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.featured ? '★ ' : ''}
                      {s.nameEn} — {s.nameUr} ({(VERIFIED_ADP_MCQS[s.id]?.length || 0)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {isUr ? 'سوال یا لفظ تلاش کریں (اردو / انگریزی)' : 'Search MCQs (English or Urdu)'}
                </label>
                <input
                  type="text"
                  value={adpSearch}
                  onChange={(e) => setAdpSearch(e.target.value)}
                  placeholder={isUr ? 'مثلاً: SWOT, SMEDA, Zakat, CPU, GDP...' : 'e.g., SWOT, SMEDA, Zakat, CPU, GDP...'}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs sm:text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-700 dark:text-slate-300">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeAnswerKey}
                    onChange={(e) => setIncludeAnswerKey(e.target.checked)}
                    className="rounded accent-indigo-600"
                  />
                  <span>{isUr ? 'ہر MCQ کے فوراً نیچے جواب' : 'Answer below each MCQ'}</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeExplanations}
                    onChange={(e) => setIncludeExplanations(e.target.checked)}
                    className="rounded accent-indigo-600"
                  />
                  <span>{isUr ? 'مختصر وضاحت' : 'Explanations'}</span>
                </label>
              </div>

              <button
                type="button"
                disabled={pdfBuilding || !adpPack.markdown.trim()}
                onClick={() =>
                  void buildInlinePdf({
                    contentOverride: adpPack.markdown,
                    titleOverride:
                      adpSubjectFilter === 'all'
                        ? `ADP All Subjects Bilingual MCQs (${adpTrackSubjects.length} Subjects)`
                        : `${adpActiveSubjects[0]?.nameEn || 'ADP'} Bilingual MCQs`,
                    autoScroll: true,
                  })
                }
                className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {pdfBuilding ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
                <span>
                  {isUr
                    ? `مکمل ${adpActiveSubjects.length} مضامین کا PDF ایک ساتھ بنائیں`
                    : `Build Combined PDF (${adpActiveSubjects.length} Subjects)`}
                </span>
              </button>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {isUr
                      ? 'مزید تازہ AI MCQs تمام مضامین میں ایک ساتھ شامل کریں'
                      : 'Generate Fresh AI MCQs Across All Selected Subjects'}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {isUr
                      ? 'ہر منتخب مضمون کے لیے تازہ امتحانی سوالات (انگریزی + اردو + جواب فوراً نیچے) خودکار ترتیب میں بنائے جائیں گے۔'
                      : 'Loops through each selected subject with authentic HEC/ADP syllabus prompts and appends bilingual MCQs with inline answers.'}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[5, 10, 15, 25].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setAdpAiPerSubject(num)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        adpAiPerSubject === num
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      +{num} {isUr ? '/ مضمون' : '/ subj'}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void runAdpAllSubjectsGeneration()}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  <span>
                    {loading
                      ? `${loadingStatus} (${formatTimer(elapsedSec)})`
                      : isUr
                        ? `⚡ 2 منٹ میں ${adpActiveSubjects.length} مضامین کے +${adpAiPerSubject} MCQs بنائیں`
                        : `⚡ Turbo Generate +${adpAiPerSubject} × ${adpActiveSubjects.length} Subjects (< 2 min)`}
                  </span>
                </button>

                {loading && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const nextPause = !pauseBatchRef.current;
                        pauseBatchRef.current = nextPause;
                        setIsPaused(nextPause);
                      }}
                      className="py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                      <span>{isPaused ? (isUr ? 'جاری رکھیں' : 'Resume') : isUr ? 'عارضی روکیں' : 'Pause'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopBatchRef.current = true;
                        pauseBatchRef.current = false;
                        setIsPaused(false);
                      }}
                      className="py-2 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5" />
                      <span>{isUr ? 'روک کر PDF بنائیں' : 'Stop & PDF'}</span>
                    </button>
                  </div>
                )}

                {adpProgress && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                      <span className="truncate pr-2">{adpProgress.current}</span>
                      <span className="shrink-0 font-semibold">
                        {loading ? `${formatTimer(elapsedSec)} • ` : ''}
                        {adpProgress.done} / {adpProgress.total}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 transition-all duration-300"
                        style={{
                          width: `${Math.min(100, Math.round((adpProgress.done / Math.max(1, adpProgress.total)) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {!loading && adpAiGeneratedSubjectsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setAdpAiExtras({})}
                    className="w-full py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    {isUr
                      ? `اضافی AI MCQs صاف کریں (${adpAiGeneratedSubjectsCount} مضامین)`
                      : `Clear Extra AI MCQs (${adpAiGeneratedSubjectsCount} subjects)`}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
          {/* Class / Degree */}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {isUr ? 'کلاس / ڈگری / پروگرام (ADP اور تمام کلاسز)' : 'Class / Degree / Program'}
            </label>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs sm:text-sm text-slate-900 dark:text-white"
            >
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
            {level === 'Other (Custom Class / Degree)' && (
              <input
                type="text"
                value={customLevel}
                onChange={(e) => setCustomLevel(e.target.value)}
                placeholder={isUr ? 'اپنی کلاس یا ڈگری کا نام لکھیں...' : 'Type your class or degree name...'}
                className="mt-2 w-full px-3 py-2 rounded-xl border border-indigo-400/50 bg-slate-50 dark:bg-[#090E23] text-xs text-slate-900 dark:text-white"
              />
            )}
          </div>

          {/* Subject */}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {isUr ? 'مضمون (Subject)' : 'Subject'}
            </label>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs sm:text-sm text-slate-900 dark:text-white"
            >
              {SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            {subject === 'Other (Custom Subject)' && (
              <input
                type="text"
                value={customSubject}
                onChange={(e) => setCustomSubject(e.target.value)}
                placeholder={isUr ? 'اپنے مضمون کا نام لکھیں...' : 'Type your subject name...'}
                className="mt-2 w-full px-3 py-2 rounded-xl border border-indigo-400/50 bg-slate-50 dark:bg-[#090E23] text-xs text-slate-900 dark:text-white"
              />
            )}
          </div>

          {tab === 'diagram' ? (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {isUr ? 'تعلیمی تصویر / ڈایاگرام کی تفصیل *' : 'Diagram / Educational Image Description *'}
                </label>
                <textarea
                  rows={4}
                  value={diagramPrompt}
                  onChange={(e) => setDiagramPrompt(e.target.value)}
                  placeholder={
                    isUr
                      ? 'مثلاً: انسانی دل کی ساخت، فوٹو سنتھیسز کا عمل، شمسی نظام، یا کمپیوٹر نیٹ ورک...'
                      : 'e.g., Human heart anatomy, photosynthesis process, solar system, computer network topology...'
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-sm text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="button"
                disabled={diagramLoading}
                onClick={() => void handleGenerateDiagram()}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {diagramLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
                <span>{diagramLoading ? (isUr ? 'تصویر بن رہی ہے...' : 'Creating Diagram...') : isUr ? 'تصویر / ڈایاگرام بنائیں' : 'Generate Study Diagram'}</span>
              </button>
            </div>
          ) : (
            <>
              {tab === 'mcqs' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                      {isUr
                        ? 'جتنے مرضی MCQs بنائیں (10 تا 20,000)'
                        : 'Target MCQ Count (10 to 20,000 in 25-MCQ batches)'}
                    </label>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {[25, 50, 100, 500, 1000, 5000, 10000, 20000].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setTargetMcqTotal(num)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                            targetMcqTotal === num
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {num.toLocaleString()}
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      min={1}
                      max={20000}
                      value={targetMcqTotal}
                      onChange={(e) => setTargetMcqTotal(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-sm font-semibold text-slate-900 dark:text-white"
                    />
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                      {isUr
                        ? `بڑے بینک (مثلاً 1,000 یا 10,000 MCQs) 25، 25 کے اصلی AI بیچز میں لگاتار بنتے ہیں (کل بیچز: ${Math.ceil(Math.max(1, targetMcqTotal) / MCQ_BATCH_SIZE)})۔ آپ کسی بھی وقت Pause یا Stop کر کے PDF لے سکتے ہیں۔`
                        : `Large banks generate continuously in unique 25-MCQ AI batches (${Math.ceil(Math.max(1, targetMcqTotal) / MCQ_BATCH_SIZE)} batches). Credits apply per batch; Pause/Stop/Export PDF anytime.`}
                    </p>
                  </div>
                </div>
              )}

              {tab === 'paper' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      {isUr ? 'پیپر کی قسم' : 'Paper Type'}
                    </label>
                    <select
                      value={paperType}
                      onChange={(e) => setPaperType(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs sm:text-sm text-slate-900 dark:text-white"
                    >
                      {PAPER_TYPES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        {isUr ? 'یونیورسٹی / بورڈ' : 'Board / University'}
                      </label>
                      <select
                        value={board}
                        onChange={(e) => setBoard(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs text-slate-900 dark:text-white"
                      >
                        {BOARDS.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                        {isUr ? 'کالج / اسکول / اکیڈمی' : 'Institute Name'}
                      </label>
                      <input
                        type="text"
                        value={instituteName}
                        onChange={(e) => setInstituteName(e.target.value)}
                        placeholder={isUr ? 'PDF ہیڈر پر لکھا آئے گا' : 'Printed on PDF header'}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        MCQs
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={paperMcqCount}
                        onChange={(e) => setPaperMcqCount(Number(e.target.value))}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        {isUr ? 'مختصر' : 'Short Qs'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={25}
                        value={shortCount}
                        onChange={(e) => setShortCount(Number(e.target.value))}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        {isUr ? 'تفصیلی' : 'Long Qs'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={10}
                        value={longCount}
                        onChange={(e) => setLongCount(Number(e.target.value))}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        {isUr ? 'کل وقت' : 'Time Allowed'}
                      </label>
                      <input
                        type="text"
                        value={timeAllowed}
                        onChange={(e) => setTimeAllowed(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        {isUr ? 'کل نمبر' : 'Total Marks'}
                      </label>
                      <input
                        type="text"
                        value={totalMarks}
                        onChange={(e) => setTotalMarks(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {tab === 'notes' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {isUr ? 'نوٹس کی قسم' : 'Notes Style'}
                  </label>
                  <select
                    value={notesMode}
                    onChange={(e) => setNotesMode(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs sm:text-sm text-slate-900 dark:text-white"
                  >
                    {NOTES_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {(tab === 'paper' || tab === 'mcqs') && (
                <div className="space-y-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                      {isUr ? 'مشکل کی سطح' : 'Difficulty'}
                    </label>
                    <select
                      value={difficulty}
                      onChange={(e) => setDifficulty(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs text-slate-900 dark:text-white"
                    >
                      <option value="Easy (Conceptual)">{isUr ? 'آسان' : 'Easy'}</option>
                      <option value="Balanced (Board Standard)">{isUr ? 'درمیانہ (معیاری)' : 'Balanced'}</option>
                      <option value="Hard (Challenge / Entry Test)">{isUr ? 'مشکل / کمپیٹیٹیو' : 'Hard / Entry Test'}</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1 text-xs text-slate-700 dark:text-slate-300">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeAnswerKey}
                        onChange={(e) => setIncludeAnswerKey(e.target.checked)}
                        className="rounded accent-indigo-600"
                      />
                      <span>{isUr ? 'جوابات شامل کریں' : 'Include Answers'}</span>
                    </label>
                    {includeAnswerKey && (
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={answerBelowEach}
                          onChange={(e) => setAnswerBelowEach(e.target.checked)}
                          className="rounded accent-indigo-600"
                        />
                        <span>{isUr ? 'ہر MCQ کے فوراً نیچے جواب' : 'Answer below each MCQ'}</span>
                      </label>
                    )}
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeExplanations}
                        onChange={(e) => setIncludeExplanations(e.target.checked)}
                        className="rounded accent-indigo-600"
                      />
                      <span>{isUr ? 'وضاحت' : 'Explanations'}</span>
                    </label>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {tab === 'qa'
                    ? isUr
                      ? 'اپنا سوال لکھیں *'
                      : 'Enter Your Question *'
                    : isUr
                      ? 'کتاب / باب / موضوع کی تفصیل *'
                      : 'Book / Chapter / Topic *'}
                </label>
                <textarea
                  rows={tab === 'qa' ? 5 : 3}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder={
                    tab === 'qa'
                      ? isUr
                        ? 'کسی بھی کلاس یا مضمون کا کوئی بھی سوال یہاں لکھیں...'
                        : 'Ask any question from ADP, BS, Matric, Inter, Medical, Law, etc...'
                      : isUr
                        ? 'مثلاً: تعلیمی نفسیات، سیکھنے کے نظریات، یا پورا نصاب...'
                        : 'e.g., Educational Psychology, Theories of Learning, or Full Syllabus...'
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {isUr ? 'مزید ہدایات (اختیاری)' : 'Extra Instructions (optional)'}
                </label>
                <input
                  type="text"
                  value={extraNotes}
                  onChange={(e) => setExtraNotes(e.target.value)}
                  placeholder={isUr ? 'مثلاً: ماضی کے اہم امتحانی سوالات شامل کریں' : 'e.g., Focus on past-paper & conceptual questions'}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#090E23] text-xs text-slate-900 dark:text-white"
                />
              </div>

              {/* Action Buttons */}
              <div className="space-y-2 pt-1">
                {tab === 'mcqs' ? (
                  <>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void runMcqBatchLoop('fresh')}
                      className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                      <span>
                        {loading
                          ? `${loadingStatus} (${formatTimer(elapsedSec)})`
                          : isUr
                            ? `⚡ ${targetMcqTotal.toLocaleString()} MCQs تیز رفتار موڈ میں بنائیں`
                            : `⚡ Turbo Generate ${targetMcqTotal.toLocaleString()} MCQs`}
                      </span>
                    </button>

                    {loading && (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const nextPause = !pauseBatchRef.current;
                            pauseBatchRef.current = nextPause;
                            setIsPaused(nextPause);
                          }}
                          className="py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                          <span>{isPaused ? (isUr ? 'جاری رکھیں' : 'Resume') : isUr ? 'عارضی روکیں' : 'Pause'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            stopBatchRef.current = true;
                            pauseBatchRef.current = false;
                            setIsPaused(false);
                          }}
                          className="py-2 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Square className="w-3.5 h-3.5" />
                          <span>{isUr ? 'روک کر PDF بنائیں' : 'Stop & Build PDF'}</span>
                        </button>
                      </div>
                    )}

                    {!loading && generatedMcqTotal > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {generatedMcqTotal < targetMcqTotal ? (
                          <button
                            type="button"
                            onClick={() => void runMcqBatchLoop('resume')}
                            className="py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>{isUr ? `جاری رکھیں (${generatedMcqTotal}/${targetMcqTotal})` : `Resume (${generatedMcqTotal}/${targetMcqTotal})`}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void runMcqBatchLoop('append-one')}
                            className="py-2 rounded-xl border border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{isUr ? '+ مزید 25 MCQs شامل کریں' : '+ Add 25 More MCQs'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setMcqBatches([]);
                            setGeneratedMcqTotal(0);
                            setPdfArtifact(null);
                          }}
                          className="py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{isUr ? 'نیا بینک شروع کریں' : 'Clear Bank'}</span>
                        </button>
                      </div>
                    )}

                    {(loading || generatedMcqTotal > 0) && (
                      <div className="space-y-1 pt-1">
                        <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          <span>
                            {isUr
                              ? `تیار شدہ: ${generatedMcqTotal.toLocaleString()} / ${targetMcqTotal.toLocaleString()}`
                              : `Generated: ${generatedMcqTotal.toLocaleString()} / ${targetMcqTotal.toLocaleString()}`}
                          </span>
                          <span>{progressPct}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-indigo-600 transition-all duration-300"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleGenerateStandard()}
                    className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    <span>
                      {loading
                        ? loadingStatus || (isUr ? 'تیار ہو رہا ہے...' : 'Generating...')
                        : tab === 'paper'
                          ? isUr
                            ? 'مکمل پیپر + پی ڈی ایف بنائیں'
                            : 'Generate Paper + Live PDF'
                          : tab === 'notes'
                            ? isUr
                              ? 'نوٹس + پی ڈی ایف بنائیں'
                              : 'Generate Notes + Live PDF'
                            : isUr
                              ? 'مکمل جواب + پی ڈی ایف'
                              : 'Get Answer + Live PDF'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={diagramLoading || !topic.trim()}
                  onClick={() => void handleGenerateDiagram(topic)}
                  className="w-full py-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {diagramLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />}
                  <span>{isUr ? 'اس موضوع کی تصویر / ڈایاگرام بھی بنائیں' : 'Also Generate Diagram for This Topic'}</span>
                </button>
              </div>
            </>
          )}
            </>
          )}
        </div>

        {/* Right Column: Result + LIVE INLINE PDF VIEWER BELOW */}
        <div className="lg:col-span-7 space-y-5">
          {/* Output Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D132D] p-5 space-y-4 min-h-[340px] flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                  {tab === 'adp'
                    ? isUr
                      ? `ADP تمام مضامین — ${adpPack.totalMcqs} تصدیق شدہ MCQs${adpAiGeneratedSubjectsCount > 0 ? ` (+${adpAiGeneratedSubjectsCount} AI مضامین)` : ''}`
                      : `ADP All Subjects — ${adpPack.totalMcqs} Verified MCQs${adpAiGeneratedSubjectsCount > 0 ? ` (+${adpAiGeneratedSubjectsCount} AI Subjects)` : ''}`
                    : tab === 'mcqs' && mcqBatches.length > 0
                      ? isUr
                        ? `MCQs بینک — کل ${generatedMcqTotal.toLocaleString()} MCQs`
                        : `MCQ Bank — ${generatedMcqTotal.toLocaleString()} MCQs`
                      : isUr
                        ? 'تیار شدہ پیپر / نوٹس / جواب'
                        : 'Generated Paper / Notes / Answer'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {tab === 'adp'
                    ? isUr
                      ? 'اوپر انگریزی • نیچے اردو • ہر سوال کے فوراً نیچے درست جواب'
                      : 'English on top • Urdu below • Verified Answer right underneath each MCQ'
                    : `${resolvedLevel} • ${resolvedSubject}`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {getCurrentDisplayText() && (
                  <>
                    <button
                      type="button"
                      onClick={toggleReadAloud}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border cursor-pointer ${
                        speaking
                          ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {speaking ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                      <span>{speaking ? (isUr ? 'روکیں' : 'Stop') : isUr ? 'سنیں' : 'Listen'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? (isUr ? 'کاپی ہو گیا' : 'Copied') : isUr ? 'کاپی' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSave()}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                      <span>{saved ? (isUr ? 'محفوظ' : 'Saved') : isUr ? 'سیو کریں' : 'Save'}</span>
                    </button>
                  </>
                )}
                {hasContent && (
                  <button
                    type="button"
                    disabled={pdfBuilding}
                    onClick={() => void buildInlinePdf({ autoScroll: true })}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer disabled:opacity-50"
                  >
                    {pdfBuilding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
                    <span>{isUr ? 'PDF بنائیں / تازہ کریں' : 'Build PDF Below'}</span>
                  </button>
                )}
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs sm:text-sm">
                {error}
              </div>
            )}

            {/* Diagram Preview */}
            {diagramUrl && (
              <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white">
                <img
                  src={diagramUrl}
                  alt={diagramCaption || 'Study Diagram'}
                  className="w-full max-h-72 object-contain block bg-white"
                />
                <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-[#090E23] border-t border-slate-200 dark:border-slate-700 text-xs">
                  <span className="text-slate-600 dark:text-slate-300 truncate">
                    {isUr ? 'تعلیمی ڈایاگرام (PDF میں خود شامل)' : 'Diagram (embedded inside PDF)'}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={diagramUrl}
                      download={diagramIsVector ? 'hassan-ai-diagram.svg' : 'hassan-ai-diagram.jpg'}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white font-medium"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{isUr ? 'تصویر' : 'Image'}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setDiagramUrl(null)}
                      className="text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      {isUr ? 'ہٹائیں' : 'Remove'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* MCQ Pagination Bar */}
            {tab === 'mcqs' && mcqBatches.length > 0 && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#090E23] border border-slate-200 dark:border-slate-800 text-xs">
                <button
                  type="button"
                  disabled={activeMcqPage <= 0}
                  onClick={() => setActiveMcqPage((p) => Math.max(0, p - 1))}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>{isUr ? 'پچھلا بیچ' : 'Prev'}</span>
                </button>
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {isUr
                    ? `بیچ ${activeMcqPage + 1} / ${mcqBatches.length} (سوال ${mcqBatches[activeMcqPage]?.startNum}–${mcqBatches[activeMcqPage]?.endNum})`
                    : `Batch ${activeMcqPage + 1} / ${mcqBatches.length} (Q${mcqBatches[activeMcqPage]?.startNum}–Q${mcqBatches[activeMcqPage]?.endNum})`}
                </span>
                <button
                  type="button"
                  disabled={activeMcqPage >= mcqBatches.length - 1}
                  onClick={() => setActiveMcqPage((p) => Math.min(mcqBatches.length - 1, p + 1))}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{isUr ? 'اگلا بیچ' : 'Next'}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {getCurrentDisplayText() ? (
              <div className="flex-1 overflow-x-auto max-h-[520px] overflow-y-auto pr-1">
                <MarkdownRenderer content={getCurrentDisplayText()} isRtl={isOutputRtl} />
              </div>
            ) : (
              !diagramUrl && (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-10 space-y-2.5 text-slate-500 dark:text-slate-400">
                  <GraduationCap className="w-12 h-12 text-indigo-500/40" />
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    {isUr
                      ? 'بائیں طرف سے ADP یا کوئی بھی کلاس اور مضمون منتخب کریں'
                      : 'Select ADP or any class/degree and subject on the left'}
                  </p>
                  <p className="text-xs max-w-md">
                    {isUr
                      ? 'جواب تیار ہوتے ہی نیچے اصل پی ڈی ایف خود بن کر کھل جائے گا!'
                      : 'As soon as your paper, notes, or MCQs finish generating, the real viewable PDF appears right below!'}
                  </p>
                </div>
              )
            )}
          </div>

          {/* LIVE PDF CARD DIRECTLY BELOW OUTPUT */}
          <div
            ref={pdfSectionRef}
            className="rounded-2xl border-2 border-indigo-500/35 bg-gradient-to-b from-indigo-500/5 to-white dark:from-indigo-950/30 dark:to-[#0D132D] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                    {isUr ? 'آپ کی پی ڈی ایف فائل (یہیں کھول کر دیکھیں)' : 'Your Ready PDF Document (Open & View Here)'}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {pdfBuilding
                      ? isUr
                        ? 'A4 پی ڈی ایف صفحے تیار ہو رہے ہیں...'
                        : 'Rendering crisp A4 PDF pages...'
                      : pdfArtifact
                        ? `${pdfArtifact.filename}  •  ${pdfArtifact.pageCount} ${isUr ? 'صفحات' : 'pages'}`
                        : isUr
                          ? 'پیپر یا MCQs بننے کے بعد PDF یہاں نیچے موجود ہو گا اور کھل بھی سکے گا۔'
                          : 'Your generated PDF file will appear and open right here below.'}
                  </p>
                </div>
              </div>

              {pdfArtifact && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPdfViewPage(0);
                      setPdfModalOpen(true);
                    }}
                    className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                    <span>{isUr ? 'پی ڈی ایف کھولیں' : 'Open PDF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerDownloadArtifact(pdfArtifact)}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileDown className="w-4 h-4" />
                    <span>{isUr ? 'پی ڈی ایف ڈاؤن لوڈ' : 'Download PDF'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Volume downloads for very large MCQ banks */}
            {tab === 'mcqs' && volumeCount > 1 && (
              <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/5 p-3 space-y-2">
                <div className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                  {isUr
                    ? `بڑے MCQ بینک کے حصے (${volumeCount} PDF فائلیں — ہر حصہ ~200 MCQs):`
                    : `Large Bank Split into ${volumeCount} Clean PDF Volumes (~200 MCQs each):`}
                </div>
                <div className="flex flex-wrap gap-2">
                  {Array.from({ length: volumeCount }).map((_, vi) => {
                    const bStart = mcqBatches[vi * VOLUME_BATCH_LIMIT]?.startNum;
                    const lastBatch = mcqBatches[Math.min((vi + 1) * VOLUME_BATCH_LIMIT, mcqBatches.length) - 1];
                    return (
                      <button
                        key={vi}
                        type="button"
                        disabled={pdfBuilding}
                        onClick={() => void handleDownloadPdfVolume(vi)}
                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#090E23] border border-indigo-400/40 text-xs font-medium text-indigo-700 dark:text-indigo-300 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        <span>{isUr ? `حصہ ${vi + 1} (Q${bStart}–Q${lastBatch?.endNum})` : `Part ${vi + 1} (Q${bStart}–Q${lastBatch?.endNum})`}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Inline Rendered PDF Pages directly on page! */}
            {pdfArtifact && pdfArtifact.previewPages.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                  <button
                    type="button"
                    disabled={pdfViewPage <= 0}
                    onClick={() => setPdfViewPage((p) => Math.max(0, p - 1))}
                    className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090E23] disabled:opacity-40 cursor-pointer"
                  >
                    {isUr ? '← پچھلا صفحہ' : '← Prev Page'}
                  </button>
                  <span className="font-semibold">
                    {isUr
                      ? `PDF صفحہ ${pdfViewPage + 1} / ${pdfArtifact.previewPages.length}`
                      : `PDF Page ${pdfViewPage + 1} / ${pdfArtifact.previewPages.length}`}
                  </span>
                  <button
                    type="button"
                    disabled={pdfViewPage >= pdfArtifact.previewPages.length - 1}
                    onClick={() => setPdfViewPage((p) => Math.min(pdfArtifact.previewPages.length - 1, p + 1))}
                    className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090E23] disabled:opacity-40 cursor-pointer"
                  >
                    {isUr ? 'اگلا صفحہ →' : 'Next Page →'}
                  </button>
                </div>

                <div
                  onClick={() => setPdfModalOpen(true)}
                  className="rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-slate-200/70 dark:bg-slate-900 p-2 sm:p-4 flex justify-center cursor-zoom-in"
                >
                  <img
                    src={pdfArtifact.previewPages[pdfViewPage]}
                    alt={`PDF Page ${pdfViewPage + 1}`}
                    className="w-full max-w-[540px] rounded-lg shadow-lg bg-white block"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Fullscreen In-App PDF Viewer Modal (Zero window.open!) */}
      {pdfModalOpen && pdfArtifact && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex flex-col">
          <div className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-white">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="w-4 h-4 text-rose-400 shrink-0" />
              <span className="font-semibold text-sm truncate">{pdfArtifact.filename}</span>
              <span className="text-xs text-slate-400 shrink-0">({pdfArtifact.pageCount} {isUr ? 'صفحات' : 'pages'})</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="hidden sm:flex items-center rounded-lg bg-slate-800 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setPdfViewMode('pages')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${pdfViewMode === 'pages' ? 'bg-indigo-600 text-white' : 'text-slate-300'}`}
                >
                  {isUr ? 'صفحات' : 'Pages'}
                </button>
                <button
                  type="button"
                  onClick={() => setPdfViewMode('native')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${pdfViewMode === 'native' ? 'bg-indigo-600 text-white' : 'text-slate-300'}`}
                >
                  {isUr ? 'PDF ویور' : 'Native PDF'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => triggerDownloadArtifact(pdfArtifact)}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>{isUr ? 'ڈاؤن لوڈ' : 'Download'}</span>
              </button>
              <button
                type="button"
                aria-label="Close PDF viewer"
                onClick={() => setPdfModalOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 sm:p-6">
            {pdfViewMode === 'native' ? (
              <iframe
                src={pdfArtifact.blobUrl}
                title={pdfArtifact.filename}
                className="w-full h-full min-h-[75vh] rounded-xl bg-white border border-slate-700"
              />
            ) : (
              <div className="max-w-3xl mx-auto space-y-5">
                {pdfArtifact.previewPages.map((src, idx) => (
                  <div key={idx} className="space-y-1.5">
                    <div className="text-center text-xs text-slate-400">
                      {isUr ? `صفحہ ${idx + 1} / ${pdfArtifact.previewPages.length}` : `Page ${idx + 1} / ${pdfArtifact.previewPages.length}`}
                    </div>
                    <img
                      src={src}
                      alt={`PDF page ${idx + 1}`}
                      className="w-full rounded-xl shadow-2xl bg-white block"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
