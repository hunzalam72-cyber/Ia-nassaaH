import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, type WebSocket } from 'ws';
import { Modality, type LiveServerMessage } from '@google/genai';
import {
  db,
  applyGameCreditDeltaAtomic,
  approvePaymentRequestAtomic,
  claimYouTubeBonusAtomic,
  createMarketplaceListing,
  createMarketplaceOrderAtomic,
  createScheduledPost,
  createSocialOrder,
  createVpnOrder,
  decideVpnOrder,
  deductCreditsAtomic,
  deleteMarketplaceListing,
  deletePublishedSite,
  deleteScheduledPost,
  deleteWhatsAppLog,
  formatDirectMessage,
  formatMarketplaceListing,
  formatMarketplaceOrder,
  formatPaymentRequest,
  formatPublishedSiteSummary,
  formatScheduledPost,
  formatSocialOrder,
  formatVpnOrder,
  formatWhatsAppConfigPublic,
  getConfigValue,
  getDirectMessagesBetween,
  getGameLedgerSummary,
  getMarketplaceListingById,
  getMarketplaceOrderById,
  getPublicSiteBySlug,
  getUserByEmail,
  getUserById,
  getWhatsAppConfig,
  getWhatsAppConfigByPhoneNumberId,
  getWhatsAppConfigByVerifyToken,
  hashPassword,
  incrementMarketplaceListingViews,
  isDesignatedAdminEmail,
  listAllMarketplaceAdmin,
  listAllSocialOrdersAdmin,
  listAllVpnOrdersAdmin,
  listBuyerMarketplaceOrders,
  listDirectoryUsersFor,
  listMarketplaceListings,
  listPublicSites,
  listScheduledPosts,
  listSellerMarketplaceOrders,
  listUserMarketplaceListings,
  listUserPublishedSites,
  listUserSocialOrders,
  listUserVpnOrders,
  listWhatsAppLogs,
  logWhatsAppMessage,
  markConversationRead,
  PRIMARY_ADMIN_EMAIL,
  publishSite,
  recordUsageLog,
  REFERRAL_REWARD_CREDITS,
  registerUserWithReferral,
  rejectPaymentRequestAtomic,
  sanitizeUser,
  saveDirectMessage,
  setConfigValue,
  updateMarketplaceListing,
  updateMarketplaceOrderStatusAtomic,
  updateScheduledPostStatus,
  updateSocialOrderAdmin,
  createUserBackupSnapshot,
  createUserSession,
  findUsersByRecoveryPhone,
  getUserCloudDataStats,
  getUserSecurity,
  getUserSessionById,
  listUserBackups,
  listUserSessions,
  normalizePhoneDigits,
  restoreUserBackupSnapshot,
  revokeOtherUserSessions,
  revokeUserSession,
  touchUserSession,
  upsertUserSecurity,
  upsertWhatsAppConfig,
  verifyPassword,
  wipeUserCloudDataAtomic,
  CREATOR_MONETIZATION_REFERRALS,
  CREATOR_MONETIZATION_SUBSCRIBERS,
  CREATOR_MONETIZATION_VIEWS,
  CREATOR_VIEW_REWARD_CREDITS,
  WATCH_EARN_REWARD_CREDITS,
  WATCH_EARN_MIN_SECONDS,
  claimWatchEarnRewardAtomic,
  createCreatorVideo,
  createCreatorVideoComment,
  deleteCreatorVideo,
  deleteCreatorVideoComment,
  deleteWatchEarnVideo,
  getCreatorStatsForUser,
  getCreatorVideoById,
  getSubscribedCreatorIds,
  getUserVideoEngagementSets,
  listCreatorVideoComments,
  listCreatorVideos,
  listWatchEarnVideos,
  recordCreatorVideoViewAtomic,
  startWatchEarnSession,
  getAdEarnStatus,
  startAdEarnSession,
  claimAdEarnRewardAtomic,
  toggleCreatorSubscription,
  toggleCreatorVideoLike,
  toggleCreatorVideoRepost,
  toggleCreatorVideoSave,
  upsertWatchEarnVideo,
  createCreatorLiveSession,
  endCreatorLiveSession,
  getCreatorLiveSessionById,
  listActiveCreatorLiveSessions,
  updateCreatorLiveViewers,
  updateCreatorLiveThumbnail,
  incrementCreatorLiveLike,
  createCreatorLiveMessage,
  listCreatorLiveMessages,
  LIVE_GIFT_CATALOG,
  sendCreatorLiveGiftAtomic,
  type DbCreatorLiveSessionRow,
  type DbCreatorVideoRow,
  type DbPaymentRequestRow,
  type DbUserRow,
  type DbUserSessionRow,
} from './server/db.ts';
import {
  editImageWithGemini,
  editVideoSceneWithAI,
  FAST_TEXT_MODEL,
  formatGeminiError,
  generateBuilderHtml,
  generateChatResponse,
  generateImageOrPrompts,
  generateSocialPostPackage,
  generateSpeechAudio,
  generateSpokenVoiceReply,
  generateToolOutput,
  generateVideoStudioPackage,
  generateWhatsAppAutoReply,
  IMAGE_MODEL,
  isGeminiConfigured,
  isPaidVideoEnabled,
  LIVE_VOICE_MODEL,
  liveAi,
  TEXT_MODEL,
  transcribeUploadedAudio,
  TTS_MODEL,
} from './server/gemini.ts';
import {
  MARKETPLACE_CATEGORIES,
  MARKETPLACE_CONDITIONS,
  PAYMENT_ACCOUNTS,
  SOCIAL_SERVICES_CATALOG,
  TOOLS_CATALOG,
  VPN_PLANS,
} from './src/types/hassan.ts';

const PORT = 3000;
function loadOrCreateSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET;
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  const existing = getConfigValue('session_secret');
  if (existing && existing.length >= 32) {
    return existing;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  setConfigValue('session_secret', generated);
  return generated;
}

const SESSION_SECRET = loadOrCreateSessionSecret();

interface TokenPayload {
  uid: string;
  sid?: string;
  exp: number;
}

