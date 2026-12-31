export type Language = 'en' | 'ur';
export type ThemeMode = 'dark' | 'light';

export type ToolId =
  | 'chat'
  | 'writer'
  | 'image'
  | 'video'
  | 'coding'
  | 'translator'
  | 'study'
  | 'business'
  | 'social'
  | 'youtube'
  | 'logo'
  | 'resume'
  | 'email'
  | 'summarizer'
  | 'math'
  | 'calculator'
  | 'connect'
  | 'website-builder'
  | 'app-builder'
  | 'public-showcase'
  | 'vpn-store'
  | 'saved-vault'
  | 'games-arcade'
  | 'live-studio'
  | 'auto-publisher'
  | 'whatsapp-bot'
  | 'camera-studio'
  | 'social-services'
  | 'marketplace'
  | 'device-guard'
  | 'creator-hub'
  | 'watch-earn'
  | 'voice';

export type ToolCategory = 'all' | 'conversation' | 'creative' | 'productivity' | 'technical' | 'education';

export interface ToolDefinition {
  id: ToolId;
  nameEn: string;
  nameUr: string;
  shortDescEn: string;
  shortDescUr: string;
  category: Exclude<ToolCategory, 'all'>;
  creditCost: number;
  guestAllowed: boolean;
  popular?: boolean;
  iconName: string;
}

export const TOOLS_CATALOG: ToolDefinition[] = [
  {
    id: 'creator-hub',
    nameEn: 'Creator Videos & Monetization',
    nameUr: 'کریئیٹر ویڈیوز اور مونیٹائزیشن',
    shortDescEn: 'Post videos, grow subscribers, and unlock monetization at 100 subscribers, 20 referrals, and 1,000 views.',
    shortDescUr: 'اپنی ویڈیوز ڈالیں اور 100 سبسکرائبر، 20 ریفر اور 1,000 ویوز پر اکاؤنٹ مونیٹائز کر کے ارننگ شروع کریں۔',
    category: 'creative',
    creditCost: 0,
    guestAllowed: true,
    popular: true,
    iconName: 'PlaySquare',
  },
  {
    id: 'watch-earn',
    nameEn: 'Watch & Earn (+2 Credits)',
    nameUr: 'واچ اینڈ ارن (+2 کریڈٹ)',
    shortDescEn: 'Watch videos from our official YouTube channel TLP MEDIA 786 and earn +2 in-app credits per video.',
    shortDescUr: 'ہمارے آفیشل یوٹیوب چینل TLP MEDIA 786 کی ویڈیوز دیکھیں اور ہر ویڈیو کے 2 کریڈٹ حاصل کریں۔',
    category: 'creative',
    creditCost: 0,
    guestAllowed: true,
    popular: true,
    iconName: 'Youtube',
  },
  {
    id: 'chat',
    nameEn: 'AI Chat, Voice & Call',
    nameUr: 'اے آئی چیٹ، آواز اور کال',
    shortDescEn: 'Unified ChatGPT-style chat with voice input, spoken replies, and live AI voice call in one screen.',
    shortDescUr: 'چیٹ جی پی ٹی کی طرح ایک ہی جگہ چیٹ، مائیک ان پٹ، بولتا ہوا جواب اور لائیو AI کال۔',
    category: 'conversation',
    creditCost: 1,
    guestAllowed: true,
    popular: true,
    iconName: 'MessageSquare',
  },
  {
    id: 'writer',
    nameEn: 'AI Writer',
    nameUr: 'اے آئی رائٹر',
    shortDescEn: 'Articles, stories, essays, and structured blog posts in any tone.',
    shortDescUr: 'مضامین، کہانیاں، اور بلاگ پوسٹس کسی بھی انداز میں تحریر کریں۔',
    category: 'creative',
    creditCost: 2,
    guestAllowed: true,
    popular: true,
    iconName: 'PenTool',
  },
  {
    id: 'image',
    nameEn: 'AI Image & Editor',
    nameUr: 'اے آئی امیج اور فوٹو ایڈیٹر',
    shortDescEn: 'Create AI visuals, vector graphics, and edit photos with Urdu/English overlays.',
    shortDescUr: 'تصاویر بنائیں، ویکٹر آرٹ ڈیزائن کریں اور فوٹو ایڈیٹر میں ایڈٹ کریں۔',
    category: 'creative',
    creditCost: 5,
    guestAllowed: false,
    popular: true,
    iconName: 'Image',
  },
  {
    id: 'video',
    nameEn: 'AI Video Studio & Editor',
    nameUr: 'اے آئی ویڈیو اسٹوڈیو اور ایڈیٹر',
    shortDescEn: 'Fast AI videos with clear scenes, action & voice (1m=1c, 3m=30c, 5m=50c, 10m=100c).',
    shortDescUr: 'تصاویر، ایکشن اور آواز والی تیز رفتار ویڈیوز (1 منٹ=1c، 3 منٹ=30c، 5 منٹ=50c، 10 منٹ=100c)۔',
    category: 'creative',
    creditCost: 1,
    guestAllowed: false,
    popular: true,
    iconName: 'Video',
  },
  {
    id: 'coding',
    nameEn: 'AI Coding Assistant',
    nameUr: 'اے آئی کوڈنگ اسسٹنٹ',
    shortDescEn: 'Write, debug, refactor, and explain HTML, CSS, JS, TS, and Python.',
    shortDescUr: 'کوڈ لکھیں، غلطیاں درست کریں اور پروگرامنگ سمجھیں۔',
    category: 'technical',
    creditCost: 2,
    guestAllowed: true,
    popular: true,
    iconName: 'Code2',
  },
  {
    id: 'translator',
    nameEn: 'AI Translator',
    nameUr: 'اے آئی مترجم',
    shortDescEn: 'Accurate context-aware translation between Urdu, English, and global languages.',
    shortDescUr: 'اردو، انگریزی اور دیگر زبانوں کے درمیان درست اور فصیح ترجمہ۔',
    category: 'conversation',
    creditCost: 1,
    guestAllowed: true,
    popular: true,
    iconName: 'Languages',
  },
  {
    id: 'study',
    nameEn: 'AI Study & Exam Studio',
    nameUr: 'اے آئی اسٹڈی، پیپر اور نوٹس اسٹوڈیو',
    shortDescEn: 'Create all exam papers, unlimited MCQs, study notes, answer any question, generate diagrams & export PDF.',
    shortDescUr: 'ہر قسم کے امتحانی پرچے، جتنے مرضی MCQs، نوٹس، سوالوں کے جواب، تعلیمی تصاویر اور پی ڈی ایف تیار کریں۔',
    category: 'education',
    creditCost: 2,
    guestAllowed: true,
    popular: true,
    iconName: 'GraduationCap',
  },
  {
    id: 'business',
    nameEn: 'AI Business Assistant',
    nameUr: 'اے آئی بزنس اسسٹنٹ',
    shortDescEn: 'Business plans, startup validation, SWOT analysis, and marketing roadmaps.',
    shortDescUr: 'بزنس پلان، مارکیٹنگ حکمت عملی اور کاروباری آئیڈیاز۔',
    category: 'productivity',
    creditCost: 2,
    guestAllowed: false,
    iconName: 'Briefcase',
  },
  {
    id: 'social',
    nameEn: 'Social Media Assistant',
    nameUr: 'سوشل میڈیا اسسٹنٹ',
    shortDescEn: 'Engaging captions, targeted hashtags, post hooks, and weekly calendars.',
    shortDescUr: 'کیپشنز، ہیش ٹیگز، پوسٹ آئیڈیاز اور کانٹینٹ کیلنڈر۔',
    category: 'creative',
    creditCost: 2,
    guestAllowed: false,
    iconName: 'Share2',
  },
  {
    id: 'youtube',
    nameEn: 'YouTube Assistant',
    nameUr: 'یوٹیوب اسسٹنٹ',
    shortDescEn: 'Clickable titles, SEO descriptions, full scripts, and thumbnail concepts.',
    shortDescUr: 'یوٹیوب ٹائٹلز، ڈسکرپشن، اسکرپٹ اور تھمب نیل آئیڈیاز۔',
    category: 'creative',
    creditCost: 2,
    guestAllowed: false,
    iconName: 'Youtube',
  },
  {
    id: 'logo',
    nameEn: 'Logo Idea Generator',
    nameUr: 'لوگو آئیڈیا جنریٹر',
    shortDescEn: 'Brand identity concepts, geometric symbol ideas, and vector design prompts.',
    shortDescUr: 'برانڈ لوگو کانسیپٹس، کلر پیلیٹ اور ڈیزائن پرامپٹس۔',
    category: 'creative',
    creditCost: 2,
    guestAllowed: false,
    iconName: 'Shapes',
  },
  {
    id: 'resume',
    nameEn: 'CV & Resume Builder',
    nameUr: 'سی وی اور ریزیومے بلڈر',
    shortDescEn: 'ATS-optimized CV summaries, impact bullets, and structured resume layouts.',
    shortDescUr: 'پروفیشنل سی وی اور ریزیومے کا مواد تیار کریں۔',
    category: 'productivity',
    creditCost: 2,
    guestAllowed: false,
    iconName: 'FileText',
  },
  {
    id: 'email',
    nameEn: 'Email Writer',
    nameUr: 'ای میل رائٹر',
    shortDescEn: 'Polished professional emails for outreach, applications, and follow-ups.',
    shortDescUr: 'پروفیشنل ای میلز، درخواستیں اور کلائنٹ پیغامات لکھیں۔',
    category: 'productivity',
    creditCost: 1,
    guestAllowed: true,
    iconName: 'Mail',
  },
  {
    id: 'summarizer',
    nameEn: 'Text Summarizer',
    nameUr: 'ٹیکسٹ سمرائزر',
    shortDescEn: 'Distill long documents and articles into crisp key takeaways.',
    shortDescUr: 'طویل دستاویزات اور مضامین کا مختصر اور جامع خلاصہ۔',
    category: 'productivity',
    creditCost: 1,
    guestAllowed: true,
    iconName: 'AlignLeft',
  },
  {
    id: 'math',
    nameEn: 'AI Math Assistant',
    nameUr: 'اے آئی ریاضی اسسٹنٹ',
    shortDescEn: 'Step-by-step mathematical explanations from algebra to calculus.',
    shortDescUr: 'ریاضی کے سوالات کا مرحلہ وار حل اور آسان وضاحت۔',
    category: 'education',
    creditCost: 2,
    guestAllowed: true,
    iconName: 'Calculator',
  },
  {
    id: 'calculator',
    nameEn: 'Scientific & Shop Calculator',
    nameUr: 'سائنٹیفک اور شاپ کیلکولیٹر',
    shortDescEn: 'Full Casio fx-991 Scientific calculator + full shop counter calculator with GT, MU, Tax± & receipt tape.',
    shortDescUr: 'مکمل fx-991 سائنٹیفک کیلکولیٹر اور دکان کا بڑا کیلکولیٹر — sin/cos/log/√/n!، GT، ٹیکس اور پرچی۔',
    category: 'productivity',
    creditCost: 0,
    guestAllowed: true,
    popular: true,
    iconName: 'Calculator',
  },
  {
    id: 'connect',
    nameEn: 'People, Chat & Calls',
    nameUr: 'میسج اور کال (ایک دوسرے سے)',
    shortDescEn: 'Real-time user-to-user messaging and live peer-to-peer voice calls between registered accounts.',
    shortDescUr: 'دوسرے صارفین کو لائیو میسج کریں اور براہِ راست آپس میں وائس کال پر بات کریں۔',
    category: 'conversation',
    creditCost: 0,
    guestAllowed: false,
    popular: true,
    iconName: 'Users',
  },
  {
    id: 'website-builder',
    nameEn: 'Create Website',
    nameUr: 'ویب سائٹ بنائیں',
    shortDescEn: 'Generate complete responsive websites with live preview, edits, code view & HTML download.',
    shortDescUr: 'اپنی مرضی کی مکمل ویب سائٹ بنائیں، لائیو دیکھیں، ایڈٹ کریں اور ڈاؤن لوڈ کریں۔',
    category: 'technical',
    creditCost: 5,
    guestAllowed: false,
    popular: true,
    iconName: 'Globe',
  },
  {
    id: 'app-builder',
    nameEn: 'Create App',
    nameUr: 'ایپ بنائیں',
    shortDescEn: 'Build interactive mobile-ready web apps with phone preview, working tabs & HTML download.',
    shortDescUr: 'مکمل چلنے والی موبائل/ویب ایپ بنائیں، فون فریم میں آزمائیں اور ڈاؤن لوڈ کریں۔',
    category: 'technical',
    creditCost: 5,
    guestAllowed: false,
    popular: true,
    iconName: 'Smartphone',
  },
  {
    id: 'public-showcase',
    nameEn: 'Public Sites & Apps',
    nameUr: 'پبلک ویب سائٹس اور ایپس',
    shortDescEn: 'Explore and open live public websites and apps published by creators on HASSAN AI.',
    shortDescUr: 'صارفین کی بنائی ہوئی تمام پبلک ویب سائٹس اور ایپس لائیو دیکھیں اور کھولیں۔',
    category: 'technical',
    creditCost: 0,
    guestAllowed: true,
    popular: true,
    iconName: 'LayoutGrid',
  },
  {
    id: 'vpn-store',
    nameEn: 'VPN Plans (JazzCash/EP)',
    nameUr: 'VPN پلانز (جاز کیش / ایزی پیسہ)',
    shortDescEn: 'Order VPN subscription plans via JazzCash or Easypaisa with admin-verified activation keys.',
    shortDescUr: 'جاز کیش یا ایزی پیسہ کے ذریعے VPN پلان خریدیں اور ایڈمن کی تصدیق کے بعد ایکٹیویشن کی حاصل کریں۔',
    category: 'productivity',
    creditCost: 0,
    guestAllowed: true,
    popular: true,
    iconName: 'ShieldCheck',
  },
  {
    id: 'saved-vault',
    nameEn: 'My Saved Vault',
    nameUr: 'میرا محفوظ والٹ (کچھ بھی سیو)',
    shortDescEn: 'Save your notes, links, prompts, code, images, and documents permanently in your account.',
    shortDescUr: 'اپنے نوٹس، لنکس، کوڈ، پرامپٹس، تصاویر اور فائلیں ہمیشہ کے لیے اپنے اکاؤنٹ میں محفوظ رکھیں۔',
    category: 'productivity',
    creditCost: 0,
    guestAllowed: false,
    popular: true,
    iconName: 'FolderHeart',
  },
  {
    id: 'games-arcade',
    nameEn: 'Games Zone (33 Games)',
    nameUr: 'گیمز زون (33 گیمیں)',
    shortDescEn: 'Ludo (AI/Friends), Snakes & Ladders, Connect 4, Chess, Checkers, Pool, Carrom, Othello, Tetris & 24 more.',
    shortDescUr: 'اصلی لوڈو، سانپ سیڑھی، کنیکٹ 4، شطرنج، چیکرز، پول، کیرم، اوتھیلو، ٹیٹرس اور مزید 24 گیمیں۔',
    category: 'creative',
    creditCost: 0,
    guestAllowed: true,
    popular: true,
    iconName: 'Gamepad2',
  },
  {
    id: 'live-studio',
    nameEn: 'Live Broadcast Studio',
    nameUr: 'لائیو اسٹوڈیو (YT/FB/TikTok/X)',
    shortDescEn: 'Go live to YouTube, Facebook, TikTok & X with game/screen share, camera, video, images & recording.',
    shortDescUr: 'یوٹیوب، فیس بک، ٹک ٹاک اور X پر لائیو جائیں — گیم شیئر، کیمرہ، ویڈیو، تصویر اور لائیو ریکارڈنگ۔',
    category: 'creative',
    creditCost: 0,
    guestAllowed: false,
    popular: true,
    iconName: 'Radio',
  },
  {
    id: 'auto-publisher',
    nameEn: 'Auto Video & Post Hub',
    nameUr: 'آٹو ویڈیو اور پبلش ہب',
    shortDescEn: 'Auto-generate video scripts, SEO titles, hashtags & schedule queue for YouTube, FB, TikTok & X.',
    shortDescUr: 'اپنے پلیٹ فارمز کے لیے ویڈیو، ٹائٹل، کیپشن اور ہیش ٹیگز خود بنا کر شیڈول اور اپلوڈ کریں۔',
    category: 'creative',
    creditCost: 2,
    guestAllowed: false,
    popular: true,
    iconName: 'CalendarClock',
  },
  {
    id: 'whatsapp-bot',
    nameEn: 'WhatsApp AI Auto-Reply',
    nameUr: 'واٹس ایپ اے آئی کنٹرول',
    shortDescEn: 'Auto-reply to incoming WhatsApp messages via official Cloud API or draft & send replies in one tap.',
    shortDescUr: 'واٹس ایپ کے آنے والے میسجز کا AI سے خودکار جواب دیں (آفیشل کلاؤڈ API یا فوری ون ٹیپ سینڈ)۔',
    category: 'conversation',
    creditCost: 0,
    guestAllowed: false,
    popular: true,
    iconName: 'MessageCircle',
  },
  {
    id: 'camera-studio',
    nameEn: 'In-App Snap Camera & Editor',
    nameUr: 'ان-ایپ سنیپ کیمرہ و ایڈیٹر',
    shortDescEn: 'Live camera right inside the app with 67+ lenses, 220+ stickers, burst, video & built-in photo editor (filters, adjust, draw, text).',
    shortDescUr: 'ایپ کے اندر ہی کھلنے والا لائیو کیمرہ اور مکمل ایڈیٹر: 67+ لینس، 220+ سٹیکرز، برسٹ، ویڈیو، ڈرا اور ٹیکسٹ۔',
    category: 'creative',
    creditCost: 0,
    guestAllowed: true,
    popular: true,
    iconName: 'Camera',
  },
  {
    id: 'social-services',
    nameEn: 'Social Growth Services',
    nameUr: 'سوشل میڈیا سروسز (سبسکرائبر/ویوز/لائک)',
    shortDescEn: 'Order YouTube, TikTok, Instagram, Facebook, X & Telegram promotion — subscribers, followers, views, likes, comments & watch time.',
    shortDescUr: 'یوٹیوب، ٹک ٹاک، انسٹاگرام، فیس بک، X اور ٹیلیگرام پر سبسکرائبرز، فالوورز، ویوز، لائکس، کمنٹس اور واچ ٹائم کے آرڈرز۔',
    category: 'productivity',
    creditCost: 0,
    guestAllowed: true,
    popular: true,
    iconName: 'TrendingUp',
  },
  {
    id: 'marketplace',
    nameEn: 'Buy & Sell Marketplace',
    nameUr: 'مارکیٹ پلیس (چیزیں خریدیں اور بیچیں)',
    shortDescEn: 'Post items for sale with photos & PKR pricing, or browse and order products from sellers via COD, JazzCash & Easypaisa.',
    shortDescUr: 'تصاویر اور قیمت کے ساتھ اپنی چیزیں بیچنے کے لیے لگائیں یا دیگر سیلرز سے چیزیں خریدیں — کیش آن ڈیلیوری، جاز کیش اور ایزی پیسہ۔',
    category: 'productivity',
    creditCost: 0,
    guestAllowed: true,
    popular: true,
    iconName: 'Store',
  },
  {
    id: 'device-guard',
    nameEn: 'Lost Phone Guard & Recovery',
    nameUr: 'فون سیکیورٹی، ریموٹ ڈیلیٹ اور ریکوری',
    shortDescEn: 'Remotely wipe app data on a lost phone, change your lock PIN/password, back up your chats & saved items, and recover on a new phone by mobile number.',
    shortDescUr: 'فون گم یا چوری ہونے پر گھر بیٹھے ایپ کا ڈیٹا ڈیلیٹ کریں، لاک پن اور پاس ورڈ بدلیں، اور موبائل نمبر کے ذریعے نئے فون میں اپنا ڈیٹا واپس لائیں۔',
    category: 'productivity',
    creditCost: 0,
    guestAllowed: true,
    popular: true,
    iconName: 'ShieldAlert',
  },
  {
    id: 'voice',
    nameEn: 'Voice Assistant & Live Call',
    nameUr: 'وائس اسسٹنٹ و لائیو AI کال',
    shortDescEn: 'Real-time live AI voice call, clear spoken answers, dictation, and audio transcription.',
    shortDescUr: 'AI سے براہِ راست لائیو وائس کال، صاف صوتی جوابات اور آڈیو ٹرانسکرپشن۔',
    category: 'conversation',
    creditCost: 2,
    guestAllowed: false,
    iconName: 'Mic',
  },
];

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  credits: number;
  plan: string;
  language: Language;
  theme: ThemeMode;
  disabled: boolean;
  youtubeBonusClaimed: boolean;
  hasPurchasedCredits: boolean;
  referralCode: string;
  referralsCount: number;
  referralCreditsEarned: number;
  createdAt: string;
  lastLoginAt: string | null;
}