function signToken(uid: string, sid?: string): string {
  const payload: TokenPayload = {
    uid,
    ...(sid ? { sid } : {}),
    exp: Date.now() + 1000 * 60 * 60 * 24 * 365, // 365 days (stays signed in until logout or remote wipe)
  };
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  if (!data || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf-8')) as TokenPayload;
    if (!parsed.uid || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function getClientIpHash(req: Request): string {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  return crypto.createHash('sha256').update(ip).digest('hex').slice(0, 16);
}

// In-memory sliding-window rate limiter
const rateBuckets = new Map<string, number[]>();
function checkRateLimit(key: string, maxHits: number, windowMs: number): boolean {
  const now = Date.now();
  const hits = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
  if (hits.length >= maxHits) {
    rateBuckets.set(key, hits);
    return false;
  }
  hits.push(now);
  rateBuckets.set(key, hits);
  return true;
}

interface AuthedRequest extends Request {
  authUser?: DbUserRow;
  authSessionId?: string;
  remoteWipeTriggered?: boolean;
}

function extractUser(req: AuthedRequest, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    const payload = verifyToken(token);
    if (payload) {
      if (payload.sid) {
        const session = getUserSessionById(payload.sid);
        if (session) {
          if (session.wipe_requested === 1) {
            req.remoteWipeTriggered = true;
            next();
            return;
          }
          if (session.revoked === 1) {
            next();
            return;
          }
        }
      }
      let user = getUserById(payload.uid);
      if (user && !user.disabled) {
        if (isDesignatedAdminEmail(user.email) && user.role !== 'admin') {
          db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(user.id);
          user = getUserById(user.id)!;
        }
        req.authUser = user;
        if (payload.sid) {
          const existingSession = getUserSessionById(payload.sid);
          if (existingSession && existingSession.user_id === user.id) {
            req.authSessionId = payload.sid;
            touchUserSession(payload.sid);
          }
        }
      }
    }
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  if (req.remoteWipeTriggered) {
    res.setHeader('X-Hassan-Remote-Wipe', '1');
    res.status(401).json({
      error: 'This device was remotely locked and wiped by the account owner.',
      remoteWipe: true,
    });
    return;
  }
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required. Please log in or create a free account.' });
    return;
  }
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.authUser || req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }
  next();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

const TOOL_MAP = new Map(TOOLS_CATALOG.map((t) => [t.id, t]));

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '6mb' }));
  app.use(extractUser);

  // Health & Platform Capabilities
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: isGeminiConfigured(),
      paidVideoConfigured: isPaidVideoEnabled(),
      firebaseConfigured: false,
      databaseStatus: 'connected',
    });
  });

  // Auth Routes
  app.post('/api/auth/signup', (req, res) => {
    const ipHash = getClientIpHash(req);
    if (!checkRateLimit(`auth:${ipHash}`, 15, 15 * 60_000)) {
      res.status(429).json({ error: 'Too many authentication attempts. Please wait a few minutes.' });
      return;
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const referralCode = typeof req.body?.referralCode === 'string' ? req.body.referralCode.trim() : '';

    if (name.length < 2 || name.length > 80) {
      res.status(400).json({ error: 'Please enter your name (2 to 80 characters).' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }

    if (getUserByEmail(email)) {
      res.status(409).json({ error: 'An account with this email already exists. Please log in instead.' });
      return;
    }

    const { user, referralApplied, referrerName } = registerUserWithReferral({
      name,
      email,
      password,
      referralCode,
    });
    const session = createUserSession({
      userId: user.id,
      userAgent: req.get('user-agent') || '',
      ipHash,
    });
    const token = signToken(user.id, session.id);
    res.status(201).json({
      token,
      user: sanitizeUser(user),
      referralApplied,
      referrerName: referrerName || null,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const ipHash = getClientIpHash(req);
    if (!checkRateLimit(`auth:${ipHash}`, 20, 15 * 60_000)) {
      res.status(429).json({ error: 'Too many login attempts. Please try again later.' });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmail(email) || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const user = getUserByEmail(email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (user.disabled) {
      res.status(403).json({ error: 'This account has been suspended by an administrator.' });
      return;
    }

    if (isDesignatedAdminEmail(user.email) && user.role !== 'admin') {
      db.prepare("UPDATE users SET role = 'admin', last_login_at = ? WHERE id = ?").run(
        new Date().toISOString(),
        user.id
      );
    } else {
      db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(new Date().toISOString(), user.id);
    }
    const refreshed = getUserById(user.id)!;
    const session = createUserSession({
      userId: refreshed.id,
      userAgent: req.get('user-agent') || '',
      ipHash,
    });
    const token = signToken(refreshed.id, session.id);
    res.json({ token, user: sanitizeUser(refreshed) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: sanitizeUser(req.authUser!) });
  });

  app.patch('/api/user/profile', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : user.name;
    const language = req.body?.language === 'ur' ? 'ur' : req.body?.language === 'en' ? 'en' : user.language;
    const theme = req.body?.theme === 'light' ? 'light' : req.body?.theme === 'dark' ? 'dark' : user.theme;

    if (name.length < 2 || name.length > 80) {
      res.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
      return;
    }

    db.prepare('UPDATE users SET name = ?, language = ?, theme = ? WHERE id = ?').run(
      name,
      language,
      theme,
      user.id
    );
    const updated = getUserById(user.id)!;
    res.json({ user: sanitizeUser(updated) });
  });

  app.post('/api/user/password', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!verifyPassword(currentPassword, user.password_hash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be at least 8 characters long.' });
      return;
    }

    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), user.id);
    res.json({ ok: true });
  });

  app.post('/api/user/claim-youtube-bonus', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const claimed = claimYouTubeBonusAtomic(user.id);
    if (!claimed) {
      res.status(409).json({
        error: 'YouTube subscribe bonus (+50 credits) has already been claimed on this account.',
      });
      return;
    }
    const updated = getUserById(user.id)!;
    recordUsageLog({
      userId: user.id,
      guestIpHash: null,
      toolId: 'bonus',
      toolName: 'YouTube Subscribe Bonus (+50 Credits)',
      creditsCost: -50,
      status: 'success',
      modelUsed: 'reward-system',
    });
    res.json({ user: sanitizeUser(updated) });
  });

  // ==================== LOST PHONE GUARD & RECOVERY ====================
  const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function generateRecoveryCode(): string {
    const bytes = crypto.randomBytes(8);
    let out = '';
    for (let i = 0; i < 8; i++) {
      out += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
    }
    return out;
  }

  function formatSessionRow(row: DbUserSessionRow, currentSessionId?: string) {
    return {
      id: row.id,
      deviceLabel: row.device_label,
      userAgentShort: row.user_agent_short,
      revoked: row.revoked === 1,
      wipeRequested: row.wipe_requested === 1,
      createdAt: row.created_at,
      lastSeenAt: row.last_seen_at,
      isCurrent: Boolean(currentSessionId && row.id === currentSessionId),
    };
  }

  function buildSecurityOverview(userId: string, currentSessionId?: string) {
    const sec = getUserSecurity(userId);
    const sessions = listUserSessions(userId).map((s) => formatSessionRow(s, currentSessionId));
    return {
      recoveryPhone: sec?.recovery_phone || null,
      hasLockPin: Boolean(sec?.lock_pin_hash),
      hasRecoveryCode: Boolean(sec?.recovery_code_hash),
      updatedAt: sec?.updated_at || null,
      sessions,
      backups: listUserBackups(userId),
      currentSessionId: currentSessionId || null,
      stats: getUserCloudDataStats(userId),
    };
  }

  function verifyPinFormat(pin: string): boolean {
    return /^\d{4,6}$/.test(pin);
  }

  app.get('/api/security/overview', requireAuth, (req: AuthedRequest, res) => {
    res.json(buildSecurityOverview(req.authUser!.id, req.authSessionId));
  });

  app.post('/api/security/setup', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const existing = getUserSecurity(user.id);
    const rawPhone = typeof req.body?.recoveryPhone === 'string' ? req.body.recoveryPhone.trim() : '';
    const lockPin = typeof req.body?.lockPin === 'string' ? req.body.lockPin.trim() : '';
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const currentPin = typeof req.body?.currentPin === 'string' ? req.body.currentPin.trim() : '';
    const shouldGenCode = Boolean(req.body?.generateRecoveryCode);

    let nextPhone: string | undefined;
    if (rawPhone) {
      const normalized = normalizePhoneDigits(rawPhone);
      if (normalized.length < 10 || normalized.length > 15) {
        res.status(400).json({ error: 'Please enter a valid mobile phone number (10 to 15 digits).' });
        return;
      }
      nextPhone = normalized;
    }

    let nextPinHash: string | undefined;
    if (lockPin) {
      if (!verifyPinFormat(lockPin)) {
        res.status(400).json({ error: 'App Lock PIN must be 4 to 6 digits.' });
        return;
      }
      if (existing?.lock_pin_hash) {
        const okByPwd = currentPassword && verifyPassword(currentPassword, user.password_hash);
        const okByPin = currentPin && verifyPassword(currentPin, existing.lock_pin_hash);
        if (!okByPwd && !okByPin) {
          res.status(401).json({ error: 'Enter your current PIN or account password to change your App Lock PIN.' });
          return;
        }
      }
      nextPinHash = hashPassword(lockPin);
    }

    let plainRecoveryCode: string | null = null;
    let nextCodeHash: string | undefined;
    if (shouldGenCode) {
      plainRecoveryCode = generateRecoveryCode();
      nextCodeHash = hashPassword(plainRecoveryCode);
    }

    if (nextPhone === undefined && nextPinHash === undefined && nextCodeHash === undefined) {
      res.status(400).json({ error: 'No security settings were provided to update.' });
      return;
    }

    upsertUserSecurity({
      userId: user.id,
      ...(nextPhone !== undefined ? { recoveryPhone: nextPhone } : {}),
      ...(nextPinHash !== undefined ? { lockPinHash: nextPinHash } : {}),
      ...(nextCodeHash !== undefined ? { recoveryCodeHash: nextCodeHash } : {}),
    });

    res.json({
      overview: buildSecurityOverview(user.id, req.authSessionId),
      ...(plainRecoveryCode ? { recoveryCode: plainRecoveryCode } : {}),
    });
  });

  app.post('/api/security/change-lock', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const existing = getUserSecurity(user.id);
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const currentPin = typeof req.body?.currentPin === 'string' ? req.body.currentPin.trim() : '';
    const recoveryCode = typeof req.body?.recoveryCode === 'string' ? req.body.recoveryCode.trim().toUpperCase() : '';
    const newLockPin = typeof req.body?.newLockPin === 'string' ? req.body.newLockPin.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const revokeOthers = req.body?.revokeOthers !== false;
    const wipeOthers = Boolean(req.body?.wipeOthers);

    if (!newLockPin && !newPassword) {
      res.status(400).json({ error: 'Provide a new App Lock PIN or a new password.' });
      return;
    }

    const okByPwd = currentPassword && verifyPassword(currentPassword, user.password_hash);
    const okByPin = currentPin && existing?.lock_pin_hash && verifyPassword(currentPin, existing.lock_pin_hash);
    const okByCode = recoveryCode && existing?.recovery_code_hash && verifyPassword(recoveryCode, existing.recovery_code_hash);
    if (!okByPwd && !okByPin && !okByCode) {
      res.status(401).json({ error: 'Verification failed. Enter your current password, current PIN, or recovery code.' });
      return;
    }

    if (newLockPin) {
      if (!verifyPinFormat(newLockPin)) {
        res.status(400).json({ error: 'New App Lock PIN must be 4 to 6 digits.' });
        return;
      }
      upsertUserSecurity({ userId: user.id, lockPinHash: hashPassword(newLockPin) });
    }

    if (newPassword) {
      if (newPassword.length < 8 || newPassword.length > 128) {
        res.status(400).json({ error: 'New password must be 8 to 128 characters.' });
        return;
      }
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), user.id);
    }

    let revokedCount = 0;
    if (revokeOthers) {
      revokedCount = revokeOtherUserSessions({
        userId: user.id,
        keepSessionId: req.authSessionId,
        wipeRequested: wipeOthers,
      });
    }

    res.json({
      ok: true,
      revokedCount,
      overview: buildSecurityOverview(user.id, req.authSessionId),
    });
  });

  app.post('/api/security/verify-pin', requireAuth, (req: AuthedRequest, res) => {
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    const sec = getUserSecurity(req.authUser!.id);
    if (!sec?.lock_pin_hash) {
      res.status(404).json({ error: 'No App Lock PIN has been set yet.' });
      return;
    }
    const valid = verifyPinFormat(pin) && verifyPassword(pin, sec.lock_pin_hash);
    res.json({ valid });
  });

  app.post('/api/security/sessions/:id/revoke', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const sessionId = String(req.params.id || '').trim();
    const wipeRequested = Boolean(req.body?.wipeRequested);
    if (!sessionId) {
      res.status(400).json({ error: 'Session ID is required.' });
      return;
    }
    const changed = revokeUserSession({ userId: user.id, sessionId, wipeRequested });
    if (!changed) {
      res.status(404).json({ error: 'Device session not found.' });
      return;
    }
    res.json({
      ok: true,
      overview: buildSecurityOverview(user.id, req.authSessionId),
    });
  });

  app.post('/api/security/remote-wipe-others', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const wipedCount = revokeOtherUserSessions({
      userId: user.id,
      keepSessionId: req.authSessionId,
      wipeRequested: true,
    });
    res.json({
      ok: true,
      wipedCount,
      overview: buildSecurityOverview(user.id, req.authSessionId),
    });
  });

  app.post('/api/security/wipe-cloud-data', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const sec = getUserSecurity(user.id);
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const recoveryCode = typeof req.body?.recoveryCode === 'string' ? req.body.recoveryCode.trim().toUpperCase() : '';
    const confirmText = typeof req.body?.confirmText === 'string' ? req.body.confirmText.trim().toUpperCase() : '';

    if (confirmText !== 'DELETE') {
      res.status(400).json({ error: 'Type DELETE to confirm wiping your cloud chats and saved items.' });
      return;
    }

    const okByPwd = currentPassword && verifyPassword(currentPassword, user.password_hash);
    const okByCode = recoveryCode && sec?.recovery_code_hash && verifyPassword(recoveryCode, sec.recovery_code_hash);
    if (!okByPwd && !okByCode) {
      res.status(401).json({ error: 'Enter your current password or recovery code to confirm cloud wipe.' });
      return;
    }

    const deleted = wipeUserCloudDataAtomic(user.id);
    const wipedDevices = revokeOtherUserSessions({
      userId: user.id,
      keepSessionId: req.authSessionId,
      wipeRequested: true,
    });

    res.json({
      ok: true,
      ...deleted,
      wipedDevices,
      overview: buildSecurityOverview(user.id, req.authSessionId),
    });
  });

  app.post('/api/security/backups', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const labelRaw = typeof req.body?.label === 'string' ? req.body.label.trim() : '';
    const label = labelRaw.length > 0 ? labelRaw.slice(0, 80) : `Backup ${new Date().toLocaleDateString('en-GB')}`;
    const backup = createUserBackupSnapshot(user.id, label);
    res.status(201).json({
      backup: {
        id: backup.id,
        label: backup.label,
        itemsCount: Number(backup.items_count || 0),
        createdAt: backup.created_at,
      },
      overview: buildSecurityOverview(user.id, req.authSessionId),
    });
  });

  app.post('/api/security/backups/:id/restore', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const backupId = String(req.params.id || '').trim();
    const result = restoreUserBackupSnapshot(user.id, backupId);
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json({
      ...result,
      overview: buildSecurityOverview(user.id, req.authSessionId),
    });
  });

  app.post('/api/security/recover-by-phone', (req, res) => {
    const ipHash = getClientIpHash(req);
    if (!checkRateLimit(`recover:${ipHash}`, 10, 15 * 60_000)) {
      res.status(429).json({ error: 'Too many recovery attempts. Please wait 15 minutes and try again.' });
      return;
    }

    const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const secret = typeof req.body?.secret === 'string' ? req.body.secret.trim() : '';
    const wipeLostDevices = req.body?.wipeLostDevices !== false;
    const newLockPin = typeof req.body?.newLockPin === 'string' ? req.body.newLockPin.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    const normalized = normalizePhoneDigits(rawPhone);
    if (normalized.length < 10 || normalized.length > 15 || !secret) {
      res.status(400).json({ error: 'Enter your registered mobile number and your password or recovery code.' });
      return;
    }

    if (newLockPin && !verifyPinFormat(newLockPin)) {
      res.status(400).json({ error: 'New App Lock PIN must be 4 to 6 digits.' });
      return;
    }
    if (newPassword && (newPassword.length < 8 || newPassword.length > 128)) {
      res.status(400).json({ error: 'New password must be 8 to 128 characters.' });
      return;
    }

    const candidates = findUsersByRecoveryPhone(normalized);
    const upperSecret = secret.toUpperCase();
    const matched = candidates.find(({ user, security }) => {
      if (user.disabled) return false;
      const byPwd = verifyPassword(secret, user.password_hash);
      const byCode = security.recovery_code_hash ? verifyPassword(upperSecret, security.recovery_code_hash) : false;
      return byPwd || byCode;
    });

    if (!matched) {
      res.status(401).json({ error: 'No account matched that mobile number and password/recovery code.' });
      return;
    }

    const targetUser = matched.user;
    if (newLockPin) {
      upsertUserSecurity({ userId: targetUser.id, lockPinHash: hashPassword(newLockPin) });
    }
    if (newPassword) {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), targetUser.id);
    }

    const wipedDevicesCount = wipeLostDevices
      ? revokeOtherUserSessions({ userId: targetUser.id, keepSessionId: '', wipeRequested: true })
      : 0;

    const newSession = createUserSession({
      userId: targetUser.id,
      userAgent: req.get('user-agent') || '',
      ipHash,
    });
    const token = signToken(targetUser.id, newSession.id);
    const freshUser = getUserById(targetUser.id)!;

    res.json({
      token,
      user: sanitizeUser(freshUser),
      wipedDevicesCount,
      backups: listUserBackups(targetUser.id),
      overview: buildSecurityOverview(targetUser.id, newSession.id),
    });
  });

  app.get('/api/user/referrals', requireAuth, (req: AuthedRequest, res) => {
    const user = getUserById(req.authUser!.id)!;
    const invited = db
      .prepare('SELECT id, name, created_at FROM users WHERE referred_by = ? ORDER BY created_at DESC LIMIT 50')
      .all(user.id) as Array<{ id: string; name: string; created_at: string }>;

    res.json({
      referralCode: user.referral_code || '',
      referralsCount: Number(user.referrals_count || 0),
      referralCreditsEarned: Number(user.referral_credits_earned || 0),
      rewardPerReferral: REFERRAL_REWARD_CREDITS,
      referredUsers: invited.map((row) => ({
        id: row.id,
        name: row.name,
        createdAt: row.created_at,
        creditsAwarded: REFERRAL_REWARD_CREDITS,
      })),
    });
  });

  // JazzCash & Easypaisa Credit Top-Up Routes (1 Credit = Rs. 1, Min 500 on first purchase)
  app.get('/api/payments/accounts', (req: AuthedRequest, res) => {
    const hasPurchased = Boolean(req.authUser?.has_purchased_credits);
    res.json({
      ratePkrPerCredit: 1,
      firstPurchaseMinCredits: 500,
      repeatPurchaseMinCredits: 1,
      minRequiredCredits: hasPurchased ? 1 : 500,
      hasPurchasedCredits: hasPurchased,
      accounts: PAYMENT_ACCOUNTS,
    });
  });

  app.get('/api/payments/my', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM payment_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
      .all(req.authUser!.id) as unknown as DbPaymentRequestRow[];
    res.json({
      requests: rows.map(formatPaymentRequest),
      hasPurchasedCredits: Boolean(req.authUser!.has_purchased_credits),
    });
  });

  app.post('/api/payments/request', requireAuth, (req: AuthedRequest, res) => {
    const user = getUserById(req.authUser!.id)!;
    if (!checkRateLimit(`payment:${user.id}`, 10, 15 * 60_000)) {
      res.status(429).json({ error: 'Too many payment submissions. Please wait a few minutes.' });
      return;
    }

    const method = req.body?.method === 'easypaisa' ? 'easypaisa' : req.body?.method === 'jazzcash' ? 'jazzcash' : null;
    const creditsRequested = Number(req.body?.creditsRequested);
    const senderNumber = typeof req.body?.senderNumber === 'string' ? req.body.senderNumber.trim() : '';
    const transactionId = typeof req.body?.transactionId === 'string' ? req.body.transactionId.trim() : '';

    if (!method) {
      res.status(400).json({ error: 'Please select JazzCash or Easypaisa.' });
      return;
    }

    const account = PAYMENT_ACCOUNTS.find((a) => a.id === method)!;

    if (!Number.isInteger(creditsRequested) || creditsRequested < 1 || creditsRequested > 500000) {
      res.status(400).json({ error: 'Credits must be a whole number between 1 and 500,000.' });
      return;
    }

    const isFirstPurchase = !Boolean(user.has_purchased_credits);
    if (isFirstPurchase && creditsRequested < 500) {
      res.status(400).json({
        error:
          'First credit purchase must be at least 500 credits (Rs. 500). After your first approved purchase, you can buy any amount of credits.',
      });
      return;
    }

    if (!/^[0-9+\-\s]{7,20}$/.test(senderNumber)) {
      res.status(400).json({ error: 'Please enter a valid sender JazzCash/Easypaisa mobile number (7–20 digits).' });
      return;
    }

    if (!/^[A-Za-z0-9\-_]{4,40}$/.test(transactionId)) {
      res.status(400).json({ error: 'Please enter a valid Transaction ID / TID (4–40 alphanumeric characters).' });
      return;
    }

    const duplicateTid = db
      .prepare("SELECT id FROM payment_requests WHERE LOWER(transaction_id) = LOWER(?) AND status IN ('pending', 'approved')")
      .get(transactionId) as { id: string } | undefined;

    if (duplicateTid) {
      res.status(409).json({ error: 'This Transaction ID (TID) has already been submitted.' });
      return;
    }

    const amountPkr = creditsRequested * 1; // 1 Credit = Rs. 1
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO payment_requests (
        id, user_id, method, account_title, account_number,
        credits_requested, amount_pkr, sender_number, transaction_id,
        status, admin_note, created_at, reviewed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NULL, ?, NULL)`
    ).run(
      id,
      user.id,
      method,
      account.accountTitle,
      account.accountNumber,
      creditsRequested,
      amountPkr,
      senderNumber,
      transactionId,
      now
    );

    const created = db
      .prepare('SELECT * FROM payment_requests WHERE id = ?')
      .get(id) as unknown as DbPaymentRequestRow;

    res.status(201).json({ request: formatPaymentRequest(created) });
  });

  // Guest quota check helper
  const GUEST_HOURLY_LIMIT = 5;
  function checkGuestQuota(ipHash: string): { allowed: boolean; remaining: number } {
    const oneHourAgo = new Date(Date.now() - 60 * 60_000).toISOString();
    const row = db
      .prepare(
        `SELECT COUNT(*) as cnt FROM usage_logs
         WHERE user_id IS NULL AND guest_ip_hash = ? AND status = 'success' AND created_at >= ?`
      )
      .get(ipHash, oneHourAgo) as { cnt: number };
    const used = Number(row?.cnt ?? 0);
    return { allowed: used < GUEST_HOURLY_LIMIT, remaining: Math.max(0, GUEST_HOURLY_LIMIT - used) };
  }

  app.get('/api/guest/quota', (req, res) => {
    const quota = checkGuestQuota(getClientIpHash(req));
    res.json({ limit: GUEST_HOURLY_LIMIT, remaining: quota.remaining });
  });

  // AI Chat Endpoint
  app.post('/api/ai/chat', async (req: AuthedRequest, res) => {
    const user = req.authUser;
    const ipHash = getClientIpHash(req);

    if (!checkRateLimit(`ai:${user?.id || ipHash}`, 30, 60_000)) {
      res.status(429).json({ error: 'Too many AI requests. Please wait a few seconds.' });
      return;
    }

    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const language = req.body?.language === 'ur' ? 'ur' : 'en';
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : null;
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const speakReply = req.body?.speakReply === true;
    const voice = typeof req.body?.voice === 'string' ? req.body.voice.trim() : 'Kore';

    if (!message || message.length > 8000) {
      res.status(400).json({ error: 'Message must be between 1 and 8000 characters.' });
      return;
    }

    const cost = 1;
    if (user) {
      if (user.credits < cost) {
        res.status(402).json({
          error: 'Insufficient credits. This action requires 1 credit.',
          creditsRemaining: user.credits,
        });
        return;
      }
      } else {
      const quota = checkGuestQuota(ipHash);
      if (!quota.allowed) {
        res.status(401).json({
          error: 'Guest trial limit reached (5 free messages/hour). Sign up for a free account to get 100 credits!',
          guestRemaining: 0,
        });
        return;
      }
    }

    const history = rawHistory
      .filter(
        (m: unknown): m is { role: 'user' | 'assistant'; content: string } =>
          Boolean(m) &&
          typeof m === 'object' &&
          ((m as { role?: string }).role === 'user' || (m as { role?: string }).role === 'assistant') &&
          typeof (m as { content?: unknown }).content === 'string'
      )
      .slice(-14);

    try {
      const { reply, modelUsed } = await generateChatResponse({ history, message, language });

      let updatedCredits: number | undefined;
      if (user) {
        const deducted = deductCreditsAtomic(user.id, cost);
        if (!deducted) {
          res.status(402).json({ error: 'Insufficient credits.', creditsRemaining: user.credits });
          return;
        }
        updatedCredits = getUserById(user.id)!.credits;
      }

      recordUsageLog({
        userId: user ? user.id : null,
        guestIpHash: user ? null : ipHash,
        toolId: 'chat',
        toolName: 'AI Chat Assistant',
        creditsCost: user ? cost : 0,
        status: 'success',
        modelUsed,
      });

      let activeSessionId = sessionId;
      if (user) {
        const now = new Date().toISOString();
        if (activeSessionId) {
          const existingSession = db
            .prepare('SELECT id FROM chat_sessions WHERE id = ? AND user_id = ?')
            .get(activeSessionId, user.id) as { id: string } | undefined;
          if (!existingSession) {
            activeSessionId = null;
          }
        }
        if (!activeSessionId) {
          activeSessionId = crypto.randomUUID();
          const title = message.slice(0, 60) + (message.length > 60 ? '...' : '');
          db.prepare(
            'INSERT INTO chat_sessions (id, user_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
          ).run(activeSessionId, user.id, title, now, now);
        } else {
          db.prepare('UPDATE chat_sessions SET updated_at = ? WHERE id = ?').run(now, activeSessionId);
        }

        const insertMsg = db.prepare(
          'INSERT INTO chat_messages (id, session_id, user_id, role, content, created_at) VALUES (?, ?, ?, ?, ?, ?)'
        );
        insertMsg.run(crypto.randomUUID(), activeSessionId, user.id, 'user', message, now);
        insertMsg.run(crypto.randomUUID(), activeSessionId, user.id, 'assistant', reply, new Date().toISOString());
      }

      let audioDataUrl: string | null = null;
      if (speakReply && reply) {
        const speech = await generateSpeechAudio({
          text: reply.slice(0, 1200),
          voice,
          language,
        }).catch(() => ({ audioDataUrl: null }));
        audioDataUrl = speech.audioDataUrl;
      }

      res.json({
        reply,
        audioDataUrl,
        sessionId: activeSessionId,
        creditsRemaining: updatedCredits,
        guestRemaining: user ? undefined : checkGuestQuota(ipHash).remaining,
      });
    } catch (err) {
      recordUsageLog({
        userId: user ? user.id : null,
        guestIpHash: user ? null : ipHash,
        toolId: 'chat',
        toolName: 'AI Chat Assistant',
        creditsCost: 0,
        status: 'error',
        modelUsed: TEXT_MODEL,
      });
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Generic AI Tool Endpoint (writer, coding, translator, study, business, social, youtube, logo, resume, email, summarizer, math)
  app.post('/api/ai/tool', async (req: AuthedRequest, res) => {
    const user = req.authUser;
    const ipHash = getClientIpHash(req);

    const toolId = typeof req.body?.toolId === 'string' ? req.body.toolId.trim() : '';
    const language = req.body?.language === 'ur' ? 'ur' : 'en';
    const rawInputs = req.body?.inputs;

    const maxToolRate = user && toolId === 'study' ? 120 : 30;
    if (!checkRateLimit(`ai:${user?.id || ipHash}`, maxToolRate, 60_000)) {
      res.status(429).json({ error: 'Too many AI requests. Please wait a few seconds.' });
      return;
    }

    const tool = TOOL_MAP.get(toolId as (typeof TOOLS_CATALOG)[number]['id']);
    if (!tool || ['chat', 'image', 'video', 'voice'].includes(tool.id)) {
      res.status(400).json({ error: 'Invalid tool specified.' });
      return;
    }

    if (!rawInputs || typeof rawInputs !== 'object') {
      res.status(400).json({ error: 'Tool inputs are required.' });
      return;
    }

    const sanitizedInputs: Record<string, string> = {};
    let totalChars = 0;
    for (const [k, v] of Object.entries(rawInputs)) {
      if (typeof v === 'string') {
        const trimmed = v.trim().slice(0, 12000);
        sanitizedInputs[k] = trimmed;
        totalChars += trimmed.length;
      }
    }
    if (totalChars === 0) {
      res.status(400).json({ error: 'Please fill in at least one prompt or text field before generating.' });
      return;
    }

    if (user) {
      if (user.credits < tool.creditCost) {
        res.status(402).json({
          error: `Insufficient credits. ${tool.nameEn} requires ${tool.creditCost} credits.`,
          creditsRemaining: user.credits,
        });
        return;
      }
    } else {
      if (!tool.guestAllowed) {
        res.status(401).json({
          error: `Please sign in or create a free account (100 free credits) to use ${tool.nameEn}.`,
        });
        return;
      }
      const quota = checkGuestQuota(ipHash);
      if (!quota.allowed) {
        res.status(401).json({
          error: 'Guest trial limit reached (5 requests/hour). Sign up free to receive 100 credits!',
          guestRemaining: 0,
        });
        return;
      }
    }

    try {
      const { output, modelUsed } = await generateToolOutput({ toolId: tool.id, inputs: sanitizedInputs, language });

      let updatedCredits: number | undefined;
      if (user) {
        const deducted = deductCreditsAtomic(user.id, tool.creditCost);
        if (!deducted) {
          res.status(402).json({ error: 'Insufficient credits.', creditsRemaining: user.credits });
          return;
        }
        updatedCredits = getUserById(user.id)!.credits;
      }

      recordUsageLog({
        userId: user ? user.id : null,
        guestIpHash: user ? null : ipHash,
        toolId: tool.id,
        toolName: tool.nameEn,
        creditsCost: user ? tool.creditCost : 0,
        status: 'success',
        modelUsed,
      });

      res.json({
        output,
        creditsCharged: user ? tool.creditCost : 0,
        creditsRemaining: updatedCredits,
        guestRemaining: user ? undefined : checkGuestQuota(ipHash).remaining,
      });
    } catch (err) {
      recordUsageLog({
        userId: user ? user.id : null,
        guestIpHash: user ? null : ipHash,
        toolId: tool.id,
        toolName: tool.nameEn,
        creditsCost: 0,
        status: 'error',
        modelUsed: TEXT_MODEL,
      });
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Image Generator Endpoint
  app.post('/api/ai/image', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!checkRateLimit(`ai:${user.id}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
      return;
    }

    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const style = typeof req.body?.style === 'string' ? req.body.style.trim() : '';
    const aspectRatio = typeof req.body?.aspectRatio === 'string' ? req.body.aspectRatio.trim() : '1:1';
    const language = req.body?.language === 'ur' ? 'ur' : 'en';

    if (!prompt || prompt.length > 2000) {
      res.status(400).json({ error: 'Please provide an image description (1–2000 characters).' });
      return;
    }

    if (user.credits < 1) {
      res.status(402).json({ error: 'Insufficient credits.', creditsRemaining: user.credits });
      return;
    }

    try {
      const result = await generateImageOrPrompts({ prompt, style, aspectRatio, language });
      const actualCost = Math.min(result.costCharged, user.credits);
      deductCreditsAtomic(user.id, actualCost);
      const updated = getUserById(user.id)!;

      recordUsageLog({
        userId: user.id,
        guestIpHash: null,
        toolId: 'image',
        toolName: 'AI Image Generator',
        creditsCost: actualCost,
        status: 'success',
        modelUsed: result.modelUsed,
      });

      res.json({
        ...result,
        creditsCharged: actualCost,
        creditsRemaining: updated.credits,
      });
    } catch (err) {
      recordUsageLog({
        userId: user.id,
        guestIpHash: null,
        toolId: 'image',
        toolName: 'AI Image Generator',
        creditsCost: 0,
        status: 'error',
        modelUsed: FAST_TEXT_MODEL,
      });
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // AI Image Edit Endpoint (Paid Gemini Key when available; clean fallback notice on Free Tier)
  app.post('/api/ai/image/edit', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!checkRateLimit(`ai:${user.id}`, 15, 60_000)) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
      return;
    }

    const base64Image = typeof req.body?.base64Image === 'string' ? req.body.base64Image.trim() : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : 'image/png';
    const instruction = typeof req.body?.instruction === 'string' ? req.body.instruction.trim() : '';
    const language = req.body?.language === 'ur' ? 'ur' : 'en';

    if (!base64Image || base64Image.length > 6_000_000) {
      res.status(400).json({ error: 'Please upload a valid image (max ~4.5 MB).' });
      return;
    }
    if (!instruction || instruction.length > 1000) {
      res.status(400).json({ error: 'Please provide an image editing instruction (1–1000 characters).' });
      return;
    }
    if (user.credits < 5) {
      res.status(402).json({ error: 'Insufficient credits (AI Image Edit requires 5 credits).', creditsRemaining: user.credits });
      return;
    }

    try {
      const result = await editImageWithGemini({ base64Image, mimeType, instruction, language });
      if (!result.editedImageDataUrl) {
        res.json({
          edited: false,
          editedImageDataUrl: null,
          reason: result.reason,
          creditsRemaining: user.credits,
        });
        return;
      }

      deductCreditsAtomic(user.id, 5);
      const updated = getUserById(user.id)!;
      recordUsageLog({
        userId: user.id,
        guestIpHash: null,
        toolId: 'image-edit',
        toolName: 'AI Image Editor',
        creditsCost: 5,
        status: 'success',
        modelUsed: IMAGE_MODEL,
      });

      res.json({
        edited: true,
        editedImageDataUrl: result.editedImageDataUrl,
        creditsCharged: 5,
        creditsRemaining: updated.credits,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Video Studio Endpoint
  app.post('/api/ai/video', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!checkRateLimit(`ai:${user.id}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
      return;
    }

    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const platform = typeof req.body?.platform === 'string' ? req.body.platform.trim() : 'YouTube';
    const duration = typeof req.body?.duration === 'string' ? req.body.duration.trim() : '60 seconds';
    const tone = typeof req.body?.tone === 'string' ? req.body.tone.trim() : 'Cinematic & Engaging';
    const language = req.body?.language === 'ur' ? 'ur' : 'en';
    const voice = typeof req.body?.voice === 'string' ? req.body.voice.trim() : 'Kore';
    const includeVoiceover = req.body?.includeVoiceover !== false;
    const rawStyle = req.body?.visualStyle;
    const visualStyle: 'auto' | 'human-realistic' | 'cartoon' | 'anime' =
      rawStyle === 'human-realistic' || rawStyle === 'cartoon' || rawStyle === 'anime' ? rawStyle : 'auto';

    if (!topic) {
      res.status(400).json({ error: 'Please enter a video concept or topic.' });
      return;
    }
    if (topic.length > 100_000) {
      res.status(400).json({ error: 'Video concept exceeds the 100,000 character safety limit.' });
      return;
    }

    const isTenMinuteFull = /10\s*min/i.test(duration);
    const isFiveMinute = /5\s*min/i.test(duration);
    const isThreeMinute = /3\s*min/i.test(duration);
    const isTwoMinute = /2\s*min/i.test(duration);
    const cost = isTenMinuteFull ? 100 : isFiveMinute ? 50 : isThreeMinute ? 30 : isTwoMinute ? 20 : 1;

    if (user.credits < cost) {
      res.status(402).json({
        error: `Insufficient credits. This Video Studio duration requires ${cost} credits.`,
        creditsRemaining: user.credits,
      });
      return;
    }

    try {
      const result = await generateVideoStudioPackage({
        topic,
        platform,
        duration,
        tone,
        language,
        voice,
        includeVoiceover,
        visualStyle,
      });
      deductCreditsAtomic(user.id, cost);
      const updated = getUserById(user.id)!;

      recordUsageLog({
        userId: user.id,
        guestIpHash: null,
        toolId: 'video',
        toolName: isTenMinuteFull
          ? 'AI Video Studio (10-Min Video)'
          : isFiveMinute
            ? 'AI Video Studio (5-Min Video)'
            : isThreeMinute
              ? 'AI Video Studio (3-Min Video)'
              : isTwoMinute
                ? 'AI Video Studio (2-Min Video)'
                : 'AI Video Studio (1-Min Video)',
        creditsCost: cost,
        status: 'success',
        modelUsed: result.voiceoverAudioDataUrl ? `${FAST_TEXT_MODEL}+${TTS_MODEL}` : FAST_TEXT_MODEL,
      });

      res.json({
        result,
        creditsCharged: cost,
        creditsRemaining: updated.credits,
      });
    } catch (err) {
      recordUsageLog({
        userId: user.id,
        guestIpHash: null,
        toolId: 'video',
        toolName: 'AI Video Studio',
        creditsCost: 0,
        status: 'error',
        modelUsed: TEXT_MODEL,
      });
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // On-demand Video Script / Scene Voiceover (WAV TTS)
  app.post('/api/ai/video/voice', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!checkRateLimit(`ai:${user.id}`, 25, 60_000)) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
      return;
    }

    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const language = req.body?.language === 'ur' ? 'ur' : 'en';
    const voice = typeof req.body?.voice === 'string' ? req.body.voice.trim() : 'Kore';

    if (!text) {
      res.status(400).json({ error: 'Please provide voiceover script text.' });
      return;
    }
    if (text.length > 100_000) {
      res.status(400).json({ error: 'Voiceover script exceeds the 100,000 character safety limit.' });
      return;
    }

    const cost = 1;
    if (user.credits < cost) {
      res.status(402).json({
        error: 'Insufficient credits. Video voiceover synthesis requires 1 credit.',
        creditsRemaining: user.credits,
      });
      return;
    }

    try {
      const speech = await generateSpeechAudio({ text, voice, language });
      if (!speech.audioDataUrl) {
        res.status(502).json({ error: speech.reason || 'Voice synthesis could not return audio.' });
        return;
      }

      deductCreditsAtomic(user.id, cost);
      const updated = getUserById(user.id)!;

      recordUsageLog({
        userId: user.id,
        guestIpHash: null,
        toolId: 'video-voice',
        toolName: 'Video Voiceover Audio',
        creditsCost: cost,
        status: 'success',
        modelUsed: TTS_MODEL,
      });

      res.json({
        audioDataUrl: speech.audioDataUrl,
        creditsCharged: cost,
        creditsRemaining: updated.credits,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Per-Scene AI Visual & Voiceover Edit ("Describe the change for scene N...")
  app.post('/api/ai/video/edit-scene', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!checkRateLimit(`ai:${user.id}`, 25, 60_000)) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
      return;
    }

    const sceneTitle = typeof req.body?.sceneTitle === 'string' ? req.body.sceneTitle.trim() : 'Scene';
    const caption = typeof req.body?.caption === 'string' ? req.body.caption.trim() : '';
    const visualDescription = typeof req.body?.visualDescription === 'string' ? req.body.visualDescription.trim() : '';
    const changeInstruction = typeof req.body?.changeInstruction === 'string' ? req.body.changeInstruction.trim() : '';
    const rawRatio = req.body?.aspectRatio;
    const aspectRatio: '16:9' | '9:16' | '1:1' =
      rawRatio === '9:16' || rawRatio === '1:1' ? rawRatio : '16:9';
    const language = req.body?.language === 'ur' ? 'ur' : 'en';
    const voice = typeof req.body?.voice === 'string' ? req.body.voice.trim() : 'Kore';
    const rawSceneStyle = req.body?.visualStyle;
    const visualStyle: 'human-realistic' | 'cartoon' | 'anime' =
      rawSceneStyle === 'cartoon' || rawSceneStyle === 'anime' ? rawSceneStyle : 'human-realistic';

    if (!changeInstruction) {
      res.status(400).json({ error: 'Please describe the change for this scene.' });
      return;
    }
    if (changeInstruction.length > 20_000) {
      res.status(400).json({ error: 'Scene change instruction exceeds the 20,000 character safety limit.' });
      return;
    }

    const cost = 1;
    if (user.credits < cost) {
      res.status(402).json({
        error: 'Insufficient credits. Scene AI editing requires 1 credit.',
        creditsRemaining: user.credits,
      });
      return;
    }

    try {
      const edited = await editVideoSceneWithAI({
        sceneTitle,
        caption,
        visualDescription,
        changeInstruction,
        aspectRatio,
        language,
        voice,
        visualStyle,
      });

      deductCreditsAtomic(user.id, cost);
      const updated = getUserById(user.id)!;

      recordUsageLog({
        userId: user.id,
        guestIpHash: null,
        toolId: 'video-scene-edit',
        toolName: 'Video Scene AI Edit',
        creditsCost: cost,
        status: 'success',
        modelUsed: edited.voiceoverUrl ? `${FAST_TEXT_MODEL}+${TTS_MODEL}` : FAST_TEXT_MODEL,
      });

      res.json({
        ...edited,
        creditsCharged: cost,
        creditsRemaining: updated.credits,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Voice Assistant Endpoints
  app.post('/api/ai/voice/respond', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const transcript = typeof req.body?.transcript === 'string' ? req.body.transcript.trim() : '';
    const language = req.body?.language === 'ur' ? 'ur' : 'en';
    const voice = typeof req.body?.voice === 'string' ? req.body.voice.trim() : 'Kore';
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const history = rawHistory
      .filter(
        (item: unknown): item is { role: 'user' | 'assistant'; content: string } =>
          Boolean(
            item &&
              typeof item === 'object' &&
              ((item as { role?: unknown }).role === 'user' || (item as { role?: unknown }).role === 'assistant') &&
              typeof (item as { content?: unknown }).content === 'string'
          )
      )
      .slice(-10);

    if (!transcript || transcript.length > 4000) {
      res.status(400).json({ error: 'Please speak or type a prompt first.' });
      return;
    }

    const cost = 2;
    if (user.credits < cost) {
      res.status(402).json({
        error: `Insufficient credits. Voice Assistant requires ${cost} credits.`,
        creditsRemaining: user.credits,
      });
      return;
    }

    try {
      const { reply: textReply, modelUsed } = await generateSpokenVoiceReply({
        history,
        transcript,
        language,
      });

      const speech = await generateSpeechAudio({ text: textReply, voice, language });

      deductCreditsAtomic(user.id, cost);
      const updated = getUserById(user.id)!;

      recordUsageLog({
        userId: user.id,
        guestIpHash: null,
        toolId: 'voice',
        toolName: 'Voice Assistant',
        creditsCost: cost,
        status: 'success',
        modelUsed,
      });

      res.json({
        reply: textReply,
        audioDataUrl: speech.audioDataUrl,
        fallbackToBrowserSpeech: speech.fallbackToBrowserSpeech,
        speechNotice: speech.reason,
        creditsRemaining: updated.credits,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/voice/transcribe', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const base64Audio = typeof req.body?.base64Audio === 'string' ? req.body.base64Audio : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'audio/mp3';

    if (!base64Audio || base64Audio.length > 5_000_000) {
      res.status(400).json({ error: 'Invalid or oversized audio file (max ~3.5MB).' });
      return;
    }
    if (user.credits < 2) {
      res.status(402).json({ error: 'Insufficient credits (requires 2 credits).', creditsRemaining: user.credits });
      return;
    }

    try {
      const transcript = await transcribeUploadedAudio({ base64Audio, mimeType });
      deductCreditsAtomic(user.id, 2);
      const updated = getUserById(user.id)!;
      recordUsageLog({
        userId: user.id,
        guestIpHash: null,
        toolId: 'voice',
        toolName: 'Voice Transcription',
        creditsCost: 2,
        status: 'success',
        modelUsed: 'gemini-3.5-transcribe',
      });
      res.json({ transcript, creditsRemaining: updated.credits });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Chat History Routes
  app.get('/api/chats', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare('SELECT id, title, created_at, updated_at FROM chat_sessions WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50')
      .all(req.authUser!.id) as Array<{ id: string; title: string; created_at: string; updated_at: string }>;
    res.json({
      sessions: rows.map((r) => ({
        id: r.id,
        title: r.title,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  });

  app.get('/api/chats/:id', requireAuth, (req: AuthedRequest, res) => {
    const session = db
      .prepare('SELECT id, title, created_at, updated_at FROM chat_sessions WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.authUser!.id) as
      | { id: string; title: string; created_at: string; updated_at: string }
      | undefined;

    if (!session) {
      res.status(404).json({ error: 'Chat session not found.' });
      return;
    }

    const messages = db
      .prepare('SELECT id, role, content, created_at FROM chat_messages WHERE session_id = ? AND user_id = ? ORDER BY created_at ASC')
      .all(session.id, req.authUser!.id) as Array<{ id: string; role: 'user' | 'assistant'; content: string; created_at: string }>;

    res.json({
      session: {
        id: session.id,
        title: session.title,
        createdAt: session.created_at,
        updatedAt: session.updated_at,
        messages: messages.map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          createdAt: m.created_at,
        })),
      },
    });
  });

  app.delete('/api/chats/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare('DELETE FROM chat_sessions WHERE id = ? AND user_id = ?').run(req.params.id, req.authUser!.id);
    res.json({ ok: true });
  });

  // Saved Content Routes
  app.get('/api/saved', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM saved_items WHERE user_id = ? ORDER BY created_at DESC LIMIT 100')
      .all(req.authUser!.id) as Array<{
      id: string;
      tool_id: string;
      tool_name: string;
      title: string;
      prompt: string;
      content: string;
      created_at: string;
    }>;

    res.json({
      items: rows.map((r) => ({
        id: r.id,
        toolId: r.tool_id,
        toolName: r.tool_name,
        title: r.title,
        prompt: r.prompt,
        content: r.content,
        createdAt: r.created_at,
      })),
    });
  });

  app.post('/api/saved', requireAuth, (req: AuthedRequest, res) => {
    const toolId = typeof req.body?.toolId === 'string' ? req.body.toolId.trim().slice(0, 60) : '';
    const toolName = typeof req.body?.toolName === 'string' ? req.body.toolName.trim().slice(0, 80) : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : 'Saved Output';
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 4000) : '';
    const content = typeof req.body?.content === 'string' ? req.body.content.trim().slice(0, 2_500_000) : '';

    if (!toolId || !content) {
      res.status(400).json({ error: 'Tool ID and content are required.' });
      return;
    }

    if (toolId === 'vault-link') {
      try {
        const parsed = new URL(content);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          res.status(400).json({ error: 'Only http:// or https:// links can be saved.' });
          return;
        }
      } catch {
        res.status(400).json({ error: 'Please provide a valid URL.' });
        return;
      }
    } else if (toolId === 'vault-image') {
      if (!/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(content)) {
        res.status(400).json({ error: 'Only PNG, JPG, WEBP, or GIF images are supported.' });
        return;
      }
    } else if (toolId === 'vault-file') {
      if (!content.startsWith('data:') || /^data:(text\/html|image\/svg\+xml|application\/xhtml\+xml)/i.test(content)) {
        res.status(400).json({ error: 'Unsupported or unsafe file type.' });
        return;
      }
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      'INSERT INTO saved_items (id, user_id, tool_id, tool_name, title, prompt, content, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, req.authUser!.id, toolId, toolName || toolId, title, prompt, content, now);

    res.status(201).json({
      item: { id, toolId, toolName: toolName || toolId, title, prompt, content, createdAt: now },
    });
  });

  app.delete('/api/saved/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare('DELETE FROM saved_items WHERE id = ? AND user_id = ?').run(req.params.id, req.authUser!.id);
    res.json({ ok: true });
  });

  // Usage History Route
  app.get('/api/usage', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM usage_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 100')
      .all(req.authUser!.id) as Array<{
      id: string;
      tool_id: string;
      tool_name: string;
      credits_cost: number;
      status: 'success' | 'error';
      model_used: string;
      created_at: string;
    }>;

    res.json({
      logs: rows.map((r) => ({
        id: r.id,
        toolId: r.tool_id,
        toolName: r.tool_name,
        creditsCost: r.credits_cost,
        status: r.status,
        modelUsed: r.model_used,
        createdAt: r.created_at,
      })),
    });
  });

  // Contact Form Route
  app.post('/api/contact', (req, res) => {
    const ipHash = getClientIpHash(req);
    if (!checkRateLimit(`contact:${ipHash}`, 5, 15 * 60_000)) {
      res.status(429).json({ error: 'Too many messages sent. Please wait before trying again.' });
      return;
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

    if (name.length < 2 || !isValidEmail(email) || subject.length < 2 || message.length < 10) {
      res.status(400).json({ error: 'Please complete all contact form fields accurately.' });
      return;
    }

    db.prepare(
      'INSERT INTO contact_messages (id, name, email, subject, message, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(crypto.randomUUID(), name.slice(0, 100), email, subject.slice(0, 150), message.slice(0, 3000), new Date().toISOString());

    res.status(201).json({ ok: true });
  });

  // Protected Admin Bootstrap & Auth Routes
  app.get('/api/admin/status', (req: AuthedRequest, res) => {
    const envConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    const claimedHash = getConfigValue('admin_passcode_hash');
    res.json({
      envConfigured,
      isClaimed: Boolean(claimedHash),
      isAdmin: req.authUser?.role === 'admin',
      primaryAdminEmail: PRIMARY_ADMIN_EMAIL,
    });
  });

  app.post('/api/admin/claim', requireAuth, (req: AuthedRequest, res) => {
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    if (envPass) {
      res.status(403).json({ error: 'Admin passcode is configured via server environment secrets. Use unlock instead.' });
      return;
    }
    const existingClaim = getConfigValue('admin_passcode_hash');
    if (existingClaim) {
      res.status(409).json({ error: 'Admin passcode has already been claimed. Please enter the passcode to unlock.' });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (passcode.length < 8 || passcode.length > 128) {
      res.status(400).json({ error: 'Admin passcode must be between 8 and 128 characters.' });
      return;
    }

    setConfigValue('admin_passcode_hash', hashPassword(passcode));
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(req.authUser!.id);
    const updated = getUserById(req.authUser!.id)!;
    res.json({ user: sanitizeUser(updated) });
  });

  app.post('/api/admin/unlock', requireAuth, (req: AuthedRequest, res) => {
    const ipHash = getClientIpHash(req);
    if (!checkRateLimit(`admin-unlock:${ipHash}`, 10, 15 * 60_000)) {
      res.status(429).json({ error: 'Too many admin unlock attempts. Please try again later.' });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (!passcode) {
      res.status(400).json({ error: 'Admin passcode is required.' });
      return;
    }

    const envPass = process.env.ADMIN_PASSCODE?.trim();
    let authorized = false;

    if (envPass) {
      const a = Buffer.from(passcode);
      const b = Buffer.from(envPass);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        authorized = true;
      }
    } else {
      const claimedHash = getConfigValue('admin_passcode_hash');
      if (!claimedHash) {
        res.status(400).json({ error: 'No admin passcode has been claimed yet.' });
        return;
      }
      authorized = verifyPassword(passcode, claimedHash);
    }

    if (!authorized) {
      res.status(403).json({ error: 'Incorrect admin passcode.' });
      return;
    }

    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(req.authUser!.id);
    const updated = getUserById(req.authUser!.id)!;
    res.json({ user: sanitizeUser(updated) });
  });

  // Protected Admin Dashboard Endpoints
  app.get('/api/admin/overview', requireAuth, requireAdmin, (_req, res) => {
    const userCountRow = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
    const reqCountRow = db.prepare('SELECT COUNT(*) as cnt FROM usage_logs').get() as { cnt: number };
    const successCountRow = db.prepare("SELECT COUNT(*) as cnt FROM usage_logs WHERE status = 'success'").get() as { cnt: number };
    const creditsSpentRow = db.prepare('SELECT COALESCE(SUM(credits_cost), 0) as total FROM usage_logs').get() as { total: number };
    const guestCountRow = db.prepare('SELECT COUNT(*) as cnt FROM usage_logs WHERE user_id IS NULL').get() as { cnt: number };

    const toolStats = db
      .prepare(
        `SELECT tool_id as toolId, tool_name as toolName, COUNT(*) as requests, COALESCE(SUM(credits_cost), 0) as credits
         FROM usage_logs
         GROUP BY tool_id, tool_name
         ORDER BY requests DESC`
      )
      .all();

    const dailyStats = db
      .prepare(
        `SELECT substr(created_at, 1, 10) as day, COUNT(*) as requests, COALESCE(SUM(credits_cost), 0) as credits
         FROM usage_logs
         GROUP BY substr(created_at, 1, 10)
         ORDER BY day DESC
         LIMIT 14`
      )
      .all();

    const users = db
      .prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT 200')
      .all() as unknown as DbUserRow[];

    const contacts = db
      .prepare('SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 30')
      .all();

    const paymentRows = db
      .prepare(
        `SELECT pr.*, u.name as user_name, u.email as user_email
         FROM payment_requests pr
         JOIN users u ON u.id = pr.user_id
         ORDER BY CASE WHEN pr.status = 'pending' THEN 0 ELSE 1 END, pr.created_at DESC
         LIMIT 100`
      )
      .all() as unknown as DbPaymentRequestRow[];

    const pendingCountRow = db
      .prepare("SELECT COUNT(*) as cnt FROM payment_requests WHERE status = 'pending'")
      .get() as { cnt: number };

    const vpnOrderRows = listAllVpnOrdersAdmin();
    const pendingVpnCountRow = db
      .prepare("SELECT COUNT(*) as cnt FROM vpn_orders WHERE status = 'pending'")
      .get() as { cnt: number };
    const publicSitesCountRow = db
      .prepare('SELECT COUNT(*) as cnt FROM published_sites WHERE is_public = 1')
      .get() as { cnt: number };

    res.json({
      metrics: {
        totalUsers: Number(userCountRow.cnt),
        totalRequests: Number(reqCountRow.cnt),
        successfulRequests: Number(successCountRow.cnt),
        totalCreditsConsumed: Number(creditsSpentRow.total),
        guestRequests: Number(guestCountRow.cnt),
        pendingPaymentsCount: Number(pendingCountRow.cnt),
        pendingVpnCount: Number(pendingVpnCountRow.cnt),
        publicSitesCount: Number(publicSitesCountRow.cnt),
      },
      serviceStatus: {
        geminiTextApi: isGeminiConfigured() ? 'Operational' : 'Missing API Key',
        geminiVideoApi: isPaidVideoEnabled() ? 'Configured' : 'Integration Ready (Requires Paid Key)',
        database: 'Operational (SQLite WAL)',
        firebaseAuth: 'Not Provisioned (Using Local Server Auth)',
      },
      toolStats,
      dailyStats,
      users: users.map(sanitizeUser),
      contacts,
      payments: paymentRows.map(formatPaymentRequest),
      vpnOrders: vpnOrderRows.map(formatVpnOrder),
    });
  });

  app.post('/api/admin/payments/:id/decision', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const requestId = req.params.id;
    const decision = req.body?.decision === 'approve' ? 'approve' : req.body?.decision === 'reject' ? 'reject' : null;
    const adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim().slice(0, 300) : null;

    if (!decision) {
      res.status(400).json({ error: 'Decision must be approve or reject.' });
      return;
    }

    const result =
      decision === 'approve'
        ? approvePaymentRequestAtomic(requestId, adminNote || null)
        : rejectPaymentRequestAtomic(requestId, adminNote || null);

    if (!result.ok) {
      res.status(400).json({ error: result.reason });
      return;
    }

    const targetUser = getUserById(result.request.user_id);
    res.json({
      request: formatPaymentRequest(result.request),
      user: targetUser ? sanitizeUser(targetUser) : null,
    });
  });

  app.post('/api/admin/users/:id/credits', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const targetId = req.params.id;
    const credits = Number(req.body?.credits);
    const mode = req.body?.mode === 'add' ? 'add' : 'set';
    if (!Number.isInteger(credits) || credits < 0 || credits > 10_000_000) {
      res.status(400).json({ error: 'Credits must be an integer between 0 and 10,000,000.' });
      return;
    }
    const result =
      mode === 'add'
        ? db.prepare('UPDATE users SET credits = MIN(10000000, credits + ?) WHERE id = ?').run(credits, targetId)
        : db.prepare('UPDATE users SET credits = ? WHERE id = ?').run(credits, targetId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: sanitizeUser(getUserById(targetId)!) });
  });

  app.post('/api/admin/users/grant-by-email', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const credits = Number(req.body?.credits);
    const mode = req.body?.mode === 'set' ? 'set' : 'add';
    const role = req.body?.role === 'admin' ? 'admin' : req.body?.role === 'user' ? 'user' : null;

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid Gmail / email address.' });
      return;
    }
    if (!Number.isInteger(credits) || credits < 0 || credits > 10_000_000) {
      res.status(400).json({ error: 'Credits must be an integer between 0 and 10,000,000.' });
      return;
    }

    const target = getUserByEmail(email);
    if (!target) {
      res.status(404).json({ error: `No registered account found for ${email}. Ask the user to sign up first.` });
      return;
    }

    if (mode === 'add') {
      db.prepare('UPDATE users SET credits = MIN(10000000, credits + ?) WHERE id = ?').run(credits, target.id);
    } else {
      db.prepare('UPDATE users SET credits = ? WHERE id = ?').run(credits, target.id);
    }

    if (role && target.id !== req.authUser!.id) {
      db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, target.id);
    }

    const updated = getUserById(target.id)!;
    recordUsageLog({
      userId: updated.id,
      guestIpHash: null,
      toolId: 'admin-grant',
      toolName: `Admin Credit Grant (${mode === 'add' ? `+${credits}` : `Set ${credits}`})`,
      creditsCost: mode === 'add' ? -credits : 0,
      status: 'success',
      modelUsed: req.authUser!.email,
    });
    res.json({ user: sanitizeUser(updated) });
  });

  app.post('/api/admin/users/:id/status', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const targetId = req.params.id;
    if (targetId === req.authUser!.id) {
      res.status(400).json({ error: 'You cannot disable your own active admin account.' });
      return;
    }
    const disabled = req.body?.disabled ? 1 : 0;
    const result = db.prepare('UPDATE users SET disabled = ? WHERE id = ?').run(disabled, targetId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: sanitizeUser(getUserById(targetId)!) });
  });

  app.post('/api/admin/users/:id/role', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const targetId = req.params.id;
    if (targetId === req.authUser!.id) {
      res.status(400).json({ error: 'You cannot revoke your own admin role while active.' });
      return;
    }
    const role = req.body?.role === 'admin' ? 'admin' : 'user';
    const result = db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, targetId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: sanitizeUser(getUserById(targetId)!) });
  });

  const onlineUserSockets = new Map<string, Set<WebSocket>>();
  const pushToUser = (userId: string, payload: Record<string, unknown>) => {
    const sockets = onlineUserSockets.get(userId);
    if (!sockets) return;
    const raw = JSON.stringify(payload);
    for (const sock of sockets) {
      if (sock.readyState === sock.OPEN) {
        sock.send(raw);
      }
    }
  };
  const broadcastPresence = (userId: string, online: boolean) => {
    const raw = JSON.stringify({ type: 'presence:update', userId, online });
    for (const sockets of onlineUserSockets.values()) {
      for (const sock of sockets) {
        if (sock.readyState === sock.OPEN) {
          sock.send(raw);
        }
      }
    }
  };

  // Create Website & Create App Builder Endpoint
  app.post('/api/ai/build-project', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!checkRateLimit(`ai:${user.id}`, 12, 60_000)) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
      return;
    }

    const kind = req.body?.kind === 'app' ? 'app' : 'website';
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const template = typeof req.body?.template === 'string' ? req.body.template.trim().slice(0, 80) : 'Modern';
    const language = req.body?.language === 'ur' ? 'ur' : 'en';
    const currentHtml = typeof req.body?.currentHtml === 'string' ? req.body.currentHtml : undefined;
    const refineInstruction =
      typeof req.body?.refineInstruction === 'string' ? req.body.refineInstruction.trim() : undefined;

    const isRefine = Boolean(currentHtml && refineInstruction);
    if (!isRefine && (!prompt || prompt.length > 20_000)) {
      res.status(400).json({ error: 'Please describe what you want to build.' });
      return;
    }
    if (isRefine && refineInstruction!.length > 5_000) {
      res.status(400).json({ error: 'Edit instruction is too long.' });
      return;
    }

    const cost = isRefine ? 3 : 5;
    if (user.credits < cost) {
      res.status(402).json({
        error: `Insufficient credits. This requires ${cost} credits.`,
        creditsRemaining: user.credits,
      });
      return;
    }

    try {
      const built = await generateBuilderHtml({
        kind,
        prompt,
        template,
        language,
        currentHtml,
        refineInstruction,
      });
      deductCreditsAtomic(user.id, cost);
      const updated = getUserById(user.id)!;
      recordUsageLog({
        userId: user.id,
        guestIpHash: null,
        toolId: kind === 'app' ? 'app-builder' : 'website-builder',
        toolName: kind === 'app' ? 'Create App Builder' : 'Create Website Builder',
        creditsCost: cost,
        status: 'success',
        modelUsed: FAST_TEXT_MODEL,
      });
      res.json({
        ...built,
        creditsCharged: cost,
        creditsRemaining: updated.credits,
      });
    } catch (err) {
      recordUsageLog({
        userId: user.id,
        guestIpHash: null,
        toolId: kind === 'app' ? 'app-builder' : 'website-builder',
        toolName: kind === 'app' ? 'Create App Builder' : 'Create Website Builder',
        creditsCost: 0,
        status: 'error',
        modelUsed: FAST_TEXT_MODEL,
      });
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Real User-to-User Directory & Direct Messaging Endpoints
  app.get('/api/social/users', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const rows = listDirectoryUsersFor(user.id, q);
    res.json({
      users: rows.map((u) => ({
        ...u,
        online: onlineUserSockets.has(u.id),
      })),
    });
  });

  app.get('/api/social/messages/:peerId', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const peerId = String(req.params.peerId || '').trim();
    const peer = getUserById(peerId);
    if (!peer || peer.disabled || peer.id === user.id) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    markConversationRead(user.id, peer.id);
    const msgs = getDirectMessagesBetween(user.id, peer.id, 150).map(formatDirectMessage);
    res.json({
      peer: {
        id: peer.id,
        name: peer.name,
        email: peer.email,
        online: onlineUserSockets.has(peer.id),
      },
      messages: msgs,
    });
  });

  app.post('/api/social/messages', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!checkRateLimit(`dm:${user.id}`, 60, 60_000)) {
      res.status(429).json({ error: 'Sending messages too fast. Please wait a moment.' });
      return;
    }
    const recipientId = typeof req.body?.recipientId === 'string' ? req.body.recipientId.trim() : '';
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    if (!recipientId || !content || content.length > 4000) {
      res.status(400).json({ error: 'Please provide a recipient and message (1–4000 characters).' });
      return;
    }
    const recipient = getUserById(recipientId);
    if (!recipient || recipient.disabled || recipient.id === user.id) {
      res.status(404).json({ error: 'Recipient not found.' });
      return;
    }
    const saved = formatDirectMessage(saveDirectMessage({ senderId: user.id, recipientId, content }));
    pushToUser(recipientId, {
      type: 'dm:new',
      message: saved,
      fromUser: { id: user.id, name: user.name, email: user.email },
    });
    pushToUser(user.id, { type: 'dm:new', message: saved });
    res.status(201).json({ message: saved });
  });

  // Auto Video & Multi-Platform Publish Hub Endpoints
  app.get('/api/autopost/posts', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const rows = listScheduledPosts(user.id).map(formatScheduledPost);
    res.json({ posts: rows });
  });

  app.post('/api/autopost/generate', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!checkRateLimit(`ai:${user.id}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
      return;
    }

    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const language = req.body?.language === 'en' ? 'en' : 'ur';
    const rawPlatforms = Array.isArray(req.body?.platforms) ? req.body.platforms : [];
    const allowedPlatforms = ['YouTube', 'Facebook', 'TikTok', 'X', 'Instagram'];
    const platforms = rawPlatforms
      .map((p: unknown) => String(p))
      .filter((p: string) => allowedPlatforms.includes(p));
    const scheduleType =
      req.body?.scheduleType === 'daily' || req.body?.scheduleType === 'weekly' ? req.body.scheduleType : 'once';
    const scheduledFor =
      typeof req.body?.scheduledFor === 'string' && req.body.scheduledFor.trim()
        ? req.body.scheduledFor.trim().slice(0, 64)
        : null;

    if (!topic || topic.length > 5000) {
      res.status(400).json({ error: 'Please enter a video topic or niche.' });
      return;
    }
    if (platforms.length === 0) {
      res.status(400).json({ error: 'Please select at least one platform.' });
      return;
    }

    const cost = 2;
    if (user.credits < cost) {
      res.status(402).json({
        error: `Insufficient credits. Generating a multi-platform post package requires ${cost} credits.`,
        creditsRemaining: user.credits,
      });
      return;
    }

    try {
      const pkg = await generateSocialPostPackage({ topic, platforms, language, scheduleType });
      deductCreditsAtomic(user.id, cost);
      const updated = getUserById(user.id)!;
      const saved = createScheduledPost({
        userId: user.id,
        title: pkg.title,
        topic,
        platforms,
        caption: pkg.caption,
        hashtags: pkg.hashtags,
        videoPrompt: pkg.videoPrompt,
        bestTime: pkg.bestTime,
        scheduleType,
        scheduledFor,
        language,
        status: 'scheduled',
      });
      recordUsageLog({
        userId: user.id,
        guestIpHash: null,
        toolId: 'auto-publisher',
        toolName: 'Auto Video & Post Hub',
        creditsCost: cost,
        status: 'success',
        modelUsed: FAST_TEXT_MODEL,
      });
      res.status(201).json({
        post: formatScheduledPost(saved),
        creditsCharged: cost,
        creditsRemaining: updated.credits,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.patch('/api/autopost/posts/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const status = typeof req.body?.status === 'string' ? req.body.status : '';
    if (!['ready', 'scheduled', 'published'].includes(status)) {
      res.status(400).json({ error: 'Invalid post status.' });
      return;
    }
    const ok = updateScheduledPostStatus(user.id, String(req.params.id || ''), status);
    if (!ok) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    res.json({ ok: true, status });
  });

  app.delete('/api/autopost/posts/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const ok = deleteScheduledPost(user.id, String(req.params.id || ''));
    if (!ok) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // ==========================================
  // Public Websites & Apps Hosting (Sandboxed!)
  // ==========================================
  app.get('/site/:slug', (req, res) => {
    const slug = String(req.params.slug || '')
      .trim()
      .toLowerCase();
    if (!/^[a-z0-9-]{2,80}$/.test(slug)) {
      res.status(404).type('text/plain').send('Site not found.');
      return;
    }
    const site = getPublicSiteBySlug(slug, true);
    if (!site) {
      res.status(404).type('text/plain').send('This published website or app was not found or has been removed.');
      return;
    }
    // Critical security isolation: render published user HTML inside an opaque sandboxed origin
    // so generated scripts cannot access main app cookies, storage, or authenticated APIs.
    res.setHeader(
      'Content-Security-Policy',
      "sandbox allow-scripts allow-forms allow-popups allow-modals; default-src * data: blob: 'unsafe-inline' 'unsafe-eval';"
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.status(200).type('text/html; charset=utf-8').send(site.html);
  });

  app.get('/api/sites/public', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 100) : '';
    const kind = typeof req.query.kind === 'string' ? req.query.kind : 'all';
    const category = typeof req.query.category === 'string' ? req.query.category.slice(0, 60) : 'All';
    const rows = listPublicSites({ q, kind, category });
    res.json({ sites: rows.map(formatPublishedSiteSummary) });
  });

  app.get('/api/sites/public/:slug/raw', (req, res) => {
    const slug = String(req.params.slug || '')
      .trim()
      .toLowerCase();
    if (!/^[a-z0-9-]{2,80}$/.test(slug)) {
      res.status(404).json({ error: 'Site not found.' });
      return;
    }
    const site = getPublicSiteBySlug(slug, true);
    if (!site) {
      res.status(404).json({ error: 'Site not found.' });
      return;
    }
    res.json({
      id: site.id,
      slug: site.slug,
      kind: site.kind === 'app' ? 'app' : 'website',
      title: site.title,
      category: site.category,
      summary: site.summary,
      views: site.views,
      html: site.html,
    });
  });

  app.get('/api/sites/mine', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const rows = listUserPublishedSites(user.id);
    res.json({ sites: rows.map(formatPublishedSiteSummary) });
  });

  app.post('/api/sites/publish', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!checkRateLimit(`publish:${user.id}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many publish requests. Please wait a moment.' });
      return;
    }
    const kind = req.body?.kind === 'app' ? 'app' : 'website';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim().slice(0, 60) : 'General';
    const summary = typeof req.body?.summary === 'string' ? req.body.summary.trim().slice(0, 400) : '';
    const html = typeof req.body?.html === 'string' ? req.body.html : '';
    const existingId = typeof req.body?.existingId === 'string' ? req.body.existingId.trim() : undefined;

    if (!title) {
      res.status(400).json({ error: 'Please provide a title for your published site or app.' });
      return;
    }
    if (!html || html.length < 20 || html.length > 250_000) {
      res.status(400).json({ error: 'HTML content is missing or exceeds the 250 KB limit.' });
      return;
    }

    const row = publishSite({
      userId: user.id,
      kind,
      title,
      category: category || 'General',
      summary,
      html,
      existingId,
    });
    res.status(201).json({
      site: formatPublishedSiteSummary({ ...row, author_name: user.name }),
      publicPath: `/site/${row.slug}`,
    });
  });

  app.delete('/api/sites/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const ok = deletePublishedSite(user.id, String(req.params.id || ''), user.role === 'admin');
    if (!ok) {
      res.status(404).json({ error: 'Published site not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // ==========================================
  // VPN Subscription Orders (JazzCash / Easypaisa)
  // ==========================================
  app.get('/api/vpn/plans', (_req, res) => {
    res.json({ plans: VPN_PLANS, accounts: PAYMENT_ACCOUNTS });
  });

  app.get('/api/vpn/orders/mine', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const rows = listUserVpnOrders(user.id);
    res.json({ orders: rows.map(formatVpnOrder) });
  });

  app.post('/api/vpn/orders', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!checkRateLimit(`vpn:${user.id}`, 10, 60_000)) {
      res.status(429).json({ error: 'Too many VPN order submissions. Please wait a minute.' });
      return;
    }
    const planId = typeof req.body?.planId === 'string' ? req.body.planId.trim() : '';
    const method = req.body?.method === 'easypaisa' ? 'easypaisa' : req.body?.method === 'jazzcash' ? 'jazzcash' : null;
    const preferredRegion =
      typeof req.body?.preferredRegion === 'string' ? req.body.preferredRegion.trim().slice(0, 120) : 'Singapore';
    const senderNumber = typeof req.body?.senderNumber === 'string' ? req.body.senderNumber.trim() : '';
    const transactionId = typeof req.body?.transactionId === 'string' ? req.body.transactionId.trim() : '';

    // Server-side authoritative pricing lookup (prevents client price tampering)
    const plan = VPN_PLANS.find((p) => p.id === planId);
    if (!plan) {
      res.status(400).json({ error: 'Invalid VPN plan selected.' });
      return;
    }
    if (!method) {
      res.status(400).json({ error: 'Please select JazzCash or Easypaisa.' });
      return;
    }
    const account = PAYMENT_ACCOUNTS.find((a) => a.id === method);
    if (!account) {
      res.status(400).json({ error: 'Payment account not configured.' });
      return;
    }
    if (!/^[0-9+\-\s]{10,16}$/.test(senderNumber)) {
      res.status(400).json({ error: 'Please enter a valid sender mobile number (e.g. 03001234567).' });
      return;
    }
    if (transactionId.length < 4 || transactionId.length > 64) {
      res.status(400).json({ error: 'Please enter a valid Transaction ID (TID).' });
      return;
    }

    const dup = db
      .prepare("SELECT id FROM vpn_orders WHERE LOWER(transaction_id) = LOWER(?) AND status != 'rejected' LIMIT 1")
      .get(transactionId);
    if (dup) {
      res.status(409).json({ error: 'This Transaction ID (TID) has already been submitted for a VPN order.' });
      return;
    }

    const created = createVpnOrder({
      userId: user.id,
      planId: plan.id,
      planName: plan.nameEn,
      durationDays: plan.durationDays,
      amountPkr: plan.pricePkr,
      preferredRegion: preferredRegion || 'Singapore',
      method,
      accountTitle: account.accountTitle,
      accountNumber: account.accountNumber,
      senderNumber,
      transactionId,
    });

    res.status(201).json({ order: formatVpnOrder(created) });
  });

  app.post('/api/admin/vpn/:id/decision', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const orderId = String(req.params.id || '').trim();
    const decision = req.body?.decision === 'approve' ? 'approve' : req.body?.decision === 'reject' ? 'reject' : null;
    if (!decision) {
      res.status(400).json({ error: 'Decision must be approve or reject.' });
      return;
    }
    const assignedRegion =
      typeof req.body?.assignedRegion === 'string' ? req.body.assignedRegion.trim().slice(0, 80) : null;
    const activationKey =
      typeof req.body?.activationKey === 'string' ? req.body.activationKey.trim().slice(0, 4000) : null;
    const adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim().slice(0, 300) : null;

    const updated = decideVpnOrder({ orderId, decision, assignedRegion, activationKey, adminNote });
    if (!updated) {
      res.status(404).json({ error: 'VPN order not found.' });
      return;
    }
    res.json({ order: formatVpnOrder(updated) });
  });

  // ==========================================
  // Social Media Growth Services (JazzCash / Easypaisa, Admin Verified)
  // ==========================================
  app.get('/api/social-services/catalog', (_req, res) => {
    res.json({ services: SOCIAL_SERVICES_CATALOG, accounts: PAYMENT_ACCOUNTS });
  });

  app.get('/api/social-services/orders/mine', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const rows = listUserSocialOrders(user.id);
    res.json({ orders: rows.map(formatSocialOrder) });
  });

  app.post('/api/social-services/orders', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!checkRateLimit(`social_order:${user.id}`, 12, 60_000)) {
      res.status(429).json({ error: 'Too many order submissions. Please wait a minute.' });
      return;
    }

    const serviceId = typeof req.body?.serviceId === 'string' ? req.body.serviceId.trim() : '';
    const targetLinkRaw = typeof req.body?.targetLink === 'string' ? req.body.targetLink.trim() : '';
    const quantity = Math.trunc(Number(req.body?.quantity));
    const method =
      req.body?.method === 'easypaisa'
        ? 'easypaisa'
        : req.body?.method === 'jazzcash'
          ? 'jazzcash'
          : null;
    const senderNumber = typeof req.body?.senderNumber === 'string' ? req.body.senderNumber.trim() : '';
    const transactionId = typeof req.body?.transactionId === 'string' ? req.body.transactionId.trim() : '';

    const service = SOCIAL_SERVICES_CATALOG.find((s) => s.id === serviceId);
    if (!service) {
      res.status(400).json({ error: 'Invalid service selected.' });
      return;
    }

    let safeTargetLink = '';
    try {
      const parsed = new URL(targetLinkRaw);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error('Invalid protocol');
      }
      safeTargetLink = parsed.toString().slice(0, 400);
    } catch {
      res.status(400).json({ error: 'Please enter a valid target link starting with https:// or http://' });
      return;
    }

    if (!Number.isFinite(quantity) || quantity < service.minQty || quantity > service.maxQty) {
      res.status(400).json({
        error: `Quantity must be between ${service.minQty.toLocaleString()} and ${service.maxQty.toLocaleString()}.`,
      });
      return;
    }

    if (!method) {
      res.status(400).json({ error: 'Please select JazzCash or Easypaisa.' });
      return;
    }
    const account = PAYMENT_ACCOUNTS.find((a) => a.id === method);
    if (!account) {
      res.status(400).json({ error: 'Payment account not configured.' });
      return;
    }
    if (!/^[0-9+\-\s]{10,16}$/.test(senderNumber)) {
      res.status(400).json({ error: 'Please enter a valid sender mobile number (e.g. 03001234567).' });
      return;
    }
    if (transactionId.length < 4 || transactionId.length > 64) {
      res.status(400).json({ error: 'Please enter a valid Transaction ID (TID).' });
      return;
    }

    const dup = db
      .prepare("SELECT id FROM social_orders WHERE LOWER(transaction_id) = LOWER(?) AND status != 'rejected' LIMIT 1")
      .get(transactionId);
    if (dup) {
      res.status(409).json({ error: 'This Transaction ID (TID) has already been used for an active order.' });
      return;
    }

    // Authoritative server-side PKR calculation (never trust client price)
    const amountPkr = Math.max(50, Math.round((service.pricePer1kPkr * quantity) / 1000));

    const created = createSocialOrder({
      userId: user.id,
      serviceId: service.id,
      platform: service.platform,
      serviceName: service.nameEn,
      targetLink: safeTargetLink,
      quantity,
      amountPkr,
      method,
      accountTitle: account.accountTitle,
      accountNumber: account.accountNumber,
      senderNumber,
      transactionId,
    });

    res.status(201).json({ order: formatSocialOrder(created) });
  });

  app.get('/api/admin/social-orders', requireAuth, requireAdmin, (_req: AuthedRequest, res) => {
    const rows = listAllSocialOrdersAdmin();
    res.json({ orders: rows.map(formatSocialOrder) });
  });

  app.post('/api/admin/social-orders/:id/update', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const orderId = String(req.params.id || '').trim();
    const rawStatus = req.body?.status;
    const status =
      rawStatus === 'pending' ||
      rawStatus === 'in_progress' ||
      rawStatus === 'completed' ||
      rawStatus === 'rejected'
        ? rawStatus
        : null;
    if (!status) {
      res.status(400).json({ error: 'Invalid status value.' });
      return;
    }
    const deliveredCount =
      typeof req.body?.deliveredCount === 'number' && Number.isFinite(req.body.deliveredCount)
        ? Math.trunc(req.body.deliveredCount)
        : undefined;
    const adminNote =
      typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim().slice(0, 300) : undefined;

    const updated = updateSocialOrderAdmin({ orderId, status, deliveredCount, adminNote });
    if (!updated) {
      res.status(404).json({ error: 'Social service order not found.' });
      return;
    }
    res.json({ order: formatSocialOrder(updated) });
  });

  // ==========================================
  // Buy & Sell Marketplace (Peer-to-Peer Listings & Orders)
  // ==========================================
  const ALLOWED_MP_CATEGORIES = new Set(MARKETPLACE_CATEGORIES.map((c) => c.id));
  const ALLOWED_MP_CONDITIONS = new Set(MARKETPLACE_CONDITIONS.map((c) => c.id));
  const ALLOWED_MP_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;

  function sanitizeMarketplaceImages(raw: unknown): string[] {
    if (!Array.isArray(raw)) return [];
    const out: string[] = [];
    for (const item of raw.slice(0, 4)) {
      if (typeof item !== 'string') continue;
      const trimmed = item.trim();
      // Strict raster-only data URL allowlist (blocks SVG/HTML/JS XSS) & 1.2MB cap per image
      if (trimmed.length <= 1_200_000 && ALLOWED_MP_IMAGE_RE.test(trimmed)) {
        out.push(trimmed);
      }
    }
    return out;
  }

  function sanitizePhoneText(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    return raw.trim().replace(/[^0-9+\-\s()]/g, '').slice(0, 20);
  }

  app.get('/api/marketplace/listings', (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : 'all';
    const city = typeof req.query.city === 'string' ? req.query.city.trim().slice(0, 60) : 'all';
    const condition = typeof req.query.condition === 'string' ? req.query.condition.trim() : 'all';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort.trim() : 'newest';

    const rows = listMarketplaceListings({ category, city, condition, q, sort });
    res.json({ listings: rows.map(formatMarketplaceListing) });
  });

  app.get('/api/marketplace/listings/:id', (req, res) => {
    const id = String(req.params.id || '').trim();
    const row = getMarketplaceListingById(id);
    if (!row || row.status === 'hidden') {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }
    incrementMarketplaceListingViews(id);
    res.json({ listing: formatMarketplaceListing({ ...row, views_count: Number(row.views_count || 0) + 1 }) });
  });

  app.get('/api/marketplace/mine', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const listings = listUserMarketplaceListings(user.id).map(formatMarketplaceListing);
    const purchases = listBuyerMarketplaceOrders(user.id).map(formatMarketplaceOrder);
    const sales = listSellerMarketplaceOrders(user.id).map(formatMarketplaceOrder);
    res.json({ listings, purchases, sales });
  });

  app.post('/api/marketplace/listings', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!checkRateLimit(`mp_listing:${user.id}`, 12, 60_000)) {
      res.status(429).json({ error: 'Too many listings submitted. Please wait a minute.' });
      return;
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 100) : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 2000) : '';
    const categoryRaw = typeof req.body?.category === 'string' ? req.body.category.trim() : 'other';
    const conditionRaw = typeof req.body?.condition === 'string' ? req.body.condition.trim() : 'good';
    const pricePkr = Math.trunc(Number(req.body?.pricePkr));
    const stock = Math.trunc(Number(req.body?.stock));
    const city = typeof req.body?.city === 'string' ? req.body.city.trim().slice(0, 60) : '';
    const sellerPhone = sanitizePhoneText(req.body?.sellerPhone);
    const paymentAccountTitle =
      typeof req.body?.paymentAccountTitle === 'string' ? req.body.paymentAccountTitle.trim().slice(0, 80) : '';
    const paymentAccountNumber = sanitizePhoneText(req.body?.paymentAccountNumber);

    const rawMethods: unknown[] = Array.isArray(req.body?.acceptedMethods) ? req.body.acceptedMethods : ['cod'];
    const acceptedMethods = rawMethods.filter(
      (m: unknown): m is 'cod' | 'jazzcash' | 'easypaisa' => m === 'cod' || m === 'jazzcash' || m === 'easypaisa'
    );
    const finalMethods: Array<'cod' | 'jazzcash' | 'easypaisa'> =
      acceptedMethods.length > 0 ? Array.from(new Set(acceptedMethods)) : ['cod'];

    if (title.length < 3) {
      res.status(400).json({ error: 'Item title must be at least 3 characters.' });
      return;
    }
    if (description.length < 10) {
      res.status(400).json({ error: 'Please write at least 10 characters describing the item.' });
      return;
    }
    if (!ALLOWED_MP_CATEGORIES.has(categoryRaw as never)) {
      res.status(400).json({ error: 'Invalid category selected.' });
      return;
    }
    if (!ALLOWED_MP_CONDITIONS.has(conditionRaw as never)) {
      res.status(400).json({ error: 'Invalid condition selected.' });
      return;
    }
    if (!Number.isFinite(pricePkr) || pricePkr < 1 || pricePkr > 100_000_000) {
      res.status(400).json({ error: 'Price must be between Rs. 1 and Rs. 100,000,000.' });
      return;
    }
    if (!Number.isFinite(stock) || stock < 1 || stock > 10_000) {
      res.status(400).json({ error: 'Stock quantity must be between 1 and 10,000.' });
      return;
    }
    if (city.length < 2) {
      res.status(400).json({ error: 'Please specify a city or location.' });
      return;
    }
    if (
      (finalMethods.includes('jazzcash') || finalMethods.includes('easypaisa')) &&
      paymentAccountNumber.length < 10
    ) {
      res.status(400).json({
        error: 'Please enter your JazzCash/Easypaisa account number if accepting prepaid orders.',
      });
      return;
    }

    const images = sanitizeMarketplaceImages(req.body?.images);

    const created = createMarketplaceListing({
      sellerId: user.id,
      sellerName: user.name || 'Seller',
      title,
      description,
      category: categoryRaw,
      condition: conditionRaw,
      pricePkr,
      stock,
      city,
      sellerPhone,
      acceptedMethods: finalMethods,
      paymentAccountTitle,
      paymentAccountNumber,
      images,
    });

    res.status(201).json({ listing: formatMarketplaceListing(created) });
  });

  app.patch('/api/marketplace/listings/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const id = String(req.params.id || '').trim();
    const existing = getMarketplaceListingById(id);
    if (!existing) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }
    const isAdmin = user.role === 'admin' || isDesignatedAdminEmail(user.email);
    if (existing.seller_id !== user.id && !isAdmin) {
      res.status(403).json({ error: 'You can only edit your own listings.' });
      return;
    }

    const updates: Parameters<typeof updateMarketplaceListing>[1] = {};
    if (typeof req.body?.title === 'string' && req.body.title.trim().length >= 3) {
      updates.title = req.body.title.trim().slice(0, 100);
    }
    if (typeof req.body?.description === 'string' && req.body.description.trim().length >= 10) {
      updates.description = req.body.description.trim().slice(0, 2000);
    }
    if (req.body?.pricePkr !== undefined) {
      const p = Math.trunc(Number(req.body.pricePkr));
      if (!Number.isFinite(p) || p < 1 || p > 100_000_000) {
        res.status(400).json({ error: 'Invalid price value.' });
        return;
      }
      updates.pricePkr = p;
    }
    if (req.body?.stock !== undefined) {
      const st = Math.trunc(Number(req.body.stock));
      if (!Number.isFinite(st) || st < 0 || st > 10_000) {
        res.status(400).json({ error: 'Invalid stock value.' });
        return;
      }
      updates.stock = st;
    }
    if (typeof req.body?.city === 'string' && req.body.city.trim().length >= 2) {
      updates.city = req.body.city.trim().slice(0, 60);
    }
    if (typeof req.body?.condition === 'string' && ALLOWED_MP_CONDITIONS.has(req.body.condition as never)) {
      updates.condition = req.body.condition;
    }
    if (typeof req.body?.status === 'string') {
      const s = req.body.status;
      if (s === 'active' || s === 'paused' || s === 'sold') {
        if (existing.status === 'hidden' && !isAdmin) {
          res.status(403).json({ error: 'This listing was hidden by admin and cannot be reactivated.' });
          return;
        }
        updates.status = s;
      } else if (s === 'hidden' && isAdmin) {
        updates.status = 'hidden';
      }
    }

    const updated = updateMarketplaceListing(id, updates);
    if (!updated) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }
    res.json({ listing: formatMarketplaceListing(updated) });
  });

  app.delete('/api/marketplace/listings/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const id = String(req.params.id || '').trim();
    const existing = getMarketplaceListingById(id);
    if (!existing) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }
    const isAdmin = user.role === 'admin' || isDesignatedAdminEmail(user.email);
    if (existing.seller_id !== user.id && !isAdmin) {
      res.status(403).json({ error: 'You can only delete your own listings.' });
      return;
    }
    deleteMarketplaceListing(id);
    res.json({ ok: true });
  });

  app.post('/api/marketplace/orders', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!checkRateLimit(`mp_order:${user.id}`, 15, 60_000)) {
      res.status(429).json({ error: 'Too many orders submitted. Please wait a minute.' });
      return;
    }

    const listingId = typeof req.body?.listingId === 'string' ? req.body.listingId.trim() : '';
    const quantity = Math.trunc(Number(req.body?.quantity));
    const buyerName = typeof req.body?.buyerName === 'string' ? req.body.buyerName.trim().slice(0, 80) : '';
    const buyerPhone = sanitizePhoneText(req.body?.buyerPhone);
    const deliveryCity = typeof req.body?.deliveryCity === 'string' ? req.body.deliveryCity.trim().slice(0, 60) : '';
    const deliveryAddress =
      typeof req.body?.deliveryAddress === 'string' ? req.body.deliveryAddress.trim().slice(0, 300) : '';
    const rawMethod = req.body?.paymentMethod;
    const paymentMethod =
      rawMethod === 'jazzcash' || rawMethod === 'easypaisa' || rawMethod === 'cod' ? rawMethod : null;
    const transactionId =
      typeof req.body?.transactionId === 'string' ? req.body.transactionId.trim().slice(0, 64) || null : null;
    const buyerNote =
      typeof req.body?.buyerNote === 'string' ? req.body.buyerNote.trim().slice(0, 300) || null : null;

    if (!listingId) {
      res.status(400).json({ error: 'Invalid item selected.' });
      return;
    }
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > 500) {
      res.status(400).json({ error: 'Quantity must be between 1 and 500.' });
      return;
    }
    if (buyerName.length < 2) {
      res.status(400).json({ error: 'Please enter your full name.' });
      return;
    }
    if (buyerPhone.length < 10) {
      res.status(400).json({ error: 'Please enter a valid contact mobile number.' });
      return;
    }
    if (deliveryCity.length < 2 || deliveryAddress.length < 6) {
      res.status(400).json({ error: 'Please enter your delivery city and complete address.' });
      return;
    }
    if (!paymentMethod) {
      res.status(400).json({ error: 'Please select a valid payment method.' });
      return;
    }
    if (paymentMethod !== 'cod' && (!transactionId || transactionId.length < 4)) {
      res.status(400).json({ error: 'Please enter your JazzCash/Easypaisa Transaction ID (TID).' });
      return;
    }

    const result = createMarketplaceOrderAtomic({
      listingId,
      buyerId: user.id,
      buyerName,
      buyerPhone,
      deliveryCity,
      deliveryAddress,
      quantity,
      paymentMethod,
      transactionId,
      buyerNote,
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ order: formatMarketplaceOrder(result.order) });
  });

  app.post('/api/marketplace/orders/:id/status', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const orderId = String(req.params.id || '').trim();
    const rawStatus = req.body?.status;
    const nextStatus =
      rawStatus === 'confirmed' ||
      rawStatus === 'shipped' ||
      rawStatus === 'delivered' ||
      rawStatus === 'cancelled' ||
      rawStatus === 'pending'
        ? rawStatus
        : null;

    if (!nextStatus) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }

    const existing = getMarketplaceOrderById(orderId);
    if (!existing) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const isAdmin = user.role === 'admin' || isDesignatedAdminEmail(user.email);
    const isSeller = existing.seller_id === user.id;
    const isBuyer = existing.buyer_id === user.id;

    if (!isAdmin && !isSeller && !isBuyer) {
      res.status(403).json({ error: 'Not authorized to update this order.' });
      return;
    }

    if (existing.status === 'cancelled' || existing.status === 'delivered') {
      if (!isAdmin) {
        res.status(400).json({ error: `Cannot change status of a ${existing.status} order.` });
        return;
      }
    }

    // Strict role-specific transitions
    if (!isAdmin && isBuyer && !isSeller) {
      if (!(nextStatus === 'cancelled' && existing.status === 'pending')) {
        res.status(403).json({ error: 'Buyers can only cancel pending orders.' });
        return;
      }
    }

    const updated = updateMarketplaceOrderStatusAtomic({ orderId, nextStatus });
    if (!updated) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.json({ order: formatMarketplaceOrder(updated) });
  });

  app.get('/api/admin/marketplace', requireAuth, requireAdmin, (_req: AuthedRequest, res) => {
    const data = listAllMarketplaceAdmin();
    res.json({
      listings: data.listings.map(formatMarketplaceListing),
      orders: data.orders.map(formatMarketplaceOrder),
    });
  });

  app.post('/api/admin/marketplace/listings/:id/status', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const s = req.body?.status;
    if (s !== 'active' && s !== 'paused' && s !== 'sold' && s !== 'hidden') {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }
    const updated = updateMarketplaceListing(id, { status: s });
    if (!updated) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }
    res.json({ listing: formatMarketplaceListing(updated) });
  });

  // ==================== CREATOR VIDEOS, MONETIZATION (25 REFERRALS) & WATCH-TO-EARN ====================
  const ADMIN_YOUTUBE_CHANNEL_URL = 'https://youtube.com/@tlpmedia-786';
  const ADMIN_YOUTUBE_CHANNEL_ID = 'UCAAOaCodNTPJFkBh21r8eHg';
  const ADMIN_YOUTUBE_CHANNEL_TITLE = 'TLP MEDIA 786';
  const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;

  const extractYouTubeVideoId = (raw: string): string | null => {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return null;
    if (YOUTUBE_ID_RE.test(trimmed)) return trimmed;
    try {
      const normalized = trimmed.startsWith('http://') || trimmed.startsWith('https://')
        ? trimmed
        : `https://${trimmed}`;
      const u = new URL(normalized);
      const host = u.hostname.replace(/^www\./, '').toLowerCase();
      if (host === 'youtu.be') {
        const seg = u.pathname.split('/').filter(Boolean)[0] || '';
        return YOUTUBE_ID_RE.test(seg) ? seg : null;
      }
      if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
        const vParam = u.searchParams.get('v') || '';
        if (YOUTUBE_ID_RE.test(vParam)) return vParam;
        const parts = u.pathname.split('/').filter(Boolean);
        if (parts.length >= 2 && (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live')) {
          return YOUTUBE_ID_RE.test(parts[1]) ? parts[1] : null;
        }
      }
    } catch {
      return null;
    }
    return null;
  };

  const decodeXmlEntities = (str: string): string =>
    str
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
        const code = parseInt(hex, 16);
        return Number.isFinite(code) ? String.fromCodePoint(code) : '';
      })
      .replace(/&#([0-9]+);/g, (_m, dec) => {
        const code = parseInt(dec, 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : '';
      })
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&#39;/g, "'");

  const CREATOR_UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'creator_uploads');
  if (!fs.existsSync(CREATOR_UPLOADS_DIR)) {
    fs.mkdirSync(CREATOR_UPLOADS_DIR, { recursive: true });
  }
  const MAX_CREATOR_VIDEO_BYTES = 40 * 1024 * 1024; // 40 MB
  const SAFE_MEDIA_FILENAME_RE = /^[a-f0-9-]{36}\.(mp4|webm|mov|ogg)$/i;

  const detectVideoFormatFromMagic = (
    buf: Buffer
  ): { ext: 'mp4' | 'webm' | 'mov' | 'ogg'; mime: string } | null => {
    if (buf.length < 12) return null;
    // WebM / Matroska EBML header
    if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
      return { ext: 'webm', mime: 'video/webm' };
    }
    // OGG container
    if (buf[0] === 0x4f && buf[1] === 0x67 && buf[2] === 0x67 && buf[3] === 0x53) {
      return { ext: 'ogg', mime: 'video/ogg' };
    }
    // ISO Base Media (MP4 / QuickTime MOV)
    const boxType = buf.subarray(4, 8).toString('ascii');
    if (boxType === 'ftyp') {
      const brand = buf.subarray(8, 12).toString('ascii');
      if (brand === 'qt  ') {
        return { ext: 'mov', mime: 'video/quicktime' };
      }
      return { ext: 'mp4', mime: 'video/mp4' };
    }
    if (boxType === 'moov' || boxType === 'wide' || boxType === 'mdat') {
      return { ext: 'mov', mime: 'video/quicktime' };
    }
    return null;
  };

  type VideoEngagementSets = {
    likedIds: Set<string>;
    repostedIds: Set<string>;
    savedIds: Set<string>;
  };

  const formatCreatorVideo = (
    row: DbCreatorVideoRow,
    subscribedSet?: Set<string>,
    engagement?: VideoEngagementSets
  ) => {
    const subs = Number(row.creator_subscribers || 0);
    const refs = Number(row.creator_referrals || 0);
    const totalViews = Number(row.creator_total_views || 0);
    const mediaType: 'upload' | 'youtube' = row.media_type === 'upload' ? 'upload' : 'youtube';
    const videoFormat: 'long' | 'short' = row.video_format === 'short' ? 'short' : 'long';
    return {
      id: row.id,
      userId: row.user_id,
      creatorName: row.creator_name,
      creatorSubscribers: subs,
      creatorSubscribed: Boolean(subscribedSet?.has(row.user_id)),
      creatorMonetized:
        refs >= CREATOR_MONETIZATION_REFERRALS &&
        subs >= CREATOR_MONETIZATION_SUBSCRIBERS &&
        totalViews >= CREATOR_MONETIZATION_VIEWS,
      title: row.title,
      description: row.description,
      mediaType,
      videoFormat,
      youtubeVideoId: row.youtube_video_id || '',
      videoUrl: row.video_url,
      thumbnailUrl: row.thumbnail_url || '',
      viewsCount: Number(row.views_count || 0),
      likesCount: Number(row.likes_count || 0),
      commentsCount: Number(row.comments_count || 0),
      repostsCount: Number(row.reposts_count || 0),
      savesCount: Number(row.saves_count || 0),
      likedByMe: Boolean(engagement?.likedIds.has(row.id)),
      repostedByMe: Boolean(engagement?.repostedIds.has(row.id)),
      savedByMe: Boolean(engagement?.savedIds.has(row.id)),
      creditsEarned: Number(row.credits_earned || 0),
      createdAt: row.created_at,
    };
  };

  const formatCreatorLiveSession = (row: DbCreatorLiveSessionRow) => ({
    id: row.id,
    userId: row.user_id,
    creatorName: row.creator_name,
    title: row.title,
    description: row.description,
    format: row.format === 'short' ? 'short' : 'long',
    status: row.status,
    viewersCount: Number(row.viewers_count || 0),
    peakViewers: Number(row.peak_viewers || 0),
    likesCount: Number(row.likes_count || 0),
    giftsCredits: Number(row.gifts_credits || 0),
    thumbnailData: row.thumbnail_data || '',
    startedAt: row.started_at,
    endedAt: row.ended_at,
  });

  const syncYouTubeChannelRss = async (
    channelId = ADMIN_YOUTUBE_CHANNEL_ID
  ): Promise<{ syncedCount: number; error?: string }> => {
    if (!/^UC[a-zA-Z0-9_-]{20,25}$/.test(channelId)) {
      return { syncedCount: 0, error: 'Invalid YouTube channel ID.' };
    }
    const rssUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
    try {
      const resp = await fetch(rssUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HassanAI/1.0)' },
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) {
        return { syncedCount: 0, error: `YouTube feed returned HTTP ${resp.status}.` };
      }
      const xml = await resp.text();
      const channelAuthorMatch = xml.match(/<author>\s*<name>([\s\S]*?)<\/name>/);
      const feedChannelTitle = channelAuthorMatch
        ? decodeXmlEntities(channelAuthorMatch[1]).trim() || ADMIN_YOUTUBE_CHANNEL_TITLE
        : ADMIN_YOUTUBE_CHANNEL_TITLE;

      const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
      let syncedCount = 0;
      for (const entry of entries) {
        const vidMatch = entry.match(/<yt:videoId>([A-Za-z0-9_-]{11})<\/yt:videoId>/);
        const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
        const pubMatch = entry.match(/<published>([\s\S]*?)<\/published>/);
        if (!vidMatch) continue;
        const youtubeVideoId = vidMatch[1];
        const title = titleMatch ? decodeXmlEntities(titleMatch[1]).trim() : 'TLP MEDIA 786 Video';
        const publishedAt = pubMatch ? pubMatch[1].trim() : null;
        upsertWatchEarnVideo({
          youtubeVideoId,
          title,
          channelTitle: feedChannelTitle,
          rewardCredits: WATCH_EARN_REWARD_CREDITS,
          source: 'youtube_rss',
          publishedAt,
        });
        syncedCount += 1;
      }
      return { syncedCount };
    } catch (err) {
      return {
        syncedCount: 0,
        error: err instanceof Error ? err.message : 'Failed to reach YouTube RSS feed.',
      };
    }
  };

  void syncYouTubeChannelRss().catch(() => {});

  const creatorActionRateMap = new Map<string, { count: number; resetAt: number }>();
  const checkCreatorActionRate = (key: string, maxPerMin = 40): boolean => {
    const now = Date.now();
    const cur = creatorActionRateMap.get(key);
    if (!cur || now > cur.resetAt) {
      creatorActionRateMap.set(key, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (cur.count >= maxPerMin) return false;
    cur.count += 1;
    return true;
  };

  app.get('/api/creator/hub', (req: AuthedRequest, res) => {
    const user = req.authUser || null;
    const subscribedSet = user ? getSubscribedCreatorIds(user.id) : new Set<string>();
    const engagement = user ? getUserVideoEngagementSets(user.id) : undefined;
    const videos = listCreatorVideos(60).map((r) => formatCreatorVideo(r, subscribedSet, engagement));
    const watchVideos = listWatchEarnVideos(user?.id || null).map((row) => ({
      id: row.id,
      youtubeVideoId: row.youtube_video_id,
      title: row.title,
      channelTitle: row.channel_title,
      thumbnailUrl: row.thumbnail_url,
      rewardCredits: Number(row.reward_credits || WATCH_EARN_REWARD_CREDITS),
      source: row.source,
      publishedAt: row.published_at,
      claimed: Boolean(row.claimed),
    }));

    let myStats = null;
    if (user) {
      const s = getCreatorStatsForUser(user.id);
      const referralsCount = Number(user.referrals_count || 0);
      myStats = {
        subscribersCount: s.subscribersCount,
        referralsCount,
        referralCode: user.referral_code,
        monetized:
          referralsCount >= CREATOR_MONETIZATION_REFERRALS &&
          s.subscribersCount >= CREATOR_MONETIZATION_SUBSCRIBERS &&
          s.totalViews >= CREATOR_MONETIZATION_VIEWS,
        videosCount: s.videosCount,
        totalViews: s.totalViews,
        totalEarned: s.totalEarned,
      };
    }

    const liveSessions = listActiveCreatorLiveSessions(30).map(formatCreatorLiveSession);

    res.json({
      monetizationTargets: {
        subscribers: CREATOR_MONETIZATION_SUBSCRIBERS,
        referrals: CREATOR_MONETIZATION_REFERRALS,
        views: CREATOR_MONETIZATION_VIEWS,
      },
      watchRewardCredits: WATCH_EARN_REWARD_CREDITS,
      viewRewardCredits: CREATOR_VIEW_REWARD_CREDITS,
      watchMinSeconds: WATCH_EARN_MIN_SECONDS,
      channelUrl: ADMIN_YOUTUBE_CHANNEL_URL,
      channelTitle: ADMIN_YOUTUBE_CHANNEL_TITLE,
      myStats,
      videos,
      liveSessions,
      watchVideos,
    });
  });

  app.get('/api/creator/live', (_req: Request, res: Response) => {
    const liveSessions = listActiveCreatorLiveSessions(30).map(formatCreatorLiveSession);
    res.json({ liveSessions });
  });

  app.get('/api/creator/live/gifts', (_req: Request, res: Response) => {
    res.json({ gifts: LIVE_GIFT_CATALOG });
  });

  app.get('/api/creator/live/:id/messages', (req: Request, res: Response) => {
    const sessionId = String(req.params.id || '').trim();
    if (!sessionId) {
      res.status(400).json({ error: 'Session ID required.' });
      return;
    }
    const messages = listCreatorLiveMessages(sessionId, 80).map((m) => ({
      id: m.id,
      sessionId: m.session_id,
      userId: m.user_id,
      userName: m.user_name,
      body: m.body,
      createdAt: m.created_at,
    }));
    res.json({ messages });
  });

  app.post('/api/creator/:creatorId/subscribe', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const creatorId = String(req.params.creatorId || '').trim();
    if (!creatorId) {
      res.status(400).json({ error: 'Creator ID required.' });
      return;
    }
    if (creatorId === user.id) {
      res.status(400).json({ error: 'You cannot subscribe to your own channel.' });
      return;
    }
    const creator = getUserById(creatorId);
    if (!creator) {
      res.status(404).json({ error: 'Creator not found.' });
      return;
    }
    if (!checkCreatorActionRate(`sub:${user.id}`, 40)) {
      res.status(429).json({ error: 'Too many requests. Please slow down.' });
      return;
    }
    const result = toggleCreatorSubscription(creatorId, user.id);
    res.json({ ok: true, creatorId, ...result });
  });

  app.post('/api/creator/upload', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!checkCreatorActionRate(`upload:${user.id}`, 10)) {
      res.status(429).json({ error: 'Too many uploads. Please wait a minute.' });
      return;
    }
    const rawTitle = String(req.headers['x-video-title'] || '');
    const rawDesc = String(req.headers['x-video-description'] || '');
    const rawFormat = String(req.headers['x-video-format'] || '').toLowerCase();
    const videoFormat: 'long' | 'short' = rawFormat === 'short' ? 'short' : 'long';
    let title = '';
    let description = '';
    try {
      title = decodeURIComponent(rawTitle).trim();
      description = decodeURIComponent(rawDesc).trim();
    } catch {
      res.status(400).json({ error: 'Invalid video title or description encoding.' });
      return;
    }
    if (title.length < 3 || title.length > 140) {
      res.status(400).json({ error: 'Video title must be between 3 and 140 characters.' });
      return;
    }
    const declaredLength = Number(req.headers['content-length'] || 0);
    if (declaredLength > MAX_CREATOR_VIDEO_BYTES) {
      res.status(413).json({ error: 'Video file is too large. Maximum allowed size is 40 MB.' });
      return;
    }

    const tempPath = path.join(CREATOR_UPLOADS_DIR, `tmp-${crypto.randomUUID()}`);
    const writeStream = fs.createWriteStream(tempPath);
    let totalBytes = 0;
    let aborted = false;
    const headerChunks: Buffer[] = [];
    let headerLen = 0;

    const cleanupTemp = () => {
      try {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
      } catch {
        // ignore
      }
    };

    const fail = (status: number, message: string) => {
      if (aborted) return;
      aborted = true;
      writeStream.destroy();
      cleanupTemp();
      if (!res.headersSent) {
        res.status(status).json({ error: message });
      }
    };

    req.on('data', (chunk: Buffer) => {
      if (aborted) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_CREATOR_VIDEO_BYTES) {
        fail(413, 'Video file exceeds the 40 MB upload limit.');
        req.destroy();
        return;
      }
      if (headerLen < 32) {
        const slice = chunk.subarray(0, 32 - headerLen);
        headerChunks.push(slice);
        headerLen += slice.length;
      }
      writeStream.write(chunk);
    });

    req.on('error', () => {
      fail(400, 'Video upload interrupted.');
    });

    req.on('end', () => {
      if (aborted) return;
      writeStream.end(() => {
        if (aborted) return;
        if (totalBytes < 1024) {
          fail(400, 'Uploaded video file is empty or too small.');
          return;
        }
        const magic = Buffer.concat(headerChunks);
        const detected = detectVideoFormatFromMagic(magic);
        if (!detected) {
          fail(400, 'Unsupported video format. Please upload MP4, WebM, MOV, or OGG video.');
          return;
        }
        const finalFilename = `${crypto.randomUUID()}.${detected.ext}`;
        const finalPath = path.join(CREATOR_UPLOADS_DIR, finalFilename);
        try {
          fs.renameSync(tempPath, finalPath);
        } catch {
          fail(500, 'Failed to save uploaded video.');
          return;
        }
        const created = createCreatorVideo({
          userId: user.id,
          creatorName: user.name || 'Creator',
          title,
          description: description.slice(0, 600),
          mediaType: 'upload',
          videoFormat,
          videoFilename: finalFilename,
          youtubeVideoId: '',
          videoUrl: `/api/creator/media/${finalFilename}`,
          thumbnailUrl: '',
        });
        res.status(201).json({ video: formatCreatorVideo(created) });
      });
    });
  });

  app.get('/api/creator/media/:filename', (req: Request, res: Response) => {
    const filename = String(req.params.filename || '').trim();
    if (!SAFE_MEDIA_FILENAME_RE.test(filename)) {
      res.status(400).json({ error: 'Invalid media filename.' });
      return;
    }
    const filePath = path.resolve(CREATOR_UPLOADS_DIR, filename);
    if (!filePath.startsWith(CREATOR_UPLOADS_DIR + path.sep) || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Video file not found.' });
      return;
    }
    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const ext = path.extname(filename).toLowerCase();
    const mimeMap: Record<string, string> = {
      '.mp4': 'video/mp4',
      '.webm': 'video/webm',
      '.mov': 'video/quicktime',
      '.ogg': 'video/ogg',
    };
    const contentType = mimeMap[ext] || 'application/octet-stream';
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Accept-Ranges', 'bytes');

    const wantsDownload = req.query.download === '1' || req.query.download === 'true';
    if (wantsDownload) {
      const rawName = String(req.query.name || '').trim();
      const safeBase = rawName
        .replace(/[^a-zA-Z0-9._\-\s]/g, '')
        .replace(/\s+/g, '_')
        .slice(0, 60);
      const downloadName = safeBase ? (safeBase.toLowerCase().endsWith(ext) ? safeBase : `${safeBase}${ext}`) : filename;
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
    }

    const rangeHeader = req.headers.range;
    if (rangeHeader) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
      if (!m) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }
      const start = m[1] ? parseInt(m[1], 10) : 0;
      const end = m[2] ? Math.min(fileSize - 1, parseInt(m[2], 10)) : fileSize - 1;
      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= fileSize) {
        res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
        return;
      }
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Content-Length': end - start + 1,
        'Content-Type': contentType,
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
    } else {
      res.writeHead(200, {
        'Content-Length': fileSize,
        'Content-Type': contentType,
      });
      fs.createReadStream(filePath).pipe(res);
    }
  });

  app.post('/api/creator/videos', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!checkCreatorActionRate(`post:${user.id}`, 12)) {
      res.status(429).json({ error: 'Too many video submissions. Please wait a minute.' });
      return;
    }
    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();
    const rawUrl = String(req.body?.videoUrl || '').trim();
    if (title.length < 3 || title.length > 140) {
      res.status(400).json({ error: 'Video title must be between 3 and 140 characters.' });
      return;
    }
    const youtubeVideoId = extractYouTubeVideoId(rawUrl);
    if (!youtubeVideoId) {
      res.status(400).json({
        error: 'Please enter a valid YouTube or YouTube Shorts video URL (or 11-character video ID).',
      });
      return;
    }
    const cleanUrl = `https://www.youtube.com/watch?v=${youtubeVideoId}`;
    const rawFormat = String(req.body?.videoFormat || '').toLowerCase();
    const isShortUrl = /youtube\.com\/shorts\//i.test(rawUrl);
    const videoFormat: 'long' | 'short' = rawFormat === 'short' || isShortUrl ? 'short' : 'long';
    const created = createCreatorVideo({
      userId: user.id,
      creatorName: user.name || 'Creator',
      title,
      description: description.slice(0, 600),
      mediaType: 'youtube',
      videoFormat,
      youtubeVideoId,
      videoUrl: cleanUrl,
    });
    res.status(201).json({ video: formatCreatorVideo(created) });
  });

  app.delete('/api/creator/videos/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const id = String(req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ error: 'Video ID required.' });
      return;
    }
    const existing = getCreatorVideoById(id);
    const ok = deleteCreatorVideo(id, user.id, user.role === 'admin');
    if (!ok) {
      res.status(404).json({ error: 'Video not found or you do not have permission to delete it.' });
      return;
    }
    if (existing?.video_filename && SAFE_MEDIA_FILENAME_RE.test(existing.video_filename)) {
      const target = path.resolve(CREATOR_UPLOADS_DIR, existing.video_filename);
      if (target.startsWith(CREATOR_UPLOADS_DIR + path.sep)) {
        try {
          if (fs.existsSync(target)) fs.unlinkSync(target);
        } catch {
          // ignore cleanup failure
        }
      }
    }
    res.json({ ok: true });
  });

  app.post('/api/creator/videos/:id/view', (req: AuthedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const user = req.authUser || null;
    const ipHash = getClientIpHash(req);
    const viewerKey = user ? `u:${user.id}` : `ip:${ipHash}`;
    if (!checkCreatorActionRate(`view:${viewerKey}`, 60)) {
      res.status(429).json({ error: 'Too many view requests.' });
      return;
    }
    const result = recordCreatorVideoViewAtomic({
      videoId: id,
      viewerKey,
      viewerUserId: user?.id || null,
    });
    if (!result.video) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    if (result.creatorCredited) {
      recordUsageLog({
        userId: result.video.user_id,
        guestIpHash: null,
        toolId: 'creator-hub',
        toolName: 'Creator Monetized View',
        creditsCost: -CREATOR_VIEW_REWARD_CREDITS,
        status: 'success',
        modelUsed: 'creator-monetization',
      });
    }
    const subscribedSet = user ? getSubscribedCreatorIds(user.id) : new Set<string>();
    const engagement = user ? getUserVideoEngagementSets(user.id) : undefined;
    res.json({
      counted: result.counted,
      creatorCredited: result.creatorCredited,
      video: formatCreatorVideo(result.video, subscribedSet, engagement),
    });
  });

  app.post('/api/creator/videos/:id/like', requireAuth, (req: AuthedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const user = req.authUser!;
    if (!checkCreatorActionRate(`like:${user.id}`, 60)) {
      res.status(429).json({ error: 'Slow down a bit before liking again.' });
      return;
    }
    if (!getCreatorVideoById(id)) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    const result = toggleCreatorVideoLike(id, user.id);
    if (!result.video) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    const subscribedSet = getSubscribedCreatorIds(user.id);
    const engagement = getUserVideoEngagementSets(user.id);
    res.json({ liked: result.liked, video: formatCreatorVideo(result.video, subscribedSet, engagement) });
  });

  app.post('/api/creator/videos/:id/repost', requireAuth, (req: AuthedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const user = req.authUser!;
    if (!checkCreatorActionRate(`repost:${user.id}`, 40)) {
      res.status(429).json({ error: 'Too many repost actions. Please slow down.' });
      return;
    }
    if (!getCreatorVideoById(id)) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    const result = toggleCreatorVideoRepost(id, user.id);
    if (!result.video) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    const subscribedSet = getSubscribedCreatorIds(user.id);
    const engagement = getUserVideoEngagementSets(user.id);
    res.json({ reposted: result.reposted, video: formatCreatorVideo(result.video, subscribedSet, engagement) });
  });

  app.post('/api/creator/videos/:id/save', requireAuth, (req: AuthedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const user = req.authUser!;
    if (!checkCreatorActionRate(`save:${user.id}`, 40)) {
      res.status(429).json({ error: 'Too many save actions. Please slow down.' });
      return;
    }
    if (!getCreatorVideoById(id)) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    const result = toggleCreatorVideoSave(id, user.id);
    if (!result.video) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    const subscribedSet = getSubscribedCreatorIds(user.id);
    const engagement = getUserVideoEngagementSets(user.id);
    res.json({ saved: result.saved, video: formatCreatorVideo(result.video, subscribedSet, engagement) });
  });

  app.get('/api/creator/videos/:id/comments', (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    const comments = listCreatorVideoComments(id, 100).map((c) => ({
      id: c.id,
      videoId: c.video_id,
      userId: c.user_id,
      userName: c.user_name,
      body: c.body,
      createdAt: c.created_at,
    }));
    res.json({ comments });
  });

  app.post('/api/creator/videos/:id/comments', requireAuth, (req: AuthedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const user = req.authUser!;
    if (!checkCreatorActionRate(`comment:${user.id}`, 20)) {
      res.status(429).json({ error: 'Too many comments. Please wait a moment.' });
      return;
    }
    if (!getCreatorVideoById(id)) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    const body = String(req.body?.body || '').trim();
    if (body.length < 1 || body.length > 500) {
      res.status(400).json({ error: 'Comment must be between 1 and 500 characters.' });
      return;
    }
    const created = createCreatorVideoComment({
      videoId: id,
      userId: user.id,
      userName: user.name || 'User',
      body,
    });
    const subscribedSet = getSubscribedCreatorIds(user.id);
    const engagement = getUserVideoEngagementSets(user.id);
    const updatedVideo = getCreatorVideoById(id)!;
    res.status(201).json({
      comment: {
        id: created.id,
        videoId: created.video_id,
        userId: created.user_id,
        userName: created.user_name,
        body: created.body,
        createdAt: created.created_at,
      },
      video: formatCreatorVideo(updatedVideo, subscribedSet, engagement),
    });
  });

  app.delete('/api/creator/comments/:commentId', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const commentId = String(req.params.commentId || '').trim();
    const ok = deleteCreatorVideoComment(commentId, user.id, user.role === 'admin');
    if (!ok) {
      res.status(404).json({ error: 'Comment not found or not authorized.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/creator/watch/:id/start', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const id = String(req.params.id || '').trim();
    const result = startWatchEarnSession(user.id, id);
    if (!result.ok) {
      res.status(404).json({ error: 'Watch video not found.' });
      return;
    }
    res.json({
      ok: true,
      alreadyClaimed: Boolean(result.alreadyClaimed),
      startedAtMs: result.startedAtMs || Date.now(),
      minSeconds: WATCH_EARN_MIN_SECONDS,
    });
  });

  app.post('/api/creator/watch/:id/claim', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const id = String(req.params.id || '').trim();
    if (!checkCreatorActionRate(`claim:${user.id}`, 20)) {
      res.status(429).json({ error: 'Too many reward claims. Please slow down.' });
      return;
    }
    const result = claimWatchEarnRewardAtomic(user.id, id);
    if (!result.ok) {
      const status = result.code === 'not_found' ? 404 : result.code === 'already_claimed' ? 409 : 400;
      res.status(status).json({ error: result.error, code: result.code, remainingSec: result.remainingSec });
      return;
    }
    recordUsageLog({
      userId: user.id,
      guestIpHash: null,
      toolId: 'creator-hub',
      toolName: 'Watch & Earn YouTube Reward',
      creditsCost: -result.creditsAwarded,
      status: 'success',
      modelUsed: 'watch-earn',
    });
    res.json({
      ok: true,
      creditsAwarded: result.creditsAwarded,
      creditsRemaining: result.creditsRemaining,
    });
  });

  app.get('/api/ads/status', (req: AuthedRequest, res) => {
    const status = getAdEarnStatus(req.authUser?.id ?? null);
    res.json({ ok: true, ...status });
  });

  app.post('/api/ads/watch/start', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!checkCreatorActionRate(`adstart:${user.id}`, 30)) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
      return;
    }
    const result = startAdEarnSession(user.id);
    if (!result.ok) {
      res.status(429).json({ error: result.error, code: result.code });
      return;
    }
    res.json(result);
  });

  app.post('/api/ads/watch/claim', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!checkCreatorActionRate(`adclaim:${user.id}`, 25)) {
      res.status(429).json({ error: 'Too many reward claims. Please slow down.' });
      return;
    }
    const sessionToken = String(req.body?.sessionToken || '').trim();
    const result = claimAdEarnRewardAtomic(user.id, sessionToken);
    if (!result.ok) {
      const status = result.code === 'daily_limit' ? 429 : 400;
      res.status(status).json({ error: result.error, code: result.code, remainingSec: result.remainingSec });
      return;
    }
    recordUsageLog({
      userId: user.id,
      guestIpHash: null,
      toolId: 'watch-earn',
      toolName: 'Watch Ads & Earn Reward',
      creditsCost: -result.creditsAwarded,
      status: 'success',
      modelUsed: 'watch-ads',
    });
    res.json({
      ok: true,
      creditsAwarded: result.creditsAwarded,
      creditsRemaining: result.creditsRemaining,
      watchedToday: result.watchedToday,
      remainingToday: result.remainingToday,
    });
  });

  app.post('/api/admin/watch-videos/sync', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    const customChannelId = String(req.body?.channelId || '').trim() || ADMIN_YOUTUBE_CHANNEL_ID;
    const syncRes = await syncYouTubeChannelRss(customChannelId);
    if (syncRes.error && syncRes.syncedCount === 0) {
      res.status(502).json({ error: syncRes.error });
      return;
    }
    res.json({ ok: true, syncedCount: syncRes.syncedCount });
  });

  app.post('/api/admin/watch-videos', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const rawUrl = String(req.body?.videoUrl || '').trim();
    const title = String(req.body?.title || '').trim() || 'TLP MEDIA 786 Video';
    const rewardCreditsRaw = Number(req.body?.rewardCredits);
    const rewardCredits = Number.isFinite(rewardCreditsRaw)
      ? Math.max(1, Math.min(20, Math.round(rewardCreditsRaw)))
      : WATCH_EARN_REWARD_CREDITS;
    const youtubeVideoId = extractYouTubeVideoId(rawUrl);
    if (!youtubeVideoId) {
      res.status(400).json({ error: 'Invalid YouTube video URL or 11-character ID.' });
      return;
    }
    upsertWatchEarnVideo({
      youtubeVideoId,
      title: title.slice(0, 180),
      channelTitle: ADMIN_YOUTUBE_CHANNEL_TITLE,
      rewardCredits,
      source: 'admin',
      publishedAt: new Date().toISOString(),
    });
    res.status(201).json({ ok: true, youtubeVideoId, rewardCredits });
  });

  app.delete('/api/admin/watch-videos/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const id = String(req.params.id || '').trim();
    const ok = deleteWatchEarnVideo(id);
    if (!ok) {
      res.status(404).json({ error: 'Watch video not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // ==================== GAMES REAL ACCOUNT BALANCE LEDGER ====================
  const ALLOWED_GAME_IDS = new Set([
    'hassanking',
    'subway',
    'carrace',
    'cricket',
    'penalty',
    'fruitslice',
    '788star',
    'rocket',
    'wheel',
    'mines',
    'brick',
    'space',
    'mole',
    'color',
    'snake',
    'tictactoe',
    '2048',
    'memory',
    'skybird',
    'chess',
    'checkers',
    'ludo',
    'pool',
    'carrom',
    'tetris',
    'minesweeper',
    'airhockey',
    'snakesladders',
    'connect4',
    'reversi',
    'wordguess',
    'match3',
    'simon',
  ]);

  const gameRateMap = new Map<string, { count: number; resetAt: number }>();
  const checkGameRate = (userId: string): boolean => {
    const now = Date.now();
    const cur = gameRateMap.get(userId);
    if (!cur || now > cur.resetAt) {
      gameRateMap.set(userId, { count: 1, resetAt: now + 10_000 });
      return true;
    }
    if (cur.count >= 25) return false;
    cur.count += 1;
    return true;
  };

  app.get('/api/games/ledger', requireAuth, (req: AuthedRequest, res) => {
    res.json(getGameLedgerSummary(req.authUser!.id, 25));
  });

  app.post('/api/games/settle', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    if (!checkGameRate(userId)) {
      res.status(429).json({ error: 'Too many game requests. Slow down slightly.' });
      return;
    }
    const gameId = String(req.body?.gameId || '').trim().toLowerCase();
    const kindRaw = String(req.body?.kind || '').trim().toLowerCase();
    const delta = Math.trunc(Number(req.body?.delta));
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 120) : '';

    if (!ALLOWED_GAME_IDS.has(gameId)) {
      res.status(400).json({ error: 'Unknown game.' });
      return;
    }
    const validKinds = new Set(['win', 'loss', 'stake', 'refund', 'reward']);
    const kind = (validKinds.has(kindRaw) ? kindRaw : delta >= 0 ? 'win' : 'loss') as
      | 'win'
      | 'loss'
      | 'stake'
      | 'refund'
      | 'reward';
    if (!Number.isFinite(delta) || Math.abs(delta) > 500) {
      res.status(400).json({ error: 'Delta must be an integer between -500 and 500.' });
      return;
    }

    const result = applyGameCreditDeltaAtomic({
      userId,
      gameId,
      kind,
      delta,
      note,
      enforceDailyCap: delta > 0,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error, creditsRemaining: result.creditsRemaining });
      return;
    }
    res.json({
      appliedDelta: result.appliedDelta,
      creditsRemaining: result.creditsRemaining,
      dailyNet: result.dailyNet,
      capped: result.capped,
    });
  });

  // Server-rolled outcomes for 788 Star Arcade (non-withdrawable app credits)
  const STAR788_MULTS = [10, 6, 5, 4, 3, 2];
  app.post('/api/games/788-spin', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    if (!checkGameRate(userId)) {
      res.status(429).json({ error: 'Too many spins. Wait a moment.' });
      return;
    }
    const allowedBets = new Set([10, 25, 50, 100]);
    const bet = Math.trunc(Number(req.body?.bet));
    if (!allowedBets.has(bet)) {
      res.status(400).json({ error: 'Stake must be 10, 25, 50, or 100 credits.' });
      return;
    }

    const debit = applyGameCreditDeltaAtomic({
      userId,
      gameId: '788star',
      kind: 'stake',
      delta: -bet,
      note: `788 Spin stake (${bet})`,
      enforceDailyCap: false,
    });
    if (!debit.ok) {
      res.status(debit.status).json({ error: debit.error, creditsRemaining: debit.creditsRemaining });
      return;
    }

    const r: [number, number, number] = [
      crypto.randomInt(0, STAR788_MULTS.length),
      crypto.randomInt(0, STAR788_MULTS.length),
      crypto.randomInt(0, STAR788_MULTS.length),
    ];

    let payout = 0;
    let outcome: 'jackpot' | 'pair' | 'loss' = 'loss';
    if (r[0] === r[1] && r[1] === r[2]) {
      payout = Math.min(1000, bet * STAR788_MULTS[r[0]]);
      outcome = 'jackpot';
    } else if (r[0] === r[1] || r[1] === r[2] || r[0] === r[2]) {
      payout = Math.round(bet * 1.5);
      outcome = 'pair';
    }

    let finalBalance = debit.creditsRemaining;
    let appliedPayout = 0;
    let capped = false;
    if (payout > 0) {
      const credit = applyGameCreditDeltaAtomic({
        userId,
        gameId: '788star',
        kind: 'win',
        delta: payout,
        note: outcome === 'jackpot' ? `788 Jackpot +${payout}` : `788 Pair +${payout}`,
        enforceDailyCap: true,
      });
      if (credit.ok) {
        finalBalance = credit.creditsRemaining;
        appliedPayout = credit.appliedDelta;
        capped = credit.capped;
      }
    }

    res.json({
      reels: r,
      outcome,
      payout: appliedPayout,
      creditsRemaining: finalBalance,
      capped,
    });
  });

  // Server-rolled outcomes for Lucky Spin Wheel
  const WHEEL_PRIZES = [0, 20, 40, 10, 80, 0, 120, 25];
  app.post('/api/games/wheel-spin', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    if (!checkGameRate(userId)) {
      res.status(429).json({ error: 'Too many spins. Wait a moment.' });
      return;
    }
    const cost = 20;
    const debit = applyGameCreditDeltaAtomic({
      userId,
      gameId: 'wheel',
      kind: 'stake',
      delta: -cost,
      note: `Wheel spin (${cost})`,
      enforceDailyCap: false,
    });
    if (!debit.ok) {
      res.status(debit.status).json({ error: debit.error, creditsRemaining: debit.creditsRemaining });
      return;
    }
    const idx = crypto.randomInt(0, WHEEL_PRIZES.length);
    const prize = WHEEL_PRIZES[idx];
    let finalBalance = debit.creditsRemaining;
    let appliedPrize = 0;
    if (prize > 0) {
      const credit = applyGameCreditDeltaAtomic({
        userId,
        gameId: 'wheel',
        kind: 'win',
        delta: prize,
        note: `Wheel prize +${prize}`,
        enforceDailyCap: true,
      });
      if (credit.ok) {
        finalBalance = credit.creditsRemaining;
        appliedPrize = credit.appliedDelta;
      }
    }
    res.json({
      sliceIndex: idx,
      prize: appliedPrize,
      creditsRemaining: finalBalance,
    });
  });

  // ===========================================================================
  // WhatsApp AI Auto-Reply & Control Hub (Official Meta Cloud API + Simulator)
  // ===========================================================================
  const WHATSAPP_ALLOWED_TONES = new Set(['friendly', 'professional', 'islamic', 'sales', 'study']);
  const PHONE_NUMBER_ID_RE = /^\d{5,25}$/;

  const matchesBlockedKeyword = (incomingText: string, blockedKeywordsCsv: string): string | null => {
    const raw = (blockedKeywordsCsv || '').trim();
    if (!raw) return null;
    const lowered = incomingText.toLowerCase();
    const parts = raw
      .split(/[,;\n]+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.length >= 2);
    for (const kw of parts) {
      if (lowered.includes(kw)) return kw;
    }
    return null;
  };

  app.get('/api/whatsapp/config', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const row = getWhatsAppConfig(user.id);
    const logs = listWhatsAppLogs(user.id, 40).map((l) => ({
      id: l.id,
      senderPhone: l.sender_phone,
      senderName: l.sender_name,
      incomingText: l.incoming_text,
      replyText: l.reply_text,
      source: l.source,
      deliveryStatus: l.delivery_status,
      createdAt: l.created_at,
    }));
    res.json({
      config: formatWhatsAppConfigPublic(row, user.name),
      logs,
    });
  });

  app.post('/api/whatsapp/config', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const body = req.body || {};
    const phoneNumberId = typeof body.phoneNumberId === 'string' ? body.phoneNumberId.trim() : '';
    if (phoneNumberId && !PHONE_NUMBER_ID_RE.test(phoneNumberId)) {
      res.status(400).json({ error: 'Phone Number ID must contain digits only (5 to 25 digits).' });
      return;
    }
    const rawVerifyToken = typeof body.verifyToken === 'string' ? body.verifyToken.trim() : '';
    if (rawVerifyToken && (rawVerifyToken.length < 6 || rawVerifyToken.length > 128)) {
      res.status(400).json({ error: 'Verify Token must be between 6 and 128 characters.' });
      return;
    }
    const rawTone = typeof body.tone === 'string' ? body.tone.trim() : 'friendly';
    const tone = WHATSAPP_ALLOWED_TONES.has(rawTone) ? rawTone : 'friendly';

    const saved = upsertWhatsAppConfig({
      userId: user.id,
      enabled: body.enabled === true,
      phoneNumberId,
      verifyToken: rawVerifyToken,
      accessToken: typeof body.accessToken === 'string' ? body.accessToken : undefined,
      clearAccessToken: body.clearAccessToken === true,
      displayName: typeof body.displayName === 'string' ? body.displayName : user.name,
      tone,
      businessInfo: typeof body.businessInfo === 'string' ? body.businessInfo : '',
      customInstructions: typeof body.customInstructions === 'string' ? body.customInstructions : '',
      blockedKeywords: typeof body.blockedKeywords === 'string' ? body.blockedKeywords : '',
    });

    res.json({
      config: formatWhatsAppConfigPublic(saved, user.name),
    });
  });

  app.get('/api/whatsapp/logs', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const logs = listWhatsAppLogs(user.id, 60).map((l) => ({
      id: l.id,
      senderPhone: l.sender_phone,
      senderName: l.sender_name,
      incomingText: l.incoming_text,
      replyText: l.reply_text,
      source: l.source,
      deliveryStatus: l.delivery_status,
      createdAt: l.created_at,
    }));
    res.json({ logs });
  });

  app.delete('/api/whatsapp/logs/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const deleted = deleteWhatsAppLog(user.id, String(req.params.id || ''));
    if (!deleted) {
      res.status(404).json({ error: 'Log entry not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/whatsapp/simulate', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    if (!checkRateLimit(`wa-sim:${user.id}`, 25, 60_000)) {
      res.status(429).json({ error: 'Too many WhatsApp test requests. Please wait a moment.' });
      return;
    }
    const incomingText = typeof req.body?.incomingText === 'string' ? req.body.incomingText.trim() : '';
    const senderPhone = typeof req.body?.senderPhone === 'string' ? req.body.senderPhone.replace(/[^\d+]/g, '').slice(0, 22) : '';
    const senderName = typeof req.body?.senderName === 'string' ? req.body.senderName.trim().slice(0, 60) : '';

    if (!incomingText || incomingText.length > 2000) {
      res.status(400).json({ error: 'Incoming message must be between 1 and 2000 characters.' });
      return;
    }

    const cfg = getWhatsAppConfig(user.id);
    const blocked = cfg ? matchesBlockedKeyword(incomingText, cfg.blocked_keywords) : null;
    if (blocked) {
      const log = logWhatsAppMessage({
        userId: user.id,
        senderPhone,
        senderName,
        incomingText,
        replyText: `(Paused — matched manual-reply keyword: "${blocked}")`,
        source: 'simulator',
        deliveryStatus: 'skipped',
      });
      res.json({
        skipped: true,
        reason: `Skipped because message matched your manual-reply keyword: "${blocked}".`,
        replyText: '',
        waMeUrl: null,
        log: {
          id: log.id,
          senderPhone: log.sender_phone,
          senderName: log.sender_name,
          incomingText: log.incoming_text,
          replyText: log.reply_text,
          source: log.source,
          deliveryStatus: log.delivery_status,
          createdAt: log.created_at,
        },
      });
      return;
    }

    try {
      const { reply, modelUsed } = await generateWhatsAppAutoReply({
        incomingText,
        senderName,
        displayName: cfg?.display_name || user.name,
        tone: cfg?.tone || 'friendly',
        businessInfo: cfg?.business_info || '',
        customInstructions: cfg?.custom_instructions || '',
      });

      recordUsageLog({
        userId: user.id,
        guestIpHash: null,
        toolId: 'whatsapp-bot',
        toolName: 'WhatsApp AI Auto-Reply',
        creditsCost: 0,
        status: 'success',
        modelUsed,
      });

      const log = logWhatsAppMessage({
        userId: user.id,
        senderPhone,
        senderName,
        incomingText,
        replyText: reply,
        source: 'simulator',
        deliveryStatus: 'drafted',
      });

      const digitsOnly = senderPhone.replace(/\D/g, '');
      const waMeUrl = digitsOnly.length >= 7
        ? `https://wa.me/${encodeURIComponent(digitsOnly)}?text=${encodeURIComponent(reply)}`
        : `https://wa.me/?text=${encodeURIComponent(reply)}`;

      res.json({
        skipped: false,
        replyText: reply,
        waMeUrl,
        log: {
          id: log.id,
          senderPhone: log.sender_phone,
          senderName: log.sender_name,
          incomingText: log.incoming_text,
          replyText: log.reply_text,
          source: log.source,
          deliveryStatus: log.delivery_status,
          createdAt: log.created_at,
        },
      });
    } catch (err) {
      const fmt = formatGeminiError(err);
      res.status(fmt.status).json({ error: fmt.message });
    }
  });

  // Public Meta WhatsApp Business Cloud API Webhook Verification
  app.get('/api/whatsapp/webhook', (req, res) => {
    const mode = typeof req.query['hub.mode'] === 'string' ? req.query['hub.mode'] : '';
    const token = typeof req.query['hub.verify_token'] === 'string' ? req.query['hub.verify_token'] : '';
    const challenge = typeof req.query['hub.challenge'] === 'string' ? req.query['hub.challenge'] : '';

    if (mode === 'subscribe' && token && challenge) {
      const matched = getWhatsAppConfigByVerifyToken(token);
      if (matched) {
        res.status(200).type('text/plain').send(challenge);
        return;
      }
    }
    res.status(403).json({ error: 'Invalid webhook verify token.' });
  });

  // Public Meta WhatsApp Business Cloud API Incoming Message Receiver
  app.post('/api/whatsapp/webhook', async (req, res) => {
    // Acknowledge quickly so Meta does not retry duplicate events
    res.sendStatus(200);

    try {
      const body = req.body;
      if (!body || body.object !== 'whatsapp_business_account' || !Array.isArray(body.entry)) {
        return;
      }

      for (const entry of body.entry) {
        const changes = Array.isArray(entry?.changes) ? entry.changes : [];
        for (const change of changes) {
          const val = change?.value;
          const phoneNumberId = String(val?.metadata?.phone_number_id || '').trim();
          if (!PHONE_NUMBER_ID_RE.test(phoneNumberId)) continue;

          const cfg = getWhatsAppConfigByPhoneNumberId(phoneNumberId);
          if (!cfg || !cfg.enabled) continue;

          if (!checkRateLimit(`wa-hook:${phoneNumberId}`, 30, 60_000)) continue;

          const contacts = Array.isArray(val?.contacts) ? val.contacts : [];
          const messages = Array.isArray(val?.messages) ? val.messages : [];
          for (const msg of messages) {
            if (msg?.type !== 'text') continue;
            const senderPhone = String(msg?.from || '').replace(/\D/g, '').slice(0, 22);
            const incomingText = String(msg?.text?.body || '').trim();
            if (!senderPhone || !incomingText) continue;

            const contact = contacts.find((c: { wa_id?: string; profile?: { name?: string } }) => c?.wa_id === msg?.from);
            const senderName = String(contact?.profile?.name || '').trim().slice(0, 60);

            const blocked = matchesBlockedKeyword(incomingText, cfg.blocked_keywords);
            if (blocked) {
              logWhatsAppMessage({
                userId: cfg.user_id,
                senderPhone,
                senderName,
                incomingText,
                replyText: `(Paused — matched manual keyword: "${blocked}")`,
                source: 'webhook',
                deliveryStatus: 'skipped',
              });
              continue;
            }

            const { reply } = await generateWhatsAppAutoReply({
              incomingText,
              senderName,
              displayName: cfg.display_name,
              tone: cfg.tone,
              businessInfo: cfg.business_info,
              customInstructions: cfg.custom_instructions,
            });

            let deliveryStatus = 'no_token';
            if (cfg.access_token) {
              // Strictly allow only Meta's official Graph API host (no SSRF)
              const graphUrl = `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}/messages`;
              const sendRes = await fetch(graphUrl, {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${cfg.access_token}`,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  messaging_product: 'whatsapp',
                  to: senderPhone,
                  type: 'text',
                  text: { body: reply.slice(0, 4096) },
                }),
                signal: AbortSignal.timeout(10_000),
              }).catch(() => null);
              deliveryStatus = sendRes && sendRes.ok ? 'sent' : 'send_failed';
            }

            logWhatsAppMessage({
              userId: cfg.user_id,
              senderPhone,
              senderName,
              incomingText,
              replyText: reply,
              source: 'webhook',
              deliveryStatus,
            });
          }
        }
      }
    } catch {
      // Errors swallowed safely because 200 was already acknowledged to Meta
    }
  });

  // PWA, SEO & Google Play Store TWA verification files (exact MIME types in both dev & prod)
  const publicDir = path.resolve(process.cwd(), 'public');
  const staticManifestFiles: Array<{ url: string; file: string; type: string; cache: string }> = [
    { url: '/manifest.webmanifest', file: 'manifest.webmanifest', type: 'application/manifest+json; charset=utf-8', cache: 'no-cache' },
    { url: '/sw.js', file: 'sw.js', type: 'application/javascript; charset=utf-8', cache: 'no-cache' },
    { url: '/offline.html', file: 'offline.html', type: 'text/html; charset=utf-8', cache: 'public, max-age=3600' },
    { url: '/privacy-policy', file: 'privacy-policy.html', type: 'text/html; charset=utf-8', cache: 'public, max-age=3600' },
    { url: '/privacy-policy.html', file: 'privacy-policy.html', type: 'text/html; charset=utf-8', cache: 'public, max-age=3600' },
    { url: '/robots.txt', file: 'robots.txt', type: 'text/plain; charset=utf-8', cache: 'public, max-age=3600' },
    { url: '/ads.txt', file: 'ads.txt', type: 'text/plain; charset=utf-8', cache: 'public, max-age=3600' },
    { url: '/sitemap.xml', file: 'sitemap.xml', type: 'application/xml; charset=utf-8', cache: 'public, max-age=3600' },
    { url: '/.well-known/assetlinks.json', file: '.well-known/assetlinks.json', type: 'application/json; charset=utf-8', cache: 'public, max-age=3600' },
  ];
  for (const entry of staticManifestFiles) {
    app.get(entry.url, (_req, res) => {
      const target = path.join(publicDir, entry.file);
      if (!fs.existsSync(target)) {
        res.status(404).end();
        return;
      }
      res.setHeader('Content-Type', entry.type);
      res.setHeader('Cache-Control', entry.cache);
      res.sendFile(target);
    });
  }

  // Vite middleware in dev, static dist in production
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist'));
  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const httpServer = http.createServer(app);
  const voiceCallWss = new WebSocketServer({ noServer: true });
  const connectWss = new WebSocketServer({ noServer: true });
  const liveStreamWss = new WebSocketServer({ noServer: true });
  const creatorLiveWss = new WebSocketServer({ noServer: true });
  const activeRelays = new Map<string, ChildProcessWithoutNullStreams[]>();

  const ALLOWED_RTMP_HOST_SUFFIXES = [
    '.rtmp.youtube.com',
    'a.rtmp.youtube.com',
    'b.rtmp.youtube.com',
    'live-api-s.facebook.com',
    'live-api.facebook.com',
    '.tiktok.com',
    '.pscp.tv',
    '.twitch.tv',
    '.kick.com',
  ];

  const isSafeRtmpTarget = (rtmpUrl: string, streamKey: string): string | null => {
    const cleanUrl = rtmpUrl.trim().replace(/\/+$/, '');
    const cleanKey = streamKey.trim();
    if (!cleanKey || cleanKey.length > 256 || /[\s\r\n\t\0;|&$`"']/.test(cleanKey)) {
      return null;
    }
    let parsed: URL;
    try {
      parsed = new URL(cleanUrl);
    } catch {
      return null;
    }
    if (parsed.protocol !== 'rtmp:' && parsed.protocol !== 'rtmps:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    // Allow strictly known official live-streaming ingest domains (prevents SSRF)
    const allowed = ALLOWED_RTMP_HOST_SUFFIXES.some((sfx) =>
      sfx.startsWith('.') ? host.endsWith(sfx) : host === sfx
    );
    if (!allowed) {
      return null;
    }
    return `${cleanUrl}/${cleanKey}`;
  };

  httpServer.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', 'http://localhost');
    if (reqUrl.pathname === '/ws/voice-call') {
      voiceCallWss.handleUpgrade(request, socket, head, (ws) => {
        voiceCallWss.emit('connection', ws, request);
      });
      return;
    }
    if (reqUrl.pathname === '/ws/connect') {
      connectWss.handleUpgrade(request, socket, head, (ws) => {
        connectWss.emit('connection', ws, request);
      });
      return;
    }
    if (reqUrl.pathname === '/ws/live-stream') {
      liveStreamWss.handleUpgrade(request, socket, head, (ws) => {
        liveStreamWss.emit('connection', ws, request);
      });
      return;
    }
    if (reqUrl.pathname === '/ws/creator-live') {
      creatorLiveWss.handleUpgrade(request, socket, head, (ws) => {
        creatorLiveWss.emit('connection', ws, request);
      });
      return;
    }
  });

  // In-App YouTube-style Creator Live Rooms (WebRTC Signaling + Live Chat + Real Viewer Count)
  interface LiveRoomState {
    sessionId: string;
    hostUserId: string;
    hostSocket: WebSocket;
    viewers: Map<string, { ws: WebSocket; userId: string | null; userName: string }>;
  }
  const liveRooms = new Map<string, LiveRoomState>();
  const liveLobbySockets = new Set<WebSocket>();

  const broadcastLiveLobbyList = () => {
    const payload = JSON.stringify({
      type: 'live:list',
      liveSessions: listActiveCreatorLiveSessions(30).map(formatCreatorLiveSession),
    });
    for (const sock of liveLobbySockets) {
      if (sock.readyState === sock.OPEN) {
        try {
          sock.send(payload);
        } catch {
          // ignore
        }
      }
    }
  };

  const broadcastToRoom = (room: LiveRoomState, payloadObj: Record<string, unknown>) => {
    const raw = JSON.stringify(payloadObj);
    if (room.hostSocket.readyState === room.hostSocket.OPEN) {
      try {
        room.hostSocket.send(raw);
      } catch {
        // ignore
      }
    }
    for (const v of room.viewers.values()) {
      if (v.ws.readyState === v.ws.OPEN) {
        try {
          v.ws.send(raw);
        } catch {
          // ignore
        }
      }
    }
  };

  const closeLiveRoom = (room: LiveRoomState) => {
    liveRooms.delete(room.sessionId);
    endCreatorLiveSession(room.sessionId);
    broadcastToRoom(room, { type: 'live:ended', sessionId: room.sessionId });
    broadcastLiveLobbyList();
  };

  creatorLiveWss.on('connection', (clientWs: WebSocket, request: http.IncomingMessage) => {
    const reqUrl = new URL(request.url || '/', 'http://localhost');
    const token = (reqUrl.searchParams.get('token') || '').trim();
    const tokenPayload = token ? verifyToken(token) : null;
    const authUser = tokenPayload ? getUserById(tokenPayload.uid) : undefined;
    const validUser = authUser && !authUser.disabled ? authUser : null;
    const clientId = crypto.randomUUID();
    liveLobbySockets.add(clientWs);

    let hostingSessionId: string | null = null;
    let joinedSessionId: string | null = null;

    const sendJson = (ws: WebSocket, payload: Record<string, unknown>) => {
      if (ws.readyState === ws.OPEN) {
        try {
          ws.send(JSON.stringify(payload));
        } catch {
          // ignore
        }
      }
    };

    const leaveJoinedRoom = () => {
      if (!joinedSessionId) return;
      const room = liveRooms.get(joinedSessionId);
      joinedSessionId = null;
      if (!room) return;
      if (room.viewers.delete(clientId)) {
        const count = room.viewers.size;
        updateCreatorLiveViewers(room.sessionId, count);
        sendJson(room.hostSocket, { type: 'live:viewer-left', viewerId: clientId, viewersCount: count });
        broadcastToRoom(room, { type: 'live:viewers', sessionId: room.sessionId, viewersCount: count });
        broadcastLiveLobbyList();
      }
    };

    sendJson(clientWs, {
      type: 'live:ready',
      clientId,
      liveSessions: listActiveCreatorLiveSessions(30).map(formatCreatorLiveSession),
    });

    clientWs.on('message', (data) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(data.toString()) as Record<string, unknown>;
      } catch {
        return;
      }
      const type = String(msg.type || '');

      if (type === 'live:start') {
        if (!validUser) {
          sendJson(clientWs, { type: 'live:error', error: 'Sign in required to go live.' });
          return;
        }
        const title = String(msg.title || '').trim().slice(0, 140);
        const description = String(msg.description || '').trim().slice(0, 500);
        const format: 'long' | 'short' = msg.format === 'short' ? 'short' : 'long';
        if (title.length < 3) {
          sendJson(clientWs, { type: 'live:error', error: 'Live title must be at least 3 characters.' });
          return;
        }
        if (hostingSessionId) {
          const prev = liveRooms.get(hostingSessionId);
          if (prev) closeLiveRoom(prev);
        }
        const sessionRow = createCreatorLiveSession({
          userId: validUser.id,
          creatorName: validUser.name || 'Creator',
          title,
          description,
          format,
        });
        const room: LiveRoomState = {
          sessionId: sessionRow.id,
          hostUserId: validUser.id,
          hostSocket: clientWs,
          viewers: new Map(),
        };
        liveRooms.set(sessionRow.id, room);
        hostingSessionId = sessionRow.id;
        sendJson(clientWs, {
          type: 'live:started',
          session: formatCreatorLiveSession(sessionRow),
        });
        broadcastLiveLobbyList();
        return;
      }

      if (type === 'live:thumb' && hostingSessionId) {
        const thumb = String(msg.thumbnailData || '');
        if (thumb.startsWith('data:image/jpeg;base64,') && thumb.length < 180_000) {
          updateCreatorLiveThumbnail(hostingSessionId, thumb);
          broadcastLiveLobbyList();
        }
        return;
      }

      if (type === 'live:end' && hostingSessionId) {
        const room = liveRooms.get(hostingSessionId);
        hostingSessionId = null;
        if (room) closeLiveRoom(room);
        return;
      }

      if (type === 'live:join') {
        const sessionId = String(msg.sessionId || '').trim();
        const room = liveRooms.get(sessionId);
        if (!room) {
          const dbRow = getCreatorLiveSessionById(sessionId);
          sendJson(clientWs, {
            type: 'live:ended',
            sessionId,
            error: dbRow ? 'This live stream has ended.' : 'Live stream not found.',
          });
          return;
        }
        leaveJoinedRoom();
        joinedSessionId = sessionId;
        const viewerName = validUser?.name || String(msg.viewerName || 'Viewer').slice(0, 40);
        room.viewers.set(clientId, {
          ws: clientWs,
          userId: validUser?.id || null,
          userName: viewerName,
        });
        const count = room.viewers.size;
        updateCreatorLiveViewers(room.sessionId, count);
        const recent = listCreatorLiveMessages(sessionId, 60).map((m) => ({
          id: m.id,
          sessionId: m.session_id,
          userId: m.user_id,
          userName: m.user_name,
          body: m.body,
          createdAt: m.created_at,
        }));
        const dbRow = getCreatorLiveSessionById(sessionId);
        sendJson(clientWs, {
          type: 'live:joined',
          sessionId,
          session: dbRow ? formatCreatorLiveSession(dbRow) : null,
          messages: recent,
          viewersCount: count,
        });
        sendJson(room.hostSocket, {
          type: 'live:viewer-joined',
          viewerId: clientId,
          viewerName,
          viewersCount: count,
        });
        broadcastToRoom(room, { type: 'live:viewers', sessionId, viewersCount: count });
        broadcastLiveLobbyList();
        return;
      }

      if (type === 'live:leave') {
        leaveJoinedRoom();
        return;
      }

      // WebRTC signaling between host and specific viewer
      if (type === 'live:offer' && hostingSessionId) {
        const room = liveRooms.get(hostingSessionId);
        const targetId = String(msg.targetId || '');
        const viewer = room?.viewers.get(targetId);
        if (viewer) {
          sendJson(viewer.ws, {
            type: 'live:offer',
            sessionId: hostingSessionId,
            sdp: msg.sdp,
          });
        }
        return;
      }

      if (type === 'live:answer' && joinedSessionId) {
        const room = liveRooms.get(joinedSessionId);
        if (room) {
          sendJson(room.hostSocket, {
            type: 'live:answer',
            viewerId: clientId,
            sdp: msg.sdp,
          });
        }
        return;
      }

      if (type === 'live:ice') {
        if (hostingSessionId) {
          const room = liveRooms.get(hostingSessionId);
          const targetId = String(msg.targetId || '');
          const viewer = room?.viewers.get(targetId);
          if (viewer) {
            sendJson(viewer.ws, { type: 'live:ice', fromHost: true, candidate: msg.candidate });
          }
        } else if (joinedSessionId) {
          const room = liveRooms.get(joinedSessionId);
          if (room) {
            sendJson(room.hostSocket, { type: 'live:ice', viewerId: clientId, candidate: msg.candidate });
          }
        }
        return;
      }

      if (type === 'live:chat') {
        const targetSessionId = hostingSessionId || joinedSessionId;
        if (!targetSessionId) return;
        const room = liveRooms.get(targetSessionId);
        if (!room) return;
        if (!validUser) {
          sendJson(clientWs, { type: 'live:error', error: 'Sign in required to chat live.' });
          return;
        }
        const body = String(msg.body || '').trim().slice(0, 400);
        if (!body) return;
        if (!checkCreatorActionRate(`livechat:${validUser.id}`, 40)) return;
        const saved = createCreatorLiveMessage({
          sessionId: targetSessionId,
          userId: validUser.id,
          userName: validUser.name || 'Viewer',
          body,
        });
        broadcastToRoom(room, {
          type: 'live:chat',
          message: {
            id: saved.id,
            sessionId: saved.session_id,
            userId: saved.user_id,
            userName: saved.user_name,
            body: saved.body,
            createdAt: saved.created_at,
          },
        });
        return;
      }

      if (type === 'live:like') {
        const targetSessionId = hostingSessionId || joinedSessionId;
        if (!targetSessionId) return;
        const room = liveRooms.get(targetSessionId);
        if (!room) return;
        const likesCount = incrementCreatorLiveLike(targetSessionId);
        broadcastToRoom(room, { type: 'live:like', sessionId: targetSessionId, likesCount });
        return;
      }

      if (type === 'live:gift') {
        const targetSessionId = joinedSessionId;
        if (!targetSessionId) {
          sendJson(clientWs, { type: 'live:error', error: 'Join a live stream to send gifts.' });
          return;
        }
        const room = liveRooms.get(targetSessionId);
        if (!room) {
          sendJson(clientWs, { type: 'live:error', error: 'This live stream is no longer active.' });
          return;
        }
        if (!validUser) {
          sendJson(clientWs, { type: 'live:error', error: 'Sign in required to send live gifts.' });
          return;
        }
        const giftKey = String(msg.giftKey || '').trim().toLowerCase();
        if (!checkCreatorActionRate(`livegift:${validUser.id}`, 30)) {
          sendJson(clientWs, { type: 'live:error', error: 'Too many gifts too quickly. Slow down!' });
          return;
        }
        const result = sendCreatorLiveGiftAtomic({
          sessionId: targetSessionId,
          senderId: validUser.id,
          senderName: validUser.name || 'Viewer',
          giftKey,
        });
        if (!result.ok || !result.gift) {
          sendJson(clientWs, { type: 'live:error', error: result.error || 'Could not send gift.' });
          return;
        }
        sendJson(clientWs, {
          type: 'live:credits',
          credits: result.senderCredits,
        });
        sendJson(room.hostSocket, {
          type: 'live:credits',
          credits: result.hostCredits,
        });
        broadcastToRoom(room, {
          type: 'live:gift',
          sessionId: targetSessionId,
          gift: result.gift,
          giftsCredits: result.giftsCredits,
        });
        if (result.chatMessage) {
          broadcastToRoom(room, {
            type: 'live:chat',
            message: {
              id: result.chatMessage.id,
              sessionId: result.chatMessage.session_id,
              userId: result.chatMessage.user_id,
              userName: result.chatMessage.user_name,
              body: result.chatMessage.body,
              createdAt: result.chatMessage.created_at,
            },
          });
        }
        broadcastLiveLobbyList();
        return;
      }
    });

    clientWs.on('close', () => {
      liveLobbySockets.delete(clientWs);
      leaveJoinedRoom();
      if (hostingSessionId) {
        const room = liveRooms.get(hostingSessionId);
        hostingSessionId = null;
        if (room) closeLiveRoom(room);
      }
    });
  });

  // Multi-Platform Live RTMP Broadcast Relay (FFmpeg shell:false, zero stream-key persistence/logging)
  liveStreamWss.on('connection', (clientWs: WebSocket, request: http.IncomingMessage) => {
    const reqUrl = new URL(request.url || '/', 'http://localhost');
    const token = (reqUrl.searchParams.get('token') || '').trim();
    const tokenPayload = token ? verifyToken(token) : null;
    const authUser = tokenPayload ? getUserById(tokenPayload.uid) : undefined;
    if (!authUser || authUser.disabled) {
      clientWs.close(4001, 'Unauthorized');
      return;
    }
    const userId = authUser.id;
    let procs: ChildProcessWithoutNullStreams[] = [];
    let maxTimer: NodeJS.Timeout | null = null;

    const sendJson = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const stopAllRelays = () => {
      if (maxTimer) {
        clearTimeout(maxTimer);
        maxTimer = null;
      }
      for (const p of procs) {
        try {
          p.stdin.end();
        } catch {
          // ignore
        }
        try {
          p.kill('SIGTERM');
        } catch {
          // ignore
        }
      }
      procs = [];
      activeRelays.delete(userId);
    };

    clientWs.on('message', (data, isBinary) => {
      if (isBinary) {
        const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
        for (const p of procs) {
          if (p.stdin.writable && !p.killed) {
            try {
              p.stdin.write(buf);
            } catch {
              // ignore broken pipe
            }
          }
        }
        return;
      }

      try {
        const msg = JSON.parse(data.toString()) as {
          type?: string;
          targets?: Array<{ name?: string; rtmpUrl?: string; streamKey?: string }>;
        };
        if (msg.type === 'stop') {
          stopAllRelays();
          sendJson({ type: 'stopped' });
          return;
        }
        if (msg.type === 'start' && Array.isArray(msg.targets)) {
          if (activeRelays.has(userId)) {
            stopAllRelays();
          }
          const validTargets: Array<{ name: string; fullUrl: string }> = [];
          for (const t of msg.targets.slice(0, 4)) {
            const name = String(t.name || 'Platform').slice(0, 40);
            const fullUrl = isSafeRtmpTarget(String(t.rtmpUrl || ''), String(t.streamKey || ''));
            if (fullUrl) {
              validTargets.push({ name, fullUrl });
            }
          }
          if (validTargets.length === 0) {
            sendJson({
              type: 'error',
              message:
                'No valid official RTMP ingest destination found. Use official YouTube, Facebook, TikTok, X, Twitch, or Kick RTMP URL and a valid stream key.',
            });
            return;
          }

          if (!fs.existsSync('/usr/bin/ffmpeg')) {
            sendJson({
              type: 'error',
              message: 'FFmpeg relay binary is not available on this server. You can still record live WebM locally.',
            });
            return;
          }

          for (const target of validTargets) {
            const proc = spawn(
              '/usr/bin/ffmpeg',
              [
                '-hide_banner',
                '-loglevel',
                'error',
                '-i',
                'pipe:0',
                '-c:v',
                'libx264',
                '-preset',
                'veryfast',
                '-tune',
                'zerolatency',
                '-pix_fmt',
                'yuv420p',
                '-g',
                '60',
                '-b:v',
                '2500k',
                '-maxrate',
                '2800k',
                '-bufsize',
                '5000k',
                '-c:a',
                'aac',
                '-b:a',
                '128k',
                '-ar',
                '44100',
                '-f',
                'flv',
                target.fullUrl,
              ],
              { shell: false }
            );
            proc.on('error', () => {
              sendJson({ type: 'platformError', name: target.name });
            });
            proc.on('close', (code) => {
              if (code && code !== 0) {
                sendJson({ type: 'platformError', name: target.name });
              }
            });
            procs.push(proc);
          }
          activeRelays.set(userId, procs);
          maxTimer = setTimeout(() => {
            stopAllRelays();
            sendJson({ type: 'stopped', reason: 'Max stream duration reached.' });
          }, 60 * 60_000);
          sendJson({
            type: 'live',
            platforms: validTargets.map((t) => t.name),
          });
        }
      } catch {
        // Ignore malformed control message
      }
    });

    clientWs.on('close', () => {
      stopAllRelays();
    });
  });

  // Real User-to-User Presence, Live Messaging & WebRTC Audio Call Signaling
  connectWss.on('connection', (clientWs: WebSocket, request: http.IncomingMessage) => {
    const reqUrl = new URL(request.url || '/', 'http://localhost');
    const token = (reqUrl.searchParams.get('token') || '').trim();
    const tokenPayload = token ? verifyToken(token) : null;
    const authUser = tokenPayload ? getUserById(tokenPayload.uid) : undefined;
    if (!authUser || authUser.disabled) {
      clientWs.close(4001, 'Unauthorized');
      return;
    }

    const userId = authUser.id;
    let set = onlineUserSockets.get(userId);
    const wasOffline = !set || set.size === 0;
    if (!set) {
      set = new Set<WebSocket>();
      onlineUserSockets.set(userId, set);
    }
    set.add(clientWs);
    if (wasOffline) {
      broadcastPresence(userId, true);
    }

    clientWs.send(
      JSON.stringify({
        type: 'connect:ready',
        userId,
        onlineUserIds: Array.from(onlineUserSockets.keys()),
      })
    );

    const signalTypes = new Set([
      'call:offer',
      'call:answer',
      'call:ice',
      'call:decline',
      'call:end',
      'call:busy',
    ]);

    clientWs.on('message', (raw) => {
      try {
        const text = raw.toString();
        if (text.length > 48_000) return;
        const msg = JSON.parse(text) as Record<string, unknown>;
        const type = typeof msg.type === 'string' ? msg.type : '';

        if (type === 'dm:send') {
          const toUserId = typeof msg.recipientId === 'string' ? msg.recipientId.trim() : '';
          const content = typeof msg.content === 'string' ? msg.content.trim() : '';
          if (!toUserId || !content || content.length > 4000 || toUserId === userId) return;
          const target = getUserById(toUserId);
          if (!target || target.disabled) return;
          const saved = formatDirectMessage(saveDirectMessage({ senderId: userId, recipientId: toUserId, content }));
          pushToUser(toUserId, {
            type: 'dm:new',
            message: saved,
            fromUser: { id: userId, name: authUser.name, email: authUser.email },
          });
          pushToUser(userId, { type: 'dm:new', message: saved });
          return;
        }

        if (signalTypes.has(type)) {
          const toUserId = typeof msg.toUserId === 'string' ? msg.toUserId.trim() : '';
          if (!toUserId || toUserId === userId) return;
          if (!onlineUserSockets.has(toUserId)) {
            clientWs.send(JSON.stringify({ type: 'call:offline', toUserId }));
            return;
          }
          pushToUser(toUserId, {
            ...msg,
            fromUserId: userId,
            fromUserName: authUser.name,
            fromUserEmail: authUser.email,
          });
        }
      } catch {
        // Ignore malformed packets
      }
    });

    clientWs.on('close', () => {
      const current = onlineUserSockets.get(userId);
      if (current) {
        current.delete(clientWs);
        if (current.size === 0) {
          onlineUserSockets.delete(userId);
          broadcastPresence(userId, false);
        }
      }
    });
  });

  voiceCallWss.on('connection', async (clientWs: WebSocket, request: http.IncomingMessage) => {
    const reqUrl = new URL(request.url || '/', 'http://localhost');
    const token = (reqUrl.searchParams.get('token') || '').trim();
    const lang = reqUrl.searchParams.get('lang') === 'ur' ? 'ur' : 'en';
    const rawVoice = (reqUrl.searchParams.get('voice') || 'Kore').trim();
    const allowedVoices = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'];
    const safeVoice = allowedVoices.includes(rawVoice) ? rawVoice : 'Kore';

    const safeSend = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const payload = token ? verifyToken(token) : null;
    const authUser = payload ? getUserById(payload.uid) : undefined;
    if (!authUser || authUser.disabled) {
      safeSend({ type: 'error', message: 'Please sign in to start an AI Voice Call.' });
      clientWs.close(4001, 'Unauthorized');
      return;
    }

    const callCost = 2;
    if (authUser.credits < callCost) {
      safeSend({
        type: 'error',
        message: `Insufficient credits (${authUser.credits}). AI Voice Call requires ${callCost} credits.`,
      });
      clientWs.close(4002, 'Insufficient credits');
      return;
    }

    if (!isGeminiConfigured()) {
      safeSend({ type: 'fallback', reason: 'API key missing for live call stream.' });
      clientWs.close(1011, 'Not configured');
      return;
    }

    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let clientClosed = false;
    let charged = false;

    try {
      session = await liveAi.live.connect({
        model: LIVE_VOICE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: safeVoice } },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction:
            lang === 'ur'
              ? 'آپ HASSAN AI ہیں اور صارف کے ساتھ اصلی فون کال پر بات کر رہے ہیں۔ بالکل انسانوں کی طرح دوستانہ، فطری اور زندہ دل انداز میں 1 سے 3 جملوں میں جواب دیں۔ صارف جس زبان اور لہجے میں بولے (خالص اردو، رومن اردو، پنجابی آمیز اردو، یا انگریزی)، فوراً اسی زبان اور انداز میں جواب دیں۔ بات کو آگے بڑھانے کے لیے مختصر فطری سوال بھی پوچھیں تاکہ کال بالکل دو انسانوں کی گفتگو لگے۔'
              : 'You are HASSAN AI on a live real-time phone call with a caller. Mirror the caller’s exact language (Urdu, Roman Urdu, or English), warmth, and conversational energy. Keep responses natural, spoken, and concise (1 to 3 sentences) like two real people talking on the phone, and invite the next turn naturally.',
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              safeSend({ type: 'inputTranscript', text: content.inputTranscription.text });
            }
            if (content?.outputTranscription?.text) {
              safeSend({ type: 'outputTranscript', text: content.outputTranscription.text });
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                safeSend({ type: 'audio', audio: part.inlineData.data });
              }
            }
            if (content?.interrupted) {
              safeSend({ type: 'interrupted' });
            }
            if (content?.turnComplete) {
              safeSend({ type: 'turnComplete' });
            }
          },
          onerror: (err: unknown) => {
            if (!clientClosed) {
              const reason = err instanceof Error ? err.message : 'Live voice stream interrupted.';
              safeSend({ type: 'fallback', reason });
            }
          },
          onclose: () => {
            if (!clientClosed && clientWs.readyState === clientWs.OPEN) {
              safeSend({ type: 'closed' });
              clientWs.close();
            }
          },
        },
      });

      const ok = deductCreditsAtomic(authUser.id, callCost);
      if (!ok) {
        safeSend({ type: 'error', message: 'Insufficient credits to start live call.' });
        session.close();
        clientWs.close(4002, 'Insufficient credits');
        return;
      }
      charged = true;
      const updatedUser = getUserById(authUser.id)!;
      recordUsageLog({
        userId: authUser.id,
        guestIpHash: null,
        toolId: 'voice-call',
        toolName: 'AI Live Voice Call',
        creditsCost: callCost,
        status: 'success',
        modelUsed: LIVE_VOICE_MODEL,
      });

      safeSend({
        type: 'ready',
        creditsRemaining: updatedUser.credits,
        model: LIVE_VOICE_MODEL,
      });

      session.sendClientContent({
        turns: [
          {
            role: 'user',
            parts: [
              {
                text:
                  lang === 'ur'
                    ? 'کال ابھی کنیکٹ ہوئی ہے۔ صارف کو خوش آمدید کہیں: السلام علیکم، میں حسن اے آئی بول رہا ہوں، بتائیں آج میں آپ کی کیا مدد کر سکتا ہوں؟'
                    : 'The phone call just connected. Greet the user warmly in 1 short sentence as HASSAN AI and ask how you can help.',
              },
            ],
          },
        ],
        turnComplete: true,
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Live call connection unavailable.';
      if (!charged) {
        safeSend({ type: 'fallback', reason });
      } else {
        safeSend({ type: 'error', message: reason });
      }
      if (session) {
        try {
          session.close();
        } catch {
          // Ignore close error
        }
      }
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (!session) return;
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          audio?: string;
          audioStreamEnd?: boolean;
          text?: string;
        };
        if (msg.type === 'end') {
          clientClosed = true;
          try {
            session.close();
          } catch {
            // Ignore close error
          }
          clientWs.close();
          return;
        }
        if (msg.audioStreamEnd) {
          try {
            session.sendRealtimeInput({ audioStreamEnd: true });
          } catch {
            // Ignore transient end error
          }
          return;
        }
        if (typeof msg.audio === 'string' && msg.audio.length > 0) {
          try {
            session.sendRealtimeInput({
              audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
            });
          } catch (audioErr) {
            const reason = audioErr instanceof Error ? audioErr.message : 'Realtime mic stream interrupted.';
            safeSend({ type: 'fallback', reason });
          }
        } else if (typeof msg.text === 'string' && msg.text.trim().length > 0) {
          session.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: msg.text.trim().slice(0, 2000) }] }],
            turnComplete: true,
          });
        }
      } catch {
        // Ignore malformed WS packets
      }
    });

    clientWs.on('close', () => {
      clientClosed = true;
      if (session) {
        try {
          session.close();
        } catch {
          // Ignore close error
        }
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`HASSAN AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start HASSAN AI server:', err);
  process.exit(1);
});