export type PaymentMethod = 'jazzcash' | 'easypaisa';

export interface PaymentAccountInfo {
  id: PaymentMethod;
  providerName: string;
  providerNameUr: string;
  accountTitle: string;
  accountNumber: string;
}

export const PAYMENT_ACCOUNTS: PaymentAccountInfo[] = [
  {
    id: 'jazzcash',
    providerName: 'JazzCash',
    providerNameUr: 'جاز کیش (JazzCash)',
    accountTitle: 'Ahmad yar',
    accountNumber: '03041200163',
  },
  {
    id: 'easypaisa',
    providerName: 'Easypaisa',
    providerNameUr: 'ایزی پیسہ (Easypaisa)',
    accountTitle: 'Muhammad Hasnain',
    accountNumber: '03401166948',
  },
];

export interface PaymentRequest {
  id: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  method: PaymentMethod;
  accountTitle: string;
  accountNumber: string;
  creditsRequested: number;
  amountPkr: number;
  senderNumber: string;
  transactionId: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  imageUrl?: string;
  imageAlt?: string;
  imageIsVector?: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages?: ChatMessage[];
}

export type VaultItemKind = 'vault-note' | 'vault-link' | 'vault-code' | 'vault-image' | 'vault-file';

export interface SavedItem {
  id: string;
  toolId: ToolId | VaultItemKind;
  toolName: string;
  title: string;
  prompt: string;
  content: string;
  createdAt: string;
}

export interface UsageLog {
  id: string;
  toolId: string;
  toolName: string;
  creditsCost: number;
  status: 'success' | 'error';
  modelUsed: string;
  createdAt: string;
}

export type VideoVisualStyle = 'auto' | 'human-realistic' | 'cartoon' | 'anime';

export interface VideoStoryboardScene {
  sceneNumber: number;
  duration: string;
  visualDescription: string;
  cameraAngle: string;
  voiceover: string;
  aiVideoPrompt: string;
  actionCue?: string;
  visualStyle?: 'human-realistic' | 'cartoon' | 'anime';
  actorRole?: 'man' | 'woman' | 'boy' | 'girl' | 'elder' | 'narrator';
  actorCount?: number;
  characterAction?: 'talking' | 'walking' | 'gesturing' | 'celebrating' | 'working' | 'thinking';
  characterMood?: 'happy' | 'warm' | 'serious' | 'excited' | 'determined';
  outfitPrimary?: string;
  outfitSecondary?: string;
  skinTone?: string;
  characterName?: string;
  characterAppearance?: string;
}

export interface VideoSubtitleBeat {
  text: string;
  startSec: number;
  endSec: number;
  imageUrl?: string;
  cameraMotion?: 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'kinetic-action';
  actionDescription?: string;
  speakerName?: string;
  speakerRole?: 'man' | 'woman' | 'boy' | 'girl' | 'elder' | 'narrator';
  speakerVoice?: string;
}

export interface VideoStudioResult {
  title: string;
  logline: string;
  fullScript: string;
  thumbnailConcept: string;
  scenes: VideoStoryboardScene[];
  videoGenerationConfigured: boolean;
  renderedVideoDataUrl?: string;
  videoNotice?: string;
  voiceoverAudioDataUrl?: string | null;
  voiceoverNotice?: string;
  sceneArtworks?: string[];
  sceneAudioUrls?: (string | null)[];
  sceneAudioDurationsSec?: number[];
  subtitleBeats?: VideoSubtitleBeat[];
  recommendedVoice?: string;
  voiceMoodLabel?: string;
  characterName?: string;
  characterAppearance?: string;
}

export interface VpnPlan {
  id: 'vpn-7d' | 'vpn-30d' | 'vpn-90d' | 'vpn-365d';
  nameEn: string;
  nameUr: string;
  durationDays: number;
  pricePkr: number;
  devices: number;
  speedLabelEn: string;
  speedLabelUr: string;
  featuresEn: string[];
  featuresUr: string[];
  popular?: boolean;
}

export const VPN_PLANS: VpnPlan[] = [
  {
    id: 'vpn-7d',
    nameEn: 'Starter VPN (7 Days)',
    nameUr: 'اسٹارٹر VPN (7 دن)',
    durationDays: 7,
    pricePkr: 250,
    devices: 1,
    speedLabelEn: 'Fast Standard Route',
    speedLabelUr: 'تیز معیاری اسپیڈ',
    featuresEn: ['1 Device', 'Multiple Country Regions', 'JazzCash / Easypaisa Payment', 'Admin Verified Key'],
    featuresUr: ['1 ڈیوائس', 'مختلف ممالک کے سرورز', 'جاز کیش / ایزی پیسہ ادائیگی', 'ایڈمن سے تصدیق شدہ کی'],
  },
  {
    id: 'vpn-30d',
    nameEn: 'Monthly VPN (30 Days)',
    nameUr: 'ماہانہ VPN (30 دن)',
    durationDays: 30,
    pricePkr: 600,
    devices: 3,
    speedLabelEn: 'High-Speed Streaming',
    speedLabelUr: 'ہائی اسپیڈ اسٹریمنگ',
    popular: true,
    featuresEn: ['3 Devices', 'Streaming & Social Ready', 'Priority Support', 'Manual Config / Key Delivery'],
    featuresUr: ['3 ڈیوائسز', 'اسٹریمنگ اور سوشل میڈیا کے لیے بہترین', 'ترجیحی سپورٹ', 'فوری کنفگ / کی ڈیلیوری'],
  },
  {
    id: 'vpn-90d',
    nameEn: 'Pro VPN (3 Months)',
    nameUr: 'پرو VPN (3 ماہ)',
    durationDays: 90,
    pricePkr: 1500,
    devices: 5,
    speedLabelEn: 'Low-Latency Gaming',
    speedLabelUr: 'گیمنگ لو لیٹنسی',
    featuresEn: ['5 Devices', 'Gaming & HD Video', 'Flexible Country Switch', 'Best 3-Month Value'],
    featuresUr: ['5 ڈیوائسز', 'گیمنگ اور ایچ ڈی ویڈیو', 'ملک تبدیل کرنے کی سہولت', 'بہترین 3 ماہ کا پیکج'],
  },
  {
    id: 'vpn-365d',
    nameEn: 'VIP Annual VPN (1 Year)',
    nameUr: 'وی آئی پی سالانہ VPN (1 سال)',
    durationDays: 365,
    pricePkr: 4500,
    devices: 10,
    speedLabelEn: 'VIP Dedicated Priority',
    speedLabelUr: 'وی آئی پی پرائیورٹی اسپیڈ',
    featuresEn: ['10 Devices', 'Full Year Access', 'Top Priority Support', 'Maximum Savings'],
    featuresUr: ['10 ڈیوائسز', 'مکمل 1 سال کی رسائی', 'سب سے تیز سپورٹ', 'سب سے زیادہ بچت'],
  },
];

export interface VpnOrder {
  id: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  planId: string;
  planName: string;
  durationDays: number;
  amountPkr: number;
  preferredRegion: string;
  method: PaymentMethod;
  accountTitle: string;
  accountNumber: string;
  senderNumber: string;
  transactionId: string;
  status: 'pending' | 'active' | 'rejected';
  assignedRegion: string | null;
  activationKey: string | null;
  adminNote: string | null;
  expiresAt: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface PublishedSiteSummary {
  id: string;
  slug: string;
  userId: string;
  authorName: string;
  kind: 'website' | 'app';
  title: string;
  category: string;
  summary: string;
  views: number;
  createdAt: string;
  updatedAt: string;
}

export type SocialPlatformId =
  | 'youtube'
  | 'tiktok'
  | 'instagram'
  | 'facebook'
  | 'twitter'
  | 'telegram';

export interface SocialServiceDef {
  id: string;
  platform: SocialPlatformId;
  nameEn: string;
  nameUr: string;
  category: 'subscribers' | 'followers' | 'views' | 'likes' | 'comments' | 'shares' | 'watchtime';
  pricePer1kPkr: number;
  minQty: number;
  maxQty: number;
  speedEn: string;
  speedUr: string;
  qualityEn: string;
  qualityUr: string;
  linkHint: string;
}

export const SOCIAL_SERVICES_CATALOG: SocialServiceDef[] = [
  // YouTube
  { id: 'yt-subs-hq', platform: 'youtube', nameEn: 'YouTube Subscribers (Real Promotion)', nameUr: 'یوٹیوب سبسکرائبرز (معیاری)', category: 'subscribers', pricePer1kPkr: 2400, minQty: 100, maxQty: 50000, speedEn: 'Gradual • 24–72h start', speedUr: 'آہستہ و محفوظ • 24–72 گھنٹے', qualityEn: 'High Retention', qualityUr: 'بہترین معیار', linkHint: 'https://youtube.com/@yourchannel' },
  { id: 'yt-views-std', platform: 'youtube', nameEn: 'YouTube Video Views', nameUr: 'یوٹیوب ویڈیو ویوز', category: 'views', pricePer1kPkr: 450, minQty: 500, maxQty: 1000000, speedEn: 'Fast • 1–6h start', speedUr: 'تیز • 1–6 گھنٹے', qualityEn: 'Safe Campaign', qualityUr: 'محفوظ کیمپین', linkHint: 'https://youtube.com/watch?v=...' },
  { id: 'yt-shorts-views', platform: 'youtube', nameEn: 'YouTube Shorts Views', nameUr: 'یوٹیوب شارٹس ویوز', category: 'views', pricePer1kPkr: 320, minQty: 500, maxQty: 1000000, speedEn: 'Very Fast', speedUr: 'بہت تیز', qualityEn: 'Mobile Feed', qualityUr: 'موبائل فیڈ', linkHint: 'https://youtube.com/shorts/...' },
  { id: 'yt-likes', platform: 'youtube', nameEn: 'YouTube Video Likes', nameUr: 'یوٹیوب ویڈیو لائکس', category: 'likes', pricePer1kPkr: 520, minQty: 100, maxQty: 100000, speedEn: 'Fast • 1–4h start', speedUr: 'تیز • 1–4 گھنٹے', qualityEn: 'Real Profiles', qualityUr: 'حقیقی پروفائلز', linkHint: 'https://youtube.com/watch?v=...' },
  { id: 'yt-comments', platform: 'youtube', nameEn: 'YouTube Relevant Comments', nameUr: 'یوٹیوب کمنٹس', category: 'comments', pricePer1kPkr: 3500, minQty: 25, maxQty: 10000, speedEn: 'Manual Review', speedUr: 'ایڈمن ویریفائیڈ', qualityEn: 'Custom / Topic', qualityUr: 'موضوع کے مطابق', linkHint: 'https://youtube.com/watch?v=...' },
  { id: 'yt-watchtime', platform: 'youtube', nameEn: 'YouTube Watch Time (Hours)', nameUr: 'یوٹیوب واچ ٹائم (گھنٹے)', category: 'watchtime', pricePer1kPkr: 4800, minQty: 100, maxQty: 4000, speedEn: 'Gradual • 15–30 days', speedUr: 'محفوظ • 15–30 دن', qualityEn: 'Long Videos (60m+)', qualityUr: 'لمبی ویڈیوز کے لیے', linkHint: 'https://youtube.com/watch?v=...' },

  // TikTok
  { id: 'tt-followers', platform: 'tiktok', nameEn: 'TikTok Followers', nameUr: 'ٹک ٹاک فالوورز', category: 'followers', pricePer1kPkr: 950, minQty: 100, maxQty: 100000, speedEn: 'Fast • 1–12h start', speedUr: 'تیز • 1–12 گھنٹے', qualityEn: 'Refill Protected', qualityUr: 'ریفِل سپورٹ', linkHint: 'https://tiktok.com/@username' },
  { id: 'tt-views', platform: 'tiktok', nameEn: 'TikTok Video Views', nameUr: 'ٹک ٹاک ویڈیو ویوز', category: 'views', pricePer1kPkr: 120, minQty: 1000, maxQty: 2000000, speedEn: 'Instant Start', speedUr: 'فوری آغاز', qualityEn: 'Boost Reach', qualityUr: 'ریچ بوسٹ', linkHint: 'https://tiktok.com/@user/video/...' },
  { id: 'tt-likes', platform: 'tiktok', nameEn: 'TikTok Video Likes', nameUr: 'ٹک ٹاک ویڈیو لائکس', category: 'likes', pricePer1kPkr: 340, minQty: 100, maxQty: 200000, speedEn: 'Fast', speedUr: 'تیز', qualityEn: 'High Quality', qualityUr: 'بہترین معیار', linkHint: 'https://tiktok.com/@user/video/...' },
  { id: 'tt-comments', platform: 'tiktok', nameEn: 'TikTok Comments', nameUr: 'ٹک ٹاک کمنٹس', category: 'comments', pricePer1kPkr: 2800, minQty: 25, maxQty: 10000, speedEn: 'Manual Review', speedUr: 'ایڈمن ویریفائیڈ', qualityEn: 'Custom / Topic', qualityUr: 'موضوع کے مطابق', linkHint: 'https://tiktok.com/@user/video/...' },
  { id: 'tt-shares', platform: 'tiktok', nameEn: 'TikTok Shares / Saves', nameUr: 'ٹک ٹاک شیئرز اور سیوز', category: 'shares', pricePer1kPkr: 260, minQty: 100, maxQty: 100000, speedEn: 'Fast', speedUr: 'تیز', qualityEn: 'Trending Boost', qualityUr: 'ٹرینڈنگ بوسٹ', linkHint: 'https://tiktok.com/@user/video/...' },

  // Instagram
  { id: 'ig-followers', platform: 'instagram', nameEn: 'Instagram Followers', nameUr: 'انسٹاگرام فالوورز', category: 'followers', pricePer1kPkr: 890, minQty: 100, maxQty: 100000, speedEn: 'Gradual • 1–12h', speedUr: 'محفوظ • 1–12 گھنٹے', qualityEn: 'Profiled Accounts', qualityUr: 'پروفائل والے اکاؤنٹس', linkHint: 'https://instagram.com/username' },
  { id: 'ig-reels-views', platform: 'instagram', nameEn: 'Instagram Reels / Video Views', nameUr: 'انسٹاگرام ریلز ویوز', category: 'views', pricePer1kPkr: 140, minQty: 500, maxQty: 2000000, speedEn: 'Instant Start', speedUr: 'فوری آغاز', qualityEn: 'Safe Boost', qualityUr: 'محفوظ بوسٹ', linkHint: 'https://instagram.com/reel/...' },
  { id: 'ig-likes', platform: 'instagram', nameEn: 'Instagram Post / Reel Likes', nameUr: 'انسٹاگرام لائکس', category: 'likes', pricePer1kPkr: 290, minQty: 100, maxQty: 200000, speedEn: 'Fast', speedUr: 'تیز', qualityEn: 'High Quality', qualityUr: 'معیاری', linkHint: 'https://instagram.com/p/...' },
  { id: 'ig-comments', platform: 'instagram', nameEn: 'Instagram Comments', nameUr: 'انسٹاگرام کمنٹس', category: 'comments', pricePer1kPkr: 2900, minQty: 25, maxQty: 10000, speedEn: 'Manual Review', speedUr: 'ایڈمن ویریفائیڈ', qualityEn: 'Custom / Topic', qualityUr: 'موضوع کے مطابق', linkHint: 'https://instagram.com/p/...' },
  { id: 'ig-shares', platform: 'instagram', nameEn: 'Instagram Shares / Saves', nameUr: 'انسٹاگرام شیئرز / سیوز', category: 'shares', pricePer1kPkr: 310, minQty: 100, maxQty: 100000, speedEn: 'Fast', speedUr: 'تیز', qualityEn: 'Explore Boost', qualityUr: 'ایکسپلور بوسٹ', linkHint: 'https://instagram.com/p/...' },

  // Facebook
  { id: 'fb-followers', platform: 'facebook', nameEn: 'Facebook Page Followers / Likes', nameUr: 'فیس بک پیج فالوورز / لائکس', category: 'followers', pricePer1kPkr: 780, minQty: 100, maxQty: 100000, speedEn: '1–12h start', speedUr: '1–12 گھنٹے', qualityEn: 'Page Growth', qualityUr: 'پیج گروتھ', linkHint: 'https://facebook.com/yourpage' },
  { id: 'fb-views', platform: 'facebook', nameEn: 'Facebook Video / Reels Views', nameUr: 'فیس بک ویڈیو و ریلز ویوز', category: 'views', pricePer1kPkr: 220, minQty: 500, maxQty: 1000000, speedEn: 'Fast', speedUr: 'تیز', qualityEn: 'Reel Reach', qualityUr: 'ریل ریچ', linkHint: 'https://facebook.com/reel/...' },
  { id: 'fb-likes', platform: 'facebook', nameEn: 'Facebook Post Likes / Reactions', nameUr: 'فیس بک پوسٹ لائکس', category: 'likes', pricePer1kPkr: 360, minQty: 100, maxQty: 100000, speedEn: 'Fast', speedUr: 'تیز', qualityEn: 'Safe Campaign', qualityUr: 'محفوظ کیمپین', linkHint: 'https://facebook.com/...' },
  { id: 'fb-comments', platform: 'facebook', nameEn: 'Facebook Post Comments', nameUr: 'فیس بک کمنٹس', category: 'comments', pricePer1kPkr: 3100, minQty: 25, maxQty: 10000, speedEn: 'Manual Review', speedUr: 'ایڈمن ویریفائیڈ', qualityEn: 'Topic Based', qualityUr: 'موضوع کے مطابق', linkHint: 'https://facebook.com/...' },
  { id: 'fb-shares', platform: 'facebook', nameEn: 'Facebook Post Shares', nameUr: 'فیس بک پوسٹ شیئرز', category: 'shares', pricePer1kPkr: 650, minQty: 100, maxQty: 50000, speedEn: 'Fast', speedUr: 'تیز', qualityEn: 'Organic Spread', qualityUr: 'آرگینک شیئرز', linkHint: 'https://facebook.com/...' },

  // Twitter / X
  { id: 'tw-followers', platform: 'twitter', nameEn: 'X (Twitter) Followers', nameUr: 'X (ٹویٹر) فالوورز', category: 'followers', pricePer1kPkr: 1400, minQty: 100, maxQty: 50000, speedEn: '6–24h start', speedUr: '6–24 گھنٹے', qualityEn: 'Stable Accounts', qualityUr: 'مستحکم اکاؤنٹس', linkHint: 'https://x.com/username' },
  { id: 'tw-views', platform: 'twitter', nameEn: 'X Post Views / Impressions', nameUr: 'X پوسٹ ویوز', category: 'views', pricePer1kPkr: 160, minQty: 500, maxQty: 1000000, speedEn: 'Fast', speedUr: 'تیز', qualityEn: 'High Reach', qualityUr: 'ہائی ریچ', linkHint: 'https://x.com/user/status/...' },
  { id: 'tw-likes', platform: 'twitter', nameEn: 'X Post Likes', nameUr: 'X پوسٹ لائکس', category: 'likes', pricePer1kPkr: 540, minQty: 100, maxQty: 50000, speedEn: 'Fast', speedUr: 'تیز', qualityEn: 'Global Mix', qualityUr: 'گلوبل مکس', linkHint: 'https://x.com/user/status/...' },
  { id: 'tw-retweets', platform: 'twitter', nameEn: 'X Reposts / Retweets', nameUr: 'X ری ٹویٹس / شیئرز', category: 'shares', pricePer1kPkr: 690, minQty: 100, maxQty: 50000, speedEn: 'Fast', speedUr: 'تیز', qualityEn: 'Global Mix', qualityUr: 'گلوبل مکس', linkHint: 'https://x.com/user/status/...' },
  { id: 'tw-comments', platform: 'twitter', nameEn: 'X Post Replies / Comments', nameUr: 'X کمنٹس / ریپلائز', category: 'comments', pricePer1kPkr: 3200, minQty: 25, maxQty: 10000, speedEn: 'Manual Review', speedUr: 'ایڈمن ویریفائیڈ', qualityEn: 'Topic Based', qualityUr: 'موضوع کے مطابق', linkHint: 'https://x.com/user/status/...' },

  // Telegram & WhatsApp Channels
  { id: 'tg-members', platform: 'telegram', nameEn: 'Telegram / WhatsApp Channel Members', nameUr: 'ٹیلیگرام / واٹس ایپ چینل سبسکرائبرز', category: 'subscribers', pricePer1kPkr: 850, minQty: 100, maxQty: 100000, speedEn: 'Fast • 1–12h', speedUr: 'تیز • 1–12 گھنٹے', qualityEn: 'Channel Growth', qualityUr: 'چینل گروتھ', linkHint: 'https://t.me/yourchannel' },
  { id: 'tg-views', platform: 'telegram', nameEn: 'Telegram Post Views', nameUr: 'ٹیلیگرام پوسٹ ویوز', category: 'views', pricePer1kPkr: 130, minQty: 500, maxQty: 1000000, speedEn: 'Instant Start', speedUr: 'فوری آغاز', qualityEn: 'Safe Boost', qualityUr: 'محفوظ بوسٹ', linkHint: 'https://t.me/channel/123' },
  { id: 'tg-reactions', platform: 'telegram', nameEn: 'Channel Post Reactions / Likes', nameUr: 'چینل پوسٹ ری ایکشنز / لائکس', category: 'likes', pricePer1kPkr: 240, minQty: 100, maxQty: 100000, speedEn: 'Fast', speedUr: 'تیز', qualityEn: 'Mix Emoji', qualityUr: 'مکس ری ایکشنز', linkHint: 'https://whatsapp.com/channel/...' },
];

export interface SocialOrder {
  id: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  serviceId: string;
  platform: SocialPlatformId;
  serviceName: string;
  targetLink: string;
  quantity: number;
  amountPkr: number;
  deliveredCount: number;
  method: PaymentMethod;
  accountTitle: string;
  accountNumber: string;
  senderNumber: string;
  transactionId: string;
  status: 'pending' | 'in_progress' | 'completed' | 'rejected';
  adminNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export type MarketplaceCategory =
  | 'mobiles'
  | 'electronics'
  | 'vehicles'
  | 'fashion'
  | 'home'
  | 'books'
  | 'beauty'
  | 'sports'
  | 'services'
  | 'other';

export type MarketplaceCondition = 'new' | 'like_new' | 'good' | 'fair';
export type MarketplaceListingStatus = 'active' | 'paused' | 'sold' | 'hidden';
export type MarketplacePaymentMethod = 'cod' | 'jazzcash' | 'easypaisa';
export type MarketplaceOrderStatus = 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';

export const MARKETPLACE_CATEGORIES: Array<{ id: MarketplaceCategory; en: string; ur: string }> = [
  { id: 'mobiles', en: 'Mobiles & Tablets', ur: 'موبائل اور ٹیبلٹس' },
  { id: 'electronics', en: 'Electronics & PC', ur: 'الیکٹرانکس اور کمپیوٹر' },
  { id: 'vehicles', en: 'Vehicles & Bikes', ur: 'گاڑیاں اور بائیکس' },
  { id: 'fashion', en: 'Fashion & Watches', ur: 'کپڑے، جوتے اور گھڑیاں' },
  { id: 'home', en: 'Home & Furniture', ur: 'گھر اور فرنیچر' },
  { id: 'books', en: 'Books & Study', ur: 'کتابیں اور پڑھائی' },
  { id: 'beauty', en: 'Beauty & Health', ur: 'بیوٹی اور ہیلتھ' },
  { id: 'sports', en: 'Sports & Hobbies', ur: 'اسپورٹس اور مشاغل' },
  { id: 'services', en: 'Digital & Services', ur: 'ڈیجیٹل و دیگر سروسز' },
  { id: 'other', en: 'Other Items', ur: 'دیگر اشیاء' },
];

export const MARKETPLACE_CONDITIONS: Array<{ id: MarketplaceCondition; en: string; ur: string }> = [
  { id: 'new', en: 'Brand New', ur: 'بالکل نیا' },
  { id: 'like_new', en: 'Used - Like New', ur: 'استعمال شدہ - بالکل نیا جیسا' },
  { id: 'good', en: 'Used - Good', ur: 'استعمال شدہ - اچھی حالت' },
  { id: 'fair', en: 'Used - Fair', ur: 'استعمال شدہ - مناسب حالت' },
];

export const MARKETPLACE_CITIES: string[] = [
  'Karachi',
  'Lahore',
  'Islamabad',
  'Rawalpindi',
  'Faisalabad',
  'Multan',
  'Peshawar',
  'Quetta',
  'Sialkot',
  'Gujranwala',
  'Hyderabad',
  'Bahawalpur',
  'Sargodha',
  'Abbottabad',
  'Online / All Pakistan',
];

export interface MarketplaceListing {
  id: string;
  sellerId: string;
  sellerName: string;
  title: string;
  description: string;
  category: MarketplaceCategory;
  condition: MarketplaceCondition;
  pricePkr: number;
  stock: number;
  city: string;
  sellerPhone: string;
  acceptedMethods: MarketplacePaymentMethod[];
  paymentAccountTitle: string;
  paymentAccountNumber: string;
  images: string[];
  status: MarketplaceListingStatus;
  viewsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface MarketplaceOrder {
  id: string;
  listingId: string;
  listingTitle: string;
  listingImage: string;
  buyerId: string;
  sellerId: string;
  sellerName: string;
  sellerPhone: string;
  buyerName: string;
  buyerPhone: string;
  deliveryCity: string;
  deliveryAddress: string;
  quantity: number;
  unitPricePkr: number;
  totalPkr: number;
  paymentMethod: MarketplacePaymentMethod;
  transactionId: string | null;
  buyerNote: string | null;
  status: MarketplaceOrderStatus;
  createdAt: string;
  updatedAt: string;
}

export interface UserDeviceSession {
  id: string;
  deviceLabel: string;
  userAgentShort: string;
  revoked: boolean;
  wipeRequested: boolean;
  createdAt: string;
  lastSeenAt: string;
  isCurrent?: boolean;
}

export interface CloudBackupSummary {
  id: string;
  label: string;
  itemsCount: number;
  createdAt: string;
}

export interface SecurityOverview {
  recoveryPhone: string | null;
  hasLockPin: boolean;
  hasRecoveryCode: boolean;
  updatedAt: string | null;
  sessions: UserDeviceSession[];
  backups: CloudBackupSummary[];
  currentSessionId: string | null;
  stats: {
    chatSessions: number;
    savedItems: number;
  };
}

export interface CreatorVideoItem {
  id: string;
  userId: string;
  creatorName: string;
  creatorSubscribers: number;
  creatorSubscribed: boolean;
  creatorMonetized: boolean;
  title: string;
  description: string;
  mediaType: 'upload' | 'youtube';
  videoFormat: 'long' | 'short';
  youtubeVideoId: string;
  videoUrl: string;
  thumbnailUrl: string;
  viewsCount: number;
  likesCount: number;
  commentsCount: number;
  repostsCount: number;
  savesCount: number;
  likedByMe: boolean;
  repostedByMe: boolean;
  savedByMe: boolean;
  creditsEarned: number;
  createdAt: string;
}

export interface CreatorLiveSession {
  id: string;
  userId: string;
  creatorName: string;
  title: string;
  description: string;
  format: 'long' | 'short';
  status: 'live' | 'ended';
  viewersCount: number;
  peakViewers: number;
  likesCount: number;
  giftsCredits?: number;
  thumbnailData: string;
  startedAt: string;
  endedAt: string | null;
}

export interface CreatorLiveGiftCatalogItem {
  key: string;
  label: string;
  labelUr: string;
  emoji: string;
  credits: number;
}

export interface CreatorLiveGift {
  id: string;
  sessionId: string;
  senderId: string;
  senderName: string;
  hostId: string;
  giftKey: string;
  giftLabel: string;
  giftEmoji: string;
  credits: number;
  createdAt: string;
}

export interface CreatorLiveMessage {
  id: string;
  sessionId: string;
  userId: string;
  userName: string;
  body: string;
  createdAt: string;
}

export interface CreatorVideoComment {
  id: string;
  videoId: string;
  userId: string;
  userName: string;
  body: string;
  createdAt: string;
}

export interface WatchEarnVideoItem {
  id: string;
  youtubeVideoId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  rewardCredits: number;
  source: string;
  publishedAt: string | null;
  claimed: boolean;
}

export interface CreatorHubResponse {
  monetizationTargets: {
    subscribers: number;
    referrals: number;
    views: number;
  };
  watchRewardCredits: number;
  viewRewardCredits: number;
  channelUrl: string;
  channelTitle: string;
  myStats: {
    subscribersCount: number;
    referralsCount: number;
    referralCode: string;
    monetized: boolean;
    videosCount: number;
    totalViews: number;
    totalEarned: number;
  } | null;
  videos: CreatorVideoItem[];
  liveSessions: CreatorLiveSession[];
  watchVideos: WatchEarnVideoItem[];
}





