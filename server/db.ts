import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'hassan_ai.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    credits INTEGER NOT NULL DEFAULT 100,
    plan TEXT NOT NULL DEFAULT 'free',
    language TEXT NOT NULL DEFAULT 'en',
    theme TEXT NOT NULL DEFAULT 'dark',
    disabled INTEGER NOT NULL DEFAULT 0,
    youtube_bonus_claimed INTEGER NOT NULL DEFAULT 0,
    has_purchased_credits INTEGER NOT NULL DEFAULT 0,
    referral_code TEXT,
    referred_by TEXT,
    referrals_count INTEGER NOT NULL DEFAULT 0,
    referral_credits_earned INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    last_login_at TEXT
  );

  CREATE TABLE IF NOT EXISTS chat_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS saved_items (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    tool_id TEXT NOT NULL,
    tool_name TEXT NOT NULL,
    title TEXT NOT NULL,
    prompt TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS usage_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    guest_ip_hash TEXT,
    tool_id TEXT NOT NULL,
    tool_name TEXT NOT NULL,
    credits_cost INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL,
    model_used TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS contact_messages (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS payment_requests (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    method TEXT NOT NULL,
    account_title TEXT NOT NULL,
    account_number TEXT NOT NULL,
    credits_requested INTEGER NOT NULL,
    amount_pkr INTEGER NOT NULL,
    sender_number TEXT NOT NULL,
    transaction_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    admin_note TEXT,
    created_at TEXT NOT NULL,
    reviewed_at TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS direct_messages (
    id TEXT PRIMARY KEY,
    sender_id TEXT NOT NULL,
    recipient_id TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL,
    read_at TEXT,
    FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS scheduled_posts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    topic TEXT NOT NULL,
    platforms_json TEXT NOT NULL,
    caption TEXT NOT NULL,
    hashtags TEXT NOT NULL,
    video_prompt TEXT NOT NULL,
    best_time TEXT NOT NULL,
    schedule_type TEXT NOT NULL DEFAULT 'once',
    scheduled_for TEXT,
    language TEXT NOT NULL DEFAULT 'ur',
    status TEXT NOT NULL DEFAULT 'scheduled',
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS published_sites (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'website',
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'General',
    summary TEXT NOT NULL DEFAULT '',
    html TEXT NOT NULL,
    views INTEGER NOT NULL DEFAULT 0,
    is_public INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS vpn_orders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    plan_id TEXT NOT NULL,
    plan_name TEXT NOT NULL,
    duration_days INTEGER NOT NULL,
    amount_pkr INTEGER NOT NULL,
    preferred_region TEXT NOT NULL DEFAULT 'Auto',
    method TEXT NOT NULL,
    account_title TEXT NOT NULL,
    account_number TEXT NOT NULL,
    sender_number TEXT NOT NULL,
    transaction_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    assigned_region TEXT,
    activation_key TEXT,
    admin_note TEXT,
    expires_at TEXT,
    created_at TEXT NOT NULL,
    reviewed_at TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_chat_sessions_user ON chat_sessions(user_id, updated_at DESC);
  CREATE INDEX IF NOT EXISTS idx_chat_messages_session ON chat_messages(session_id, created_at ASC);
  CREATE INDEX IF NOT EXISTS idx_saved_items_user ON saved_items(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_usage_logs_user ON usage_logs(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_payment_requests_user ON payment_requests(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_payment_requests_status ON payment_requests(status, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_dm_pair ON direct_messages(sender_id, recipient_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_dm_recipient ON direct_messages(recipient_id, read_at);
  CREATE INDEX IF NOT EXISTS idx_scheduled_posts_user ON scheduled_posts(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_published_sites_public ON published_sites(is_public, updated_at DESC);
  CREATE INDEX IF NOT EXISTS idx_published_sites_user ON published_sites(user_id, updated_at DESC);
  CREATE INDEX IF NOT EXISTS idx_vpn_orders_user ON vpn_orders(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_vpn_orders_status ON vpn_orders(status, created_at DESC);

  CREATE TABLE IF NOT EXISTS social_orders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    service_id TEXT NOT NULL,
    platform TEXT NOT NULL,
    service_name TEXT NOT NULL,
    target_link TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    amount_pkr INTEGER NOT NULL,
    delivered_count INTEGER NOT NULL DEFAULT 0,
    method TEXT NOT NULL,
    account_title TEXT NOT NULL,
    account_number TEXT NOT NULL,
    sender_number TEXT NOT NULL,
    transaction_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    admin_note TEXT,
    created_at TEXT NOT NULL,
    reviewed_at TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_social_orders_user ON social_orders(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_social_orders_status ON social_orders(status, created_at DESC);

  CREATE TABLE IF NOT EXISTS marketplace_listings (
    id TEXT PRIMARY KEY,
    seller_id TEXT NOT NULL,
    seller_name TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    condition TEXT NOT NULL,
    price_pkr INTEGER NOT NULL,
    stock INTEGER NOT NULL DEFAULT 1,
    city TEXT NOT NULL,
    seller_phone TEXT NOT NULL DEFAULT '',
    accepted_methods_json TEXT NOT NULL DEFAULT '["cod"]',
    payment_account_title TEXT NOT NULL DEFAULT '',
    payment_account_number TEXT NOT NULL DEFAULT '',
    images_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'active',
    views_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_marketplace_listings_status ON marketplace_listings(status, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_marketplace_listings_seller ON marketplace_listings(seller_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_marketplace_listings_cat ON marketplace_listings(category, status);

  CREATE TABLE IF NOT EXISTS marketplace_orders (
    id TEXT PRIMARY KEY,
    listing_id TEXT NOT NULL,
    listing_title TEXT NOT NULL,
    listing_image TEXT NOT NULL DEFAULT '',
    buyer_id TEXT NOT NULL,
    seller_id TEXT NOT NULL,
    seller_name TEXT NOT NULL,
    seller_phone TEXT NOT NULL DEFAULT '',
    buyer_name TEXT NOT NULL,
    buyer_phone TEXT NOT NULL,
    delivery_city TEXT NOT NULL,
    delivery_address TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    unit_price_pkr INTEGER NOT NULL,
    total_pkr INTEGER NOT NULL,
    payment_method TEXT NOT NULL,
    transaction_id TEXT,
    buyer_note TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (listing_id) REFERENCES marketplace_listings(id) ON DELETE CASCADE,
    FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_marketplace_orders_buyer ON marketplace_orders(buyer_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_marketplace_orders_seller ON marketplace_orders(seller_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_marketplace_orders_status ON marketplace_orders(status, created_at DESC);

  CREATE TABLE IF NOT EXISTS user_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    device_label TEXT NOT NULL DEFAULT 'Web Browser',
    user_agent_short TEXT NOT NULL DEFAULT '',
    ip_hash TEXT NOT NULL DEFAULT '',
    revoked INTEGER NOT NULL DEFAULT 0,
    wipe_requested INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id, last_seen_at DESC);

  CREATE TABLE IF NOT EXISTS user_security (
    user_id TEXT PRIMARY KEY,
    recovery_phone TEXT,
    lock_pin_hash TEXT,
    recovery_code_hash TEXT,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_user_security_phone ON user_security(recovery_phone);

  CREATE TABLE IF NOT EXISTS user_cloud_backups (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    label TEXT NOT NULL,
    snapshot_json TEXT NOT NULL,
    items_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_user_cloud_backups_user ON user_cloud_backups(user_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS game_ledger (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    game_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    delta INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_game_ledger_user ON game_ledger(user_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS whatsapp_configs (
    user_id TEXT PRIMARY KEY,
    enabled INTEGER NOT NULL DEFAULT 0,
    phone_number_id TEXT NOT NULL DEFAULT '',
    verify_token TEXT NOT NULL DEFAULT '',
    access_token TEXT NOT NULL DEFAULT '',
    display_name TEXT NOT NULL DEFAULT '',
    tone TEXT NOT NULL DEFAULT 'friendly',
    business_info TEXT NOT NULL DEFAULT '',
    custom_instructions TEXT NOT NULL DEFAULT '',
    blocked_keywords TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS whatsapp_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    sender_phone TEXT NOT NULL DEFAULT '',
    sender_name TEXT NOT NULL DEFAULT '',
    incoming_text TEXT NOT NULL,
    reply_text TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'simulator',
    delivery_status TEXT NOT NULL DEFAULT 'drafted',
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_whatsapp_logs_user ON whatsapp_logs(user_id, created_at DESC);
`);

// Safe migration for existing databases
const userMigrations = [
  'ALTER TABLE users ADD COLUMN youtube_bonus_claimed INTEGER NOT NULL DEFAULT 0;',
  'ALTER TABLE users ADD COLUMN has_purchased_credits INTEGER NOT NULL DEFAULT 0;',
  'ALTER TABLE users ADD COLUMN referral_code TEXT;',
  'ALTER TABLE users ADD COLUMN referred_by TEXT;',
  'ALTER TABLE users ADD COLUMN referrals_count INTEGER NOT NULL DEFAULT 0;',
  'ALTER TABLE users ADD COLUMN referral_credits_earned INTEGER NOT NULL DEFAULT 0;',
  "ALTER TABLE users ADD COLUMN auth_provider TEXT NOT NULL DEFAULT 'password';",
  'ALTER TABLE users ADD COLUMN provider_user_id TEXT;',
];
for (const sql of userMigrations) {
  try {
    db.exec(sql);
  } catch {
    // Column already exists
  }
}

try {
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_referral_code ON users(referral_code);');
} catch {
  // Index already exists
}

export const PRIMARY_ADMIN_EMAIL = 'hunzalam230@gmail.com';
export const DESIGNATED_ADMIN_EMAILS = ['hunzalam230@gmail.com', 'hunzalam72@gmail.com'];
export const REFERRAL_REWARD_CREDITS = 30;

export function isDesignatedAdminEmail(email: string): boolean {
  const norm = email.toLowerCase().trim();
  const envAdmin = process.env.ADMIN_EMAIL?.toLowerCase().trim();
  return DESIGNATED_ADMIN_EMAILS.includes(norm) || (Boolean(envAdmin) && norm === envAdmin);
}

function generateReferralCode(): string {
  return `HSN-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

// Backfill referral codes for any existing users & ensure designated admin emails have admin role
{
  const missingCodeUsers = db.prepare("SELECT id FROM users WHERE referral_code IS NULL OR referral_code = ''").all() as Array<{ id: string }>;
  for (const row of missingCodeUsers) {
    let assigned = false;
    for (let i = 0; i < 6 && !assigned; i++) {
      try {
        db.prepare('UPDATE users SET referral_code = ? WHERE id = ?').run(generateReferralCode(), row.id);
        assigned = true;
      } catch {
        // Retry on rare collision
      }
    }
  }
  for (const adminEmail of DESIGNATED_ADMIN_EMAILS) {
    db.prepare("UPDATE users SET role = 'admin' WHERE LOWER(email) = ? AND role != 'admin'").run(adminEmail);
  }
}

export interface DbUserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: string;
  credits: number;
  plan: string;
  language: string;
  theme: string;
  disabled: number;
  youtube_bonus_claimed: number;
  has_purchased_credits: number;
  referral_code: string | null;
  referred_by: string | null;
  referrals_count: number;
  referral_credits_earned: number;
  created_at: string;
  last_login_at: string | null;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

export function sanitizeUser(row: DbUserRow) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role === 'admin' ? 'admin' : 'user',
    credits: Number(row.credits),
    plan: row.plan,
    language: row.language === 'ur' ? 'ur' : 'en',
    theme: row.theme === 'light' ? 'light' : 'dark',
    disabled: Boolean(row.disabled),
    youtubeBonusClaimed: Boolean(row.youtube_bonus_claimed),
    hasPurchasedCredits: Boolean(row.has_purchased_credits),
    referralCode: row.referral_code || '',
    referralsCount: Number(row.referrals_count || 0),
    referralCreditsEarned: Number(row.referral_credits_earned || 0),
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
  };
}

export function getUserById(id: string): DbUserRow | undefined {
  const stmt = db.prepare('SELECT * FROM users WHERE id = ?');
  return stmt.get(id) as DbUserRow | undefined;
}

export function getUserByEmail(email: string): DbUserRow | undefined {
  const stmt = db.prepare('SELECT * FROM users WHERE email = ?');
  return stmt.get(email.toLowerCase().trim()) as DbUserRow | undefined;
}

export function getUserByReferralCode(code: string): DbUserRow | undefined {
  const cleaned = code.trim().toUpperCase();
  if (!cleaned) return undefined;
  const stmt = db.prepare('SELECT * FROM users WHERE UPPER(referral_code) = ?');
  return stmt.get(cleaned) as DbUserRow | undefined;
}

export function createUser(name: string, email: string, password: string): DbUserRow {
  return registerUserWithReferral({ name, email, password }).user;
}

export function registerUserWithReferral(params: {
  name: string;
  email: string;
  password: string;
  referralCode?: string;
}): { user: DbUserRow; referralApplied: boolean; referrerName?: string } {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const passwordHash = hashPassword(params.password);
  const normalizedEmail = params.email.toLowerCase().trim();
  const role = isDesignatedAdminEmail(normalizedEmail) ? 'admin' : 'user';
  const cleanedRefCode = (params.referralCode || '').trim().toUpperCase();

  db.exec('BEGIN IMMEDIATE;');
  try {
    let referrer: DbUserRow | undefined;
    if (cleanedRefCode) {
      const candidate = getUserByReferralCode(cleanedRefCode);
      if (candidate && !candidate.disabled && candidate.email.toLowerCase() !== normalizedEmail) {
        referrer = candidate;
      }
    }

    let ownCode = generateReferralCode();
    for (let i = 0; i < 6; i++) {
      if (!getUserByReferralCode(ownCode)) break;
      ownCode = generateReferralCode();
    }

    db.prepare(
      `INSERT INTO users (
         id, name, email, password_hash, role, credits, plan, language, theme, disabled,
         youtube_bonus_claimed, has_purchased_credits, referral_code, referred_by,
         referrals_count, referral_credits_earned, created_at, last_login_at
       ) VALUES (?, ?, ?, ?, ?, 100, 'free', 'en', 'dark', 0, 0, 0, ?, ?, 0, 0, ?, ?)`
    ).run(
      id,
      params.name.trim(),
      normalizedEmail,
      passwordHash,
      role,
      ownCode,
      referrer ? referrer.id : null,
      now,
      now
    );

    if (referrer) {
      db.prepare(
        `UPDATE users
         SET credits = credits + ?, referrals_count = referrals_count + 1, referral_credits_earned = referral_credits_earned + ?
         WHERE id = ? AND disabled = 0`
      ).run(REFERRAL_REWARD_CREDITS, REFERRAL_REWARD_CREDITS, referrer.id);

      recordUsageLog({
        userId: referrer.id,
        guestIpHash: null,
        toolId: 'referral-bonus',
        toolName: `Referral Bonus (+${REFERRAL_REWARD_CREDITS} Credits)`,
        creditsCost: -REFERRAL_REWARD_CREDITS,
        status: 'success',
        modelUsed: normalizedEmail,
      });
    }

    db.exec('COMMIT;');
    return {
      user: getUserById(id)!,
      referralApplied: Boolean(referrer),
      referrerName: referrer?.name,
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // Ignore rollback error
    }
    throw err;
  }
}

export function findOrCreateOAuthUser(params: {
  provider: 'google' | 'facebook';
  providerUserId: string;
  email: string;
  name: string;
  referralCode?: string;
}): DbUserRow {
  const normalizedEmail = params.email.toLowerCase().trim();
  const now = new Date().toISOString();

  let existing = db
    .prepare('SELECT * FROM users WHERE auth_provider = ? AND provider_user_id = ?')
    .get(params.provider, params.providerUserId) as unknown as DbUserRow | undefined;

  if (!existing && normalizedEmail) {
    existing = getUserByEmail(normalizedEmail);
  }

  if (existing) {
    const promotedRole = isDesignatedAdminEmail(existing.email) ? 'admin' : existing.role;
    db.prepare(
      `UPDATE users
       SET role = ?,
           auth_provider = CASE WHEN auth_provider = 'password' THEN ? ELSE auth_provider END,
           provider_user_id = COALESCE(provider_user_id, ?),
           last_login_at = ?
       WHERE id = ?`
    ).run(promotedRole, params.provider, params.providerUserId, now, existing.id);
    return getUserById(existing.id)!;
  }

  const randomPassword = crypto.randomBytes(32).toString('hex');
  const { user } = registerUserWithReferral({
    name: params.name.trim() || (params.provider === 'google' ? 'Google User' : 'Facebook User'),
    email: normalizedEmail,
    password: randomPassword,
    referralCode: params.referralCode,
  });

  db.prepare('UPDATE users SET auth_provider = ?, provider_user_id = ? WHERE id = ?').run(
    params.provider,
    params.providerUserId,
    user.id
  );
  return getUserById(user.id)!;
}

export function claimYouTubeBonusAtomic(userId: string): boolean {
  const stmt = db.prepare(
    'UPDATE users SET credits = credits + 50, youtube_bonus_claimed = 1 WHERE id = ? AND youtube_bonus_claimed = 0 AND disabled = 0'
  );
  const result = stmt.run(userId);
  return result.changes > 0;
}

export function deductCreditsAtomic(userId: string, cost: number): boolean {
  if (cost <= 0) return true;
  const stmt = db.prepare(
    'UPDATE users SET credits = credits - ? WHERE id = ? AND credits >= ? AND disabled = 0'
  );
  const result = stmt.run(cost, userId, cost);
  return result.changes > 0;
}

export const GAME_DAILY_NET_GAIN_CAP = 2000;
export const GAME_MAX_SINGLE_DELTA = 1000;

export interface GameLedgerRow {
  id: string;
  user_id: string;
  game_id: string;
  kind: string;
  delta: number;
  balance_after: number;
  note: string;
  created_at: string;
}

export function applyGameCreditDeltaAtomic(params: {
  userId: string;
  gameId: string;
  kind: 'win' | 'loss' | 'stake' | 'refund' | 'reward';
  delta: number;
  note?: string;
  enforceDailyCap?: boolean;
}):
  | { ok: true; appliedDelta: number; creditsRemaining: number; dailyNet: number; capped: boolean }
  | { ok: false; status: number; error: string; creditsRemaining: number } {
  const { userId, gameId, kind, note = '', enforceDailyCap = true } = params;
  const rawDelta = Math.trunc(params.delta);
  if (!Number.isFinite(rawDelta) || Math.abs(rawDelta) > GAME_MAX_SINGLE_DELTA) {
    const cur = getUserById(userId);
    return {
      ok: false,
      status: 400,
      error: 'Invalid credit amount.',
      creditsRemaining: cur ? cur.credits : 0,
    };
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const userRow = db
      .prepare('SELECT id, credits, disabled FROM users WHERE id = ?')
      .get(userId) as { id: string; credits: number; disabled: number } | undefined;
    if (!userRow || userRow.disabled === 1) {
      db.exec('ROLLBACK');
      return { ok: false, status: 403, error: 'Account unavailable.', creditsRemaining: 0 };
    }

    const todayPrefix = new Date().toISOString().slice(0, 10);
    const dailyRow = db
      .prepare(
        'SELECT COALESCE(SUM(delta), 0) as net FROM game_ledger WHERE user_id = ? AND substr(created_at, 1, 10) = ?'
      )
      .get(userId, todayPrefix) as { net: number };
    const currentDailyNet = Number(dailyRow?.net || 0);

    let appliedDelta = rawDelta;
    let capped = false;

    if (appliedDelta < 0) {
      const cost = -appliedDelta;
      if (userRow.credits < cost) {
        db.exec('ROLLBACK');
        return {
          ok: false,
          status: 402,
          error: `Insufficient credits (${userRow.credits}). Need ${cost} credits.`,
          creditsRemaining: userRow.credits,
        };
      }
    } else if (appliedDelta > 0 && enforceDailyCap) {
      const remainingAllowance = Math.max(0, GAME_DAILY_NET_GAIN_CAP - currentDailyNet);
      if (appliedDelta > remainingAllowance) {
        appliedDelta = remainingAllowance;
        capped = true;
      }
    }

    const newBalance = Math.max(0, userRow.credits + appliedDelta);
    if (appliedDelta !== 0) {
      db.prepare('UPDATE users SET credits = ? WHERE id = ?').run(newBalance, userId);
      db.prepare(
        `INSERT INTO game_ledger (id, user_id, game_id, kind, delta, balance_after, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        userId,
        gameId.slice(0, 40),
        kind,
        appliedDelta,
        newBalance,
        note.slice(0, 140),
        new Date().toISOString()
      );
    }

    db.exec('COMMIT');
    return {
      ok: true,
      appliedDelta,
      creditsRemaining: newBalance,
      dailyNet: currentDailyNet + appliedDelta,
      capped,
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback failure
    }
    throw err;
  }
}

export function getGameLedgerSummary(userId: string, limit = 25) {
  const userRow = getUserById(userId);
  const todayPrefix = new Date().toISOString().slice(0, 10);
  const dailyRow = db
    .prepare(
      'SELECT COALESCE(SUM(delta), 0) as net FROM game_ledger WHERE user_id = ? AND substr(created_at, 1, 10) = ?'
    )
    .get(userId, todayPrefix) as { net: number };
  const safeLimit = Math.max(1, Math.min(100, Math.trunc(limit)));
  const rows = db
    .prepare(
      `SELECT id, game_id, kind, delta, balance_after, note, created_at
       FROM game_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`
    )
    .all(userId, safeLimit) as Array<{
    id: string;
    game_id: string;
    kind: string;
    delta: number;
    balance_after: number;
    note: string;
    created_at: string;
  }>;

  return {
    creditsRemaining: userRow ? userRow.credits : 0,
    dailyNet: Number(dailyRow?.net || 0),
    dailyCap: GAME_DAILY_NET_GAIN_CAP,
    entries: rows.map((r) => ({
      id: r.id,
      gameId: r.game_id,
      kind: r.kind,
      delta: r.delta,
      balanceAfter: r.balance_after,
      note: r.note,
      createdAt: r.created_at,
    })),
  };
}

export function recordUsageLog(params: {
  userId: string | null;
  guestIpHash: string | null;
  toolId: string;
  toolName: string;
  creditsCost: number;
  status: 'success' | 'error';
  modelUsed: string;
}) {
  const stmt = db.prepare(
    `INSERT INTO usage_logs (id, user_id, guest_ip_hash, tool_id, tool_name, credits_cost, status, model_used, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  stmt.run(
    crypto.randomUUID(),
    params.userId,
    params.guestIpHash,
    params.toolId,
    params.toolName,
    params.creditsCost,
    params.status,
    params.modelUsed,
    new Date().toISOString()
  );
}

export function getConfigValue(key: string): string | null {
  const stmt = db.prepare('SELECT value FROM app_config WHERE key = ?');
  const row = stmt.get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

export function setConfigValue(key: string, value: string) {
  const now = new Date().toISOString();
  const stmt = db.prepare(
    `INSERT INTO app_config (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  );
  stmt.run(key, value, now);
}

export interface DbPaymentRequestRow {
  id: string;
  user_id: string;
  method: string;
  account_title: string;
  account_number: string;
  credits_requested: number;
  amount_pkr: number;
  sender_number: string;
  transaction_id: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string | null;
  created_at: string;
  reviewed_at: string | null;
  user_name?: string;
  user_email?: string;
}

export function formatPaymentRequest(row: DbPaymentRequestRow) {
  return {
    id: row.id,
    userId: row.user_id,
    userName: row.user_name,
    userEmail: row.user_email,
    method: row.method === 'easypaisa' ? 'easypaisa' : 'jazzcash',
    accountTitle: row.account_title,
    accountNumber: row.account_number,
    creditsRequested: Number(row.credits_requested),
    amountPkr: Number(row.amount_pkr),
    senderNumber: row.sender_number,
    transactionId: row.transaction_id,
    status: row.status,
    adminNote: row.admin_note,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
  };
}

export function approvePaymentRequestAtomic(
  requestId: string,
  adminNote: string | null,
): { ok: true; request: DbPaymentRequestRow } | { ok: false; reason: string } {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const existing = db
      .prepare('SELECT * FROM payment_requests WHERE id = ?')
      .get(requestId) as unknown as DbPaymentRequestRow | undefined;

    if (!existing) {
      db.exec('ROLLBACK;');
      return { ok: false, reason: 'Payment request not found.' };
    }
    if (existing.status !== 'pending') {
      db.exec('ROLLBACK;');
      return { ok: false, reason: `Payment request is already ${existing.status}.` };
    }

    const now = new Date().toISOString();
    const updReq = db
      .prepare(
        `UPDATE payment_requests
         SET status = 'approved', admin_note = ?, reviewed_at = ?
         WHERE id = ? AND status = 'pending'`
      )
      .run(adminNote, now, requestId);

    if (updReq.changes === 0) {
      db.exec('ROLLBACK;');
      return { ok: false, reason: 'Payment request could not be updated.' };
    }

    const updUser = db
      .prepare('UPDATE users SET credits = credits + ?, has_purchased_credits = 1 WHERE id = ?')
      .run(existing.credits_requested, existing.user_id);

    if (updUser.changes === 0) {
      db.exec('ROLLBACK;');
      return { ok: false, reason: 'Associated user account not found.' };
    }

    const providerLabel = existing.method === 'easypaisa' ? 'Easypaisa' : 'JazzCash';
    recordUsageLog({
      userId: existing.user_id,
      guestIpHash: null,
      toolId: 'credit-topup',
      toolName: `Credit Top-Up (${providerLabel})`,
      creditsCost: -Number(existing.credits_requested),
      status: 'success',
      modelUsed: `TID:${existing.transaction_id}`,
    });

    db.exec('COMMIT;');
    const updated = db
      .prepare('SELECT * FROM payment_requests WHERE id = ?')
      .get(requestId) as unknown as DbPaymentRequestRow;
    return { ok: true, request: updated };
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // Ignore rollback error
    }
    throw err;
  }
}

export function rejectPaymentRequestAtomic(
  requestId: string,
  adminNote: string | null,
): { ok: true; request: DbPaymentRequestRow } | { ok: false; reason: string } {
  const existing = db
    .prepare('SELECT * FROM payment_requests WHERE id = ?')
    .get(requestId) as unknown as DbPaymentRequestRow | undefined;

  if (!existing) {
    return { ok: false, reason: 'Payment request not found.' };
  }
  if (existing.status !== 'pending') {
    return { ok: false, reason: `Payment request is already ${existing.status}.` };
  }

  const now = new Date().toISOString();
  const upd = db
    .prepare(
      `UPDATE payment_requests
       SET status = 'rejected', admin_note = ?, reviewed_at = ?
       WHERE id = ? AND status = 'pending'`
    )
    .run(adminNote, now, requestId);

  if (upd.changes === 0) {
    return { ok: false, reason: 'Payment request is already processed.' };
  }

  const updated = db
    .prepare('SELECT * FROM payment_requests WHERE id = ?')
    .get(requestId) as unknown as DbPaymentRequestRow;
  return { ok: true, request: updated };
}

export interface DbDirectMessageRow {
  id: string;
  sender_id: string;
  recipient_id: string;
  content: string;
  created_at: string;
  read_at: string | null;
}

export function formatDirectMessage(row: DbDirectMessageRow) {
  return {
    id: row.id,
    senderId: row.sender_id,
    recipientId: row.recipient_id,
    content: row.content,
    createdAt: row.created_at,
    readAt: row.read_at,
  };
}

export function saveDirectMessage(params: {
  senderId: string;
  recipientId: string;
  content: string;
}): DbDirectMessageRow {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO direct_messages (id, sender_id, recipient_id, content, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(id, params.senderId, params.recipientId, params.content, now);
  return {
    id,
    sender_id: params.senderId,
    recipient_id: params.recipientId,
    content: params.content,
    created_at: now,
    read_at: null,
  };
}

export function getDirectMessagesBetween(userId: string, peerId: string, limit = 150): DbDirectMessageRow[] {
  const rows = db
    .prepare(
      `SELECT id, sender_id, recipient_id, content, created_at, read_at
       FROM direct_messages
       WHERE (sender_id = ? AND recipient_id = ?)
          OR (sender_id = ? AND recipient_id = ?)
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(userId, peerId, peerId, userId, Math.max(1, Math.min(300, limit))) as unknown as DbDirectMessageRow[];
  return rows.reverse();
}

export function markConversationRead(userId: string, peerId: string): void {
  const now = new Date().toISOString();
  db.prepare(
    'UPDATE direct_messages SET read_at = ? WHERE recipient_id = ? AND sender_id = ? AND read_at IS NULL'
  ).run(now, userId, peerId);
}

export function listDirectoryUsersFor(currentUserId: string, query = ''): Array<{
  id: string;
  name: string;
  email: string;
  lastMessage: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
}> {
  const q = query.trim().toLowerCase();
  const like = `%${q}%`;
  const users = (
    q
      ? db
          .prepare(
            `SELECT id, name, email
             FROM users
             WHERE id != ? AND disabled = 0
               AND (LOWER(name) LIKE ? OR LOWER(email) LIKE ?)
             ORDER BY last_login_at DESC, created_at DESC
             LIMIT 60`
          )
          .all(currentUserId, like, like)
      : db
          .prepare(
            `SELECT id, name, email
             FROM users
             WHERE id != ? AND disabled = 0
             ORDER BY last_login_at DESC, created_at DESC
             LIMIT 60`
          )
          .all(currentUserId)
  ) as unknown as Array<{ id: string; name: string; email: string }>;

  const lastMsgStmt = db.prepare(
    `SELECT content, created_at
     FROM direct_messages
     WHERE (sender_id = ? AND recipient_id = ?)
        OR (sender_id = ? AND recipient_id = ?)
     ORDER BY created_at DESC
     LIMIT 1`
  );
  const unreadStmt = db.prepare(
    `SELECT COUNT(*) as cnt
     FROM direct_messages
     WHERE sender_id = ? AND recipient_id = ? AND read_at IS NULL`
  );

  return users.map((u) => {
    const last = lastMsgStmt.get(currentUserId, u.id, u.id, currentUserId) as
      | { content: string; created_at: string }
      | undefined;
    const unread = unreadStmt.get(u.id, currentUserId) as { cnt: number };
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      lastMessage: last?.content || null,
      lastMessageAt: last?.created_at || null,
      unreadCount: unread?.cnt || 0,
    };
  });
}

export interface DbScheduledPostRow {
  id: string;
  user_id: string;
  title: string;
  topic: string;
  platforms_json: string;
  caption: string;
  hashtags: string;
  video_prompt: string;
  best_time: string;
  schedule_type: string;
  scheduled_for: string | null;
  language: string;
  status: string;
  created_at: string;
}

export function formatScheduledPost(row: DbScheduledPostRow) {
  let platforms: string[] = [];
  try {
    const parsed = JSON.parse(row.platforms_json);
    if (Array.isArray(parsed)) platforms = parsed.map(String);
  } catch {
    platforms = [];
  }
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    topic: row.topic,
    platforms,
    caption: row.caption,
    hashtags: row.hashtags,
    videoPrompt: row.video_prompt,
    bestTime: row.best_time,
    scheduleType: row.schedule_type,
    scheduledFor: row.scheduled_for,
    language: row.language === 'en' ? 'en' : 'ur',
    status: row.status,
    createdAt: row.created_at,
  };
}

export function createScheduledPost(params: {
  userId: string;
  title: string;
  topic: string;
  platforms: string[];
  caption: string;
  hashtags: string;
  videoPrompt: string;
  bestTime: string;
  scheduleType: string;
  scheduledFor: string | null;
  language: 'en' | 'ur';
  status?: string;
}): DbScheduledPostRow {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const platformsJson = JSON.stringify(params.platforms);
  const status = params.status || 'scheduled';
  db.prepare(
    `INSERT INTO scheduled_posts
     (id, user_id, title, topic, platforms_json, caption, hashtags, video_prompt, best_time, schedule_type, scheduled_for, language, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.userId,
    params.title,
    params.topic,
    platformsJson,
    params.caption,
    params.hashtags,
    params.videoPrompt,
    params.bestTime,
    params.scheduleType,
    params.scheduledFor,
    params.language,
    status,
    now
  );
  return {
    id,
    user_id: params.userId,
    title: params.title,
    topic: params.topic,
    platforms_json: platformsJson,
    caption: params.caption,
    hashtags: params.hashtags,
    video_prompt: params.videoPrompt,
    best_time: params.bestTime,
    schedule_type: params.scheduleType,
    scheduled_for: params.scheduledFor,
    language: params.language,
    status,
    created_at: now,
  };
}

export function listScheduledPosts(userId: string): DbScheduledPostRow[] {
  return db
    .prepare('SELECT * FROM scheduled_posts WHERE user_id = ? ORDER BY created_at DESC LIMIT 100')
    .all(userId) as unknown as DbScheduledPostRow[];
}

export function updateScheduledPostStatus(userId: string, postId: string, status: string): boolean {
  const res = db
    .prepare('UPDATE scheduled_posts SET status = ? WHERE id = ? AND user_id = ?')
    .run(status, postId, userId);
  return res.changes > 0;
}

export function deleteScheduledPost(userId: string, postId: string): boolean {
  const res = db.prepare('DELETE FROM scheduled_posts WHERE id = ? AND user_id = ?').run(postId, userId);
  return res.changes > 0;
}

// ==========================================
// Published Public Websites & Apps
// ==========================================
export interface DbPublishedSiteRow {
  id: string;
  slug: string;
  user_id: string;
  author_name?: string;
  kind: string;
  title: string;
  category: string;
  summary: string;
  html: string;
  views: number;
  is_public: number;
  created_at: string;
  updated_at: string;
}

export function formatPublishedSiteSummary(row: Omit<DbPublishedSiteRow, 'html'>) {
  return {
    id: row.id,
    slug: row.slug,
    userId: row.user_id,
    authorName: row.author_name || 'Creator',
    kind: row.kind === 'app' ? 'app' : 'website',
    title: row.title,
    category: row.category,
    summary: row.summary,
    views: Number(row.views || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function makeSlugBase(title: string, kind: 'website' | 'app'): string {
  const clean = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return clean || (kind === 'app' ? 'app' : 'site');
}

export function publishSite(params: {
  userId: string;
  kind: 'website' | 'app';
  title: string;
  category: string;
  summary: string;
  html: string;
  existingId?: string;
}): DbPublishedSiteRow {
  const now = new Date().toISOString();
  if (params.existingId) {
    const existing = db
      .prepare('SELECT * FROM published_sites WHERE id = ? AND user_id = ?')
      .get(params.existingId, params.userId) as unknown as DbPublishedSiteRow | undefined;
    if (existing) {
      db.prepare(
        `UPDATE published_sites
         SET title = ?, category = ?, summary = ?, html = ?, kind = ?, is_public = 1, updated_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(
        params.title,
        params.category,
        params.summary,
        params.html,
        params.kind,
        now,
        existing.id,
        params.userId
      );
      return {
        ...existing,
        title: params.title,
        category: params.category,
        summary: params.summary,
        html: params.html,
        kind: params.kind,
        is_public: 1,
        updated_at: now,
      };
    }
  }

  const id = crypto.randomUUID();
  const base = makeSlugBase(params.title, params.kind);
  const rand = crypto.randomBytes(3).toString('hex');
  const slug = `${base}-${rand}`;

  db.prepare(
    `INSERT INTO published_sites
     (id, slug, user_id, kind, title, category, summary, html, views, is_public, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)`
  ).run(id, slug, params.userId, params.kind, params.title, params.category, params.summary, params.html, now, now);

  return {
    id,
    slug,
    user_id: params.userId,
    kind: params.kind,
    title: params.title,
    category: params.category,
    summary: params.summary,
    html: params.html,
    views: 0,
    is_public: 1,
    created_at: now,
    updated_at: now,
  };
}

export function listPublicSites(params: { q?: string; kind?: string; category?: string }): Array<Omit<DbPublishedSiteRow, 'html'>> {
  const conditions: string[] = ['ps.is_public = 1'];
  const values: (string | number)[] = [];

  if (params.kind === 'website' || params.kind === 'app') {
    conditions.push('ps.kind = ?');
    values.push(params.kind);
  }
  if (params.category && params.category !== 'All') {
    conditions.push('ps.category = ?');
    values.push(params.category);
  }
  if (params.q && params.q.trim()) {
    const like = `%${params.q.trim().toLowerCase()}%`;
    conditions.push('(LOWER(ps.title) LIKE ? OR LOWER(ps.summary) LIKE ? OR LOWER(ps.category) LIKE ?)');
    values.push(like, like, like);
  }

  const sql = `SELECT ps.id, ps.slug, ps.user_id, u.name as author_name, ps.kind, ps.title, ps.category, ps.summary, ps.views, ps.is_public, ps.created_at, ps.updated_at
               FROM published_sites ps
               LEFT JOIN users u ON u.id = ps.user_id
               WHERE ${conditions.join(' AND ')}
               ORDER BY ps.updated_at DESC
               LIMIT 100`;
  return db.prepare(sql).all(...values) as unknown as Array<Omit<DbPublishedSiteRow, 'html'>>;
}

export function listUserPublishedSites(userId: string): Array<Omit<DbPublishedSiteRow, 'html'>> {
  return db
    .prepare(
      `SELECT ps.id, ps.slug, ps.user_id, u.name as author_name, ps.kind, ps.title, ps.category, ps.summary, ps.views, ps.is_public, ps.created_at, ps.updated_at
       FROM published_sites ps
       LEFT JOIN users u ON u.id = ps.user_id
       WHERE ps.user_id = ?
       ORDER BY ps.updated_at DESC
       LIMIT 100`
    )
    .all(userId) as unknown as Array<Omit<DbPublishedSiteRow, 'html'>>;
}

export function getPublicSiteBySlug(slug: string, incrementView = false): DbPublishedSiteRow | undefined {
  const row = db
    .prepare('SELECT * FROM published_sites WHERE slug = ? AND is_public = 1')
    .get(slug) as unknown as DbPublishedSiteRow | undefined;
  if (row && incrementView) {
    db.prepare('UPDATE published_sites SET views = views + 1 WHERE id = ?').run(row.id);
    row.views = Number(row.views || 0) + 1;
  }
  return row;
}

export function deletePublishedSite(userId: string, siteId: string, isAdmin = false): boolean {
  const res = isAdmin
    ? db.prepare('DELETE FROM published_sites WHERE id = ?').run(siteId)
    : db.prepare('DELETE FROM published_sites WHERE id = ? AND user_id = ?').run(siteId, userId);
  return res.changes > 0;
}

// ==========================================
// VPN Subscription Orders (JazzCash / Easypaisa)
// ==========================================
export interface DbVpnOrderRow {
  id: string;
  user_id: string;
  user_name?: string;
  user_email?: string;
  plan_id: string;
  plan_name: string;
  duration_days: number;
  amount_pkr: number;
  preferred_region: string;
  method: string;
  account_title: string;
  account_number: string;
  sender_number: string;
  transaction_id: string;
  status: string;
  assigned_region: string | null;
  activation_key: string | null;
  admin_note: string | null;
  expires_at: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export function formatVpnOrder(row: DbVpnOrderRow) {
  return {
    id: row.id,
    userId: row.user_id,
    userName: row.user_name,
    userEmail: row.user_email,
    planId: row.plan_id,
    planName: row.plan_name,
    durationDays: Number(row.duration_days),
    amountPkr: Number(row.amount_pkr),
    preferredRegion: row.preferred_region,
    method: row.method === 'easypaisa' ? 'easypaisa' : 'jazzcash',
    accountTitle: row.account_title,
    accountNumber: row.account_number,
    senderNumber: row.sender_number,
    transactionId: row.transaction_id,
    status: row.status as 'pending' | 'active' | 'rejected',
    assignedRegion: row.assigned_region,
    activationKey: row.activation_key,
    adminNote: row.admin_note,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
  };
}

export function createVpnOrder(params: {
  userId: string;
  planId: string;
  planName: string;
  durationDays: number;
  amountPkr: number;
  preferredRegion: string;
  method: 'jazzcash' | 'easypaisa';
  accountTitle: string;
  accountNumber: string;
  senderNumber: string;
  transactionId: string;
}): DbVpnOrderRow {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO vpn_orders
     (id, user_id, plan_id, plan_name, duration_days, amount_pkr, preferred_region, method, account_title, account_number, sender_number, transaction_id, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
  ).run(
    id,
    params.userId,
    params.planId,
    params.planName,
    params.durationDays,
    params.amountPkr,
    params.preferredRegion,
    params.method,
    params.accountTitle,
    params.accountNumber,
    params.senderNumber,
    params.transactionId,
    now
  );
  return {
    id,
    user_id: params.userId,
    plan_id: params.planId,
    plan_name: params.planName,
    duration_days: params.durationDays,
    amount_pkr: params.amountPkr,
    preferred_region: params.preferredRegion,
    method: params.method,
    account_title: params.accountTitle,
    account_number: params.accountNumber,
    sender_number: params.senderNumber,
    transaction_id: params.transactionId,
    status: 'pending',
    assigned_region: null,
    activation_key: null,
    admin_note: null,
    expires_at: null,
    created_at: now,
    reviewed_at: null,
  };
}

export function listUserVpnOrders(userId: string): DbVpnOrderRow[] {
  return db
    .prepare('SELECT * FROM vpn_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
    .all(userId) as unknown as DbVpnOrderRow[];
}

export function listAllVpnOrdersAdmin(): DbVpnOrderRow[] {
  return db
    .prepare(
      `SELECT vo.*, u.name as user_name, u.email as user_email
       FROM vpn_orders vo
       JOIN users u ON u.id = vo.user_id
       ORDER BY CASE WHEN vo.status = 'pending' THEN 0 ELSE 1 END, vo.created_at DESC
       LIMIT 100`
    )
    .all() as unknown as DbVpnOrderRow[];
}

export function decideVpnOrder(params: {
  orderId: string;
  decision: 'approve' | 'reject';
  assignedRegion?: string | null;
  activationKey?: string | null;
  adminNote?: string | null;
}): DbVpnOrderRow | null {
  const existing = db.prepare('SELECT * FROM vpn_orders WHERE id = ?').get(params.orderId) as unknown as
    | DbVpnOrderRow
    | undefined;
  if (!existing) return null;

  const now = new Date();
  const reviewedAt = now.toISOString();
  if (params.decision === 'approve') {
    const expiresAt = new Date(now.getTime() + Number(existing.duration_days) * 24 * 60 * 60 * 1000).toISOString();
    const region = (params.assignedRegion || existing.preferred_region || 'Global').slice(0, 80);
    const key = (params.activationKey || '').slice(0, 4000) || null;
    const note = (params.adminNote || 'Payment verified & VPN plan activated').slice(0, 300);
    db.prepare(
      `UPDATE vpn_orders
       SET status = 'active', assigned_region = ?, activation_key = ?, admin_note = ?, expires_at = ?, reviewed_at = ?
       WHERE id = ?`
    ).run(region, key, note, expiresAt, reviewedAt, existing.id);
    return db.prepare('SELECT * FROM vpn_orders WHERE id = ?').get(existing.id) as unknown as DbVpnOrderRow;
  }

  const note = (params.adminNote || 'TID not matched in receiver account').slice(0, 300);
  db.prepare(
    `UPDATE vpn_orders
     SET status = 'rejected', admin_note = ?, reviewed_at = ?
     WHERE id = ?`
  ).run(note, reviewedAt, existing.id);
  return db.prepare('SELECT * FROM vpn_orders WHERE id = ?').get(existing.id) as unknown as DbVpnOrderRow;
}

export interface DbWhatsAppConfigRow {
  user_id: string;
  enabled: number;
  phone_number_id: string;
  verify_token: string;
  access_token: string;
  display_name: string;
  tone: string;
  business_info: string;
  custom_instructions: string;
  blocked_keywords: string;
  updated_at: string;
}

export interface DbWhatsAppLogRow {
  id: string;
  user_id: string;
  sender_phone: string;
  sender_name: string;
  incoming_text: string;
  reply_text: string;
  source: string;
  delivery_status: string;
  created_at: string;
}

export function getWhatsAppConfig(userId: string): DbWhatsAppConfigRow | null {
  const row = db
    .prepare('SELECT * FROM whatsapp_configs WHERE user_id = ?')
    .get(userId) as unknown as DbWhatsAppConfigRow | undefined;
  return row || null;
}

export function getWhatsAppConfigByPhoneNumberId(phoneNumberId: string): DbWhatsAppConfigRow | null {
  const clean = phoneNumberId.trim();
  if (!clean) return null;
  const row = db
    .prepare('SELECT * FROM whatsapp_configs WHERE phone_number_id = ? LIMIT 1')
    .get(clean) as unknown as DbWhatsAppConfigRow | undefined;
  return row || null;
}

export function getWhatsAppConfigByVerifyToken(verifyToken: string): DbWhatsAppConfigRow | null {
  const clean = verifyToken.trim();
  if (!clean || clean.length < 6) return null;
  const row = db
    .prepare('SELECT * FROM whatsapp_configs WHERE verify_token = ? LIMIT 1')
    .get(clean) as unknown as DbWhatsAppConfigRow | undefined;
  return row || null;
}

export function upsertWhatsAppConfig(params: {
  userId: string;
  enabled: boolean;
  phoneNumberId: string;
  verifyToken: string;
  accessToken?: string | null; // undefined/empty preserves existing token
  clearAccessToken?: boolean;
  displayName: string;
  tone: string;
  businessInfo: string;
  customInstructions: string;
  blockedKeywords: string;
}): DbWhatsAppConfigRow {
  const existing = getWhatsAppConfig(params.userId);
  const now = new Date().toISOString();
  const nextAccessToken = params.clearAccessToken
    ? ''
    : params.accessToken && params.accessToken.trim().length > 0
      ? params.accessToken.trim()
      : existing?.access_token || '';
  const nextVerifyToken =
    params.verifyToken.trim() || existing?.verify_token || `hsai_${crypto.randomBytes(12).toString('hex')}`;

  db.prepare(
    `INSERT INTO whatsapp_configs (
       user_id, enabled, phone_number_id, verify_token, access_token,
       display_name, tone, business_info, custom_instructions, blocked_keywords, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       enabled = excluded.enabled,
       phone_number_id = excluded.phone_number_id,
       verify_token = excluded.verify_token,
       access_token = excluded.access_token,
       display_name = excluded.display_name,
       tone = excluded.tone,
       business_info = excluded.business_info,
       custom_instructions = excluded.custom_instructions,
       blocked_keywords = excluded.blocked_keywords,
       updated_at = excluded.updated_at`
  ).run(
    params.userId,
    params.enabled ? 1 : 0,
    params.phoneNumberId.trim().slice(0, 32),
    nextVerifyToken.slice(0, 128),
    nextAccessToken.slice(0, 1024),
    params.displayName.trim().slice(0, 80),
    params.tone.trim().slice(0, 32),
    params.businessInfo.trim().slice(0, 2000),
    params.customInstructions.trim().slice(0, 2000),
    params.blockedKeywords.trim().slice(0, 500),
    now
  );

  return getWhatsAppConfig(params.userId)!;
}

export function formatWhatsAppConfigPublic(row: DbWhatsAppConfigRow | null, fallbackName = '') {
  const token = row?.access_token || '';
  const tokenPreview = token.length > 8 ? `••••${token.slice(-4)}` : token.length > 0 ? '••••' : '';
  return {
    enabled: Boolean(row?.enabled),
    phoneNumberId: row?.phone_number_id || '',
    verifyToken: row?.verify_token || '',
    hasAccessToken: token.length > 0,
    tokenPreview,
    displayName: row?.display_name || fallbackName,
    tone: row?.tone || 'friendly',
    businessInfo: row?.business_info || '',
    customInstructions: row?.custom_instructions || '',
    blockedKeywords: row?.blocked_keywords || '',
    updatedAt: row?.updated_at || null,
  };
}

export function logWhatsAppMessage(params: {
  userId: string;
  senderPhone: string;
  senderName: string;
  incomingText: string;
  replyText: string;
  source: 'webhook' | 'simulator';
  deliveryStatus: string;
}): DbWhatsAppLogRow {
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO whatsapp_logs (
       id, user_id, sender_phone, sender_name, incoming_text, reply_text, source, delivery_status, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.userId,
    params.senderPhone.trim().slice(0, 40),
    params.senderName.trim().slice(0, 80),
    params.incomingText.slice(0, 3000),
    params.replyText.slice(0, 3000),
    params.source,
    params.deliveryStatus.slice(0, 40),
    createdAt
  );
  return {
    id,
    user_id: params.userId,
    sender_phone: params.senderPhone.trim().slice(0, 40),
    sender_name: params.senderName.trim().slice(0, 80),
    incoming_text: params.incomingText.slice(0, 3000),
    reply_text: params.replyText.slice(0, 3000),
    source: params.source,
    delivery_status: params.deliveryStatus.slice(0, 40),
    created_at: createdAt,
  };
}

export function listWhatsAppLogs(userId: string, limit = 50): DbWhatsAppLogRow[] {
  const safeLimit = Math.max(1, Math.min(200, Math.trunc(limit)));
  return db
    .prepare('SELECT * FROM whatsapp_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(userId, safeLimit) as unknown as DbWhatsAppLogRow[];
}

export function deleteWhatsAppLog(userId: string, logId: string): boolean {
  const result = db.prepare('DELETE FROM whatsapp_logs WHERE id = ? AND user_id = ?').run(logId, userId);
  return Number(result.changes || 0) > 0;
}

export interface DbSocialOrderRow {
  id: string;
  user_id: string;
  service_id: string;
  platform: string;
  service_name: string;
  target_link: string;
  quantity: number;
  amount_pkr: number;
  delivered_count: number;
  method: 'jazzcash' | 'easypaisa';
  account_title: string;
  account_number: string;
  sender_number: string;
  transaction_id: string;
  status: 'pending' | 'in_progress' | 'completed' | 'rejected';
  admin_note: string | null;
  created_at: string;
  reviewed_at: string | null;
  user_name?: string;
  user_email?: string;
}

export function formatSocialOrder(row: DbSocialOrderRow) {
  return {
    id: row.id,
    userId: row.user_id,
    userName: row.user_name,
    userEmail: row.user_email,
    serviceId: row.service_id,
    platform: row.platform,
    serviceName: row.service_name,
    targetLink: row.target_link,
    quantity: Number(row.quantity),
    amountPkr: Number(row.amount_pkr),
    deliveredCount: Number(row.delivered_count || 0),
    method: row.method,
    accountTitle: row.account_title,
    accountNumber: row.account_number,
    senderNumber: row.sender_number,
    transactionId: row.transaction_id,
    status: row.status,
    adminNote: row.admin_note,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
  };
}

export function createSocialOrder(params: {
  userId: string;
  serviceId: string;
  platform: string;
  serviceName: string;
  targetLink: string;
  quantity: number;
  amountPkr: number;
  method: 'jazzcash' | 'easypaisa';
  accountTitle: string;
  accountNumber: string;
  senderNumber: string;
  transactionId: string;
}): DbSocialOrderRow {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO social_orders
     (id, user_id, service_id, platform, service_name, target_link, quantity, amount_pkr, delivered_count, method, account_title, account_number, sender_number, transaction_id, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 'pending', ?)`
  ).run(
    id,
    params.userId,
    params.serviceId,
    params.platform,
    params.serviceName,
    params.targetLink,
    params.quantity,
    params.amountPkr,
    params.method,
    params.accountTitle,
    params.accountNumber,
    params.senderNumber,
    params.transactionId,
    now
  );
  return {
    id,
    user_id: params.userId,
    service_id: params.serviceId,
    platform: params.platform,
    service_name: params.serviceName,
    target_link: params.targetLink,
    quantity: params.quantity,
    amount_pkr: params.amountPkr,
    delivered_count: 0,
    method: params.method,
    account_title: params.accountTitle,
    account_number: params.accountNumber,
    sender_number: params.senderNumber,
    transaction_id: params.transactionId,
    status: 'pending',
    admin_note: null,
    created_at: now,
    reviewed_at: null,
  };
}

export function listUserSocialOrders(userId: string): DbSocialOrderRow[] {
  return db
    .prepare('SELECT * FROM social_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 100')
    .all(userId) as unknown as DbSocialOrderRow[];
}

export function listAllSocialOrdersAdmin(): DbSocialOrderRow[] {
  return db
    .prepare(
      `SELECT so.*, u.name as user_name, u.email as user_email
       FROM social_orders so
       JOIN users u ON u.id = so.user_id
       ORDER BY CASE WHEN so.status = 'pending' THEN 0 WHEN so.status = 'in_progress' THEN 1 ELSE 2 END, so.created_at DESC
       LIMIT 150`
    )
    .all() as unknown as DbSocialOrderRow[];
}

export function updateSocialOrderAdmin(params: {
  orderId: string;
  status: 'pending' | 'in_progress' | 'completed' | 'rejected';
  deliveredCount?: number;
  adminNote?: string | null;
}): DbSocialOrderRow | null {
  const existing = db
    .prepare('SELECT * FROM social_orders WHERE id = ?')
    .get(params.orderId) as unknown as DbSocialOrderRow | undefined;
  if (!existing) return null;

  const reviewedAt = new Date().toISOString();
  const nextDelivered =
    typeof params.deliveredCount === 'number' && Number.isFinite(params.deliveredCount)
      ? Math.max(0, Math.min(Number(existing.quantity), Math.round(params.deliveredCount)))
      : params.status === 'completed'
        ? Number(existing.quantity)
        : Number(existing.delivered_count || 0);
  const note =
    typeof params.adminNote === 'string' ? params.adminNote.trim().slice(0, 300) || null : existing.admin_note;

  db.prepare(
    `UPDATE social_orders
     SET status = ?, delivered_count = ?, admin_note = ?, reviewed_at = ?
     WHERE id = ?`
  ).run(params.status, nextDelivered, note, reviewedAt, existing.id);

  return db
    .prepare('SELECT * FROM social_orders WHERE id = ?')
    .get(existing.id) as unknown as DbSocialOrderRow;
}

// ==================== MARKETPLACE (BUY & SELL) ====================
export interface DbMarketplaceListingRow {
  id: string;
  seller_id: string;
  seller_name: string;
  title: string;
  description: string;
  category: string;
  condition: string;
  price_pkr: number;
  stock: number;
  city: string;
  seller_phone: string;
  accepted_methods_json: string;
  payment_account_title: string;
  payment_account_number: string;
  images_json: string;
  status: 'active' | 'paused' | 'sold' | 'hidden';
  views_count: number;
  created_at: string;
  updated_at: string;
}

export interface DbMarketplaceOrderRow {
  id: string;
  listing_id: string;
  listing_title: string;
  listing_image: string;
  buyer_id: string;
  seller_id: string;
  seller_name: string;
  seller_phone: string;
  buyer_name: string;
  buyer_phone: string;
  delivery_city: string;
  delivery_address: string;
  quantity: number;
  unit_price_pkr: number;
  total_pkr: number;
  payment_method: 'cod' | 'jazzcash' | 'easypaisa';
  transaction_id: string | null;
  buyer_note: string | null;
  status: 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';
  created_at: string;
  updated_at: string;
}

function safeParseStringArray(raw: string, fallback: string[]): string[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((v): v is string => typeof v === 'string');
    }
  } catch {
    // ignore malformed json
  }
  return fallback;
}

export function formatMarketplaceListing(row: DbMarketplaceListingRow) {
  const methods = safeParseStringArray(row.accepted_methods_json, ['cod']).filter(
    (m): m is 'cod' | 'jazzcash' | 'easypaisa' => m === 'cod' || m === 'jazzcash' || m === 'easypaisa'
  );
  return {
    id: row.id,
    sellerId: row.seller_id,
    sellerName: row.seller_name,
    title: row.title,
    description: row.description,
    category: row.category,
    condition: row.condition,
    pricePkr: Number(row.price_pkr),
    stock: Number(row.stock),
    city: row.city,
    sellerPhone: row.seller_phone,
    acceptedMethods: methods.length > 0 ? methods : ['cod'],
    paymentAccountTitle: row.payment_account_title,
    paymentAccountNumber: row.payment_account_number,
    images: safeParseStringArray(row.images_json, []),
    status: row.status,
    viewsCount: Number(row.views_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function formatMarketplaceOrder(row: DbMarketplaceOrderRow) {
  return {
    id: row.id,
    listingId: row.listing_id,
    listingTitle: row.listing_title,
    listingImage: row.listing_image,
    buyerId: row.buyer_id,
    sellerId: row.seller_id,
    sellerName: row.seller_name,
    sellerPhone: row.seller_phone,
    buyerName: row.buyer_name,
    buyerPhone: row.buyer_phone,
    deliveryCity: row.delivery_city,
    deliveryAddress: row.delivery_address,
    quantity: Number(row.quantity),
    unitPricePkr: Number(row.unit_price_pkr),
    totalPkr: Number(row.total_pkr),
    paymentMethod: row.payment_method,
    transactionId: row.transaction_id,
    buyerNote: row.buyer_note,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createMarketplaceListing(params: {
  sellerId: string;
  sellerName: string;
  title: string;
  description: string;
  category: string;
  condition: string;
  pricePkr: number;
  stock: number;
  city: string;
  sellerPhone: string;
  acceptedMethods: string[];
  paymentAccountTitle: string;
  paymentAccountNumber: string;
  images: string[];
}): DbMarketplaceListingRow {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const methodsJson = JSON.stringify(params.acceptedMethods);
  const imagesJson = JSON.stringify(params.images);
  db.prepare(
    `INSERT INTO marketplace_listings
     (id, seller_id, seller_name, title, description, category, condition, price_pkr, stock, city, seller_phone, accepted_methods_json, payment_account_title, payment_account_number, images_json, status, views_count, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 0, ?, ?)`
  ).run(
    id,
    params.sellerId,
    params.sellerName,
    params.title,
    params.description,
    params.category,
    params.condition,
    params.pricePkr,
    params.stock,
    params.city,
    params.sellerPhone,
    methodsJson,
    params.paymentAccountTitle,
    params.paymentAccountNumber,
    imagesJson,
    now,
    now
  );
  return db
    .prepare('SELECT * FROM marketplace_listings WHERE id = ?')
    .get(id) as unknown as DbMarketplaceListingRow;
}

export function listMarketplaceListings(filters: {
  category?: string;
  city?: string;
  condition?: string;
  q?: string;
  sort?: string;
}): DbMarketplaceListingRow[] {
  const clauses: string[] = ["status = 'active'"];
  const args: (string | number)[] = [];

  if (filters.category && filters.category !== 'all') {
    clauses.push('category = ?');
    args.push(filters.category);
  }
  if (filters.city && filters.city !== 'all') {
    clauses.push('city = ?');
    args.push(filters.city);
  }
  if (filters.condition && filters.condition !== 'all') {
    clauses.push('condition = ?');
    args.push(filters.condition);
  }
  if (filters.q && filters.q.trim().length > 0) {
    const like = `%${filters.q.trim().toLowerCase()}%`;
    clauses.push('(LOWER(title) LIKE ? OR LOWER(description) LIKE ? OR LOWER(city) LIKE ? OR LOWER(seller_name) LIKE ?)');
    args.push(like, like, like, like);
  }

  let orderBy = 'created_at DESC';
  if (filters.sort === 'price_asc') orderBy = 'price_pkr ASC, created_at DESC';
  else if (filters.sort === 'price_desc') orderBy = 'price_pkr DESC, created_at DESC';

  const sql = `SELECT * FROM marketplace_listings WHERE ${clauses.join(' AND ')} ORDER BY ${orderBy} LIMIT 120`;
  return db.prepare(sql).all(...args) as unknown as DbMarketplaceListingRow[];
}

export function getMarketplaceListingById(id: string): DbMarketplaceListingRow | null {
  const row = db
    .prepare('SELECT * FROM marketplace_listings WHERE id = ?')
    .get(id) as unknown as DbMarketplaceListingRow | undefined;
  return row ?? null;
}

export function incrementMarketplaceListingViews(id: string): void {
  db.prepare('UPDATE marketplace_listings SET views_count = views_count + 1 WHERE id = ?').run(id);
}

export function updateMarketplaceListing(
  id: string,
  updates: {
    title?: string;
    description?: string;
    pricePkr?: number;
    stock?: number;
    city?: string;
    condition?: string;
    status?: 'active' | 'paused' | 'sold' | 'hidden';
  }
): DbMarketplaceListingRow | null {
  const existing = getMarketplaceListingById(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  const nextTitle = updates.title ?? existing.title;
  const nextDesc = updates.description ?? existing.description;
  const nextPrice = updates.pricePkr ?? existing.price_pkr;
  const nextStock = updates.stock ?? existing.stock;
  const nextCity = updates.city ?? existing.city;
  const nextCondition = updates.condition ?? existing.condition;
  const nextStatus = updates.status ?? existing.status;

  db.prepare(
    `UPDATE marketplace_listings
     SET title = ?, description = ?, price_pkr = ?, stock = ?, city = ?, condition = ?, status = ?, updated_at = ?
     WHERE id = ?`
  ).run(nextTitle, nextDesc, nextPrice, nextStock, nextCity, nextCondition, nextStatus, now, id);

  return getMarketplaceListingById(id);
}

export function deleteMarketplaceListing(id: string): boolean {
  const result = db.prepare('DELETE FROM marketplace_listings WHERE id = ?').run(id);
  return Number(result.changes || 0) > 0;
}

export function listUserMarketplaceListings(sellerId: string): DbMarketplaceListingRow[] {
  return db
    .prepare('SELECT * FROM marketplace_listings WHERE seller_id = ? ORDER BY created_at DESC LIMIT 100')
    .all(sellerId) as unknown as DbMarketplaceListingRow[];
}

export function listBuyerMarketplaceOrders(buyerId: string): DbMarketplaceOrderRow[] {
  return db
    .prepare('SELECT * FROM marketplace_orders WHERE buyer_id = ? ORDER BY created_at DESC LIMIT 100')
    .all(buyerId) as unknown as DbMarketplaceOrderRow[];
}

export function listSellerMarketplaceOrders(sellerId: string): DbMarketplaceOrderRow[] {
  return db
    .prepare('SELECT * FROM marketplace_orders WHERE seller_id = ? ORDER BY created_at DESC LIMIT 100')
    .all(sellerId) as unknown as DbMarketplaceOrderRow[];
}

export function createMarketplaceOrderAtomic(params: {
  listingId: string;
  buyerId: string;
  buyerName: string;
  buyerPhone: string;
  deliveryCity: string;
  deliveryAddress: string;
  quantity: number;
  paymentMethod: 'cod' | 'jazzcash' | 'easypaisa';
  transactionId: string | null;
  buyerNote: string | null;
}): { ok: true; order: DbMarketplaceOrderRow } | { ok: false; status: number; error: string } {
  db.exec('BEGIN IMMEDIATE');
  try {
    const listing = db
      .prepare('SELECT * FROM marketplace_listings WHERE id = ?')
      .get(params.listingId) as unknown as DbMarketplaceListingRow | undefined;

    if (!listing || listing.status !== 'active') {
      db.exec('ROLLBACK');
      return { ok: false, status: 404, error: 'This item is no longer available for purchase.' };
    }
    if (listing.seller_id === params.buyerId) {
      db.exec('ROLLBACK');
      return { ok: false, status: 400, error: 'You cannot place an order on your own listing.' };
    }
    if (params.quantity < 1 || params.quantity > Number(listing.stock)) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        status: 409,
        error: `Only ${listing.stock} item(s) available in stock.`,
      };
    }

    const acceptedMethods = safeParseStringArray(listing.accepted_methods_json, ['cod']);
    if (!acceptedMethods.includes(params.paymentMethod)) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        status: 400,
        error: 'Selected payment method is not accepted by this seller.',
      };
    }

    const now = new Date().toISOString();
    const nextStock = Number(listing.stock) - params.quantity;
    const nextStatus = nextStock <= 0 ? 'sold' : 'active';
    const stockRes = db
      .prepare(
        `UPDATE marketplace_listings
         SET stock = ?, status = ?, updated_at = ?
         WHERE id = ? AND stock >= ? AND status = 'active'`
      )
      .run(nextStock, nextStatus, now, listing.id, params.quantity);

    if (Number(stockRes.changes || 0) === 0) {
      db.exec('ROLLBACK');
      return { ok: false, status: 409, error: 'Stock changed. Please refresh and try again.' };
    }

    // Authoritative server-side price calculation from DB listing
    const unitPricePkr = Number(listing.price_pkr);
    const totalPkr = unitPricePkr * params.quantity;
    const images = safeParseStringArray(listing.images_json, []);
    const firstImage = images[0] || '';
    const orderId = crypto.randomUUID();

    db.prepare(
      `INSERT INTO marketplace_orders
       (id, listing_id, listing_title, listing_image, buyer_id, seller_id, seller_name, seller_phone, buyer_name, buyer_phone, delivery_city, delivery_address, quantity, unit_price_pkr, total_pkr, payment_method, transaction_id, buyer_note, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
    ).run(
      orderId,
      listing.id,
      listing.title,
      firstImage,
      params.buyerId,
      listing.seller_id,
      listing.seller_name,
      listing.seller_phone,
      params.buyerName,
      params.buyerPhone,
      params.deliveryCity,
      params.deliveryAddress,
      params.quantity,
      unitPricePkr,
      totalPkr,
      params.paymentMethod,
      params.transactionId,
      params.buyerNote,
      now,
      now
    );

    const created = db
      .prepare('SELECT * FROM marketplace_orders WHERE id = ?')
      .get(orderId) as unknown as DbMarketplaceOrderRow;

    db.exec('COMMIT');
    return { ok: true, order: created };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}

export function getMarketplaceOrderById(id: string): DbMarketplaceOrderRow | null {
  const row = db
    .prepare('SELECT * FROM marketplace_orders WHERE id = ?')
    .get(id) as unknown as DbMarketplaceOrderRow | undefined;
  return row ?? null;
}

export function updateMarketplaceOrderStatusAtomic(params: {
  orderId: string;
  nextStatus: 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';
}): DbMarketplaceOrderRow | null {
  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = getMarketplaceOrderById(params.orderId);
    if (!existing) {
      db.exec('ROLLBACK');
      return null;
    }

    const now = new Date().toISOString();
    const transitioningToCancelled = existing.status !== 'cancelled' && params.nextStatus === 'cancelled';

    db.prepare('UPDATE marketplace_orders SET status = ?, updated_at = ? WHERE id = ?').run(
      params.nextStatus,
      now,
      existing.id
    );

    // Restore listing stock when cancelling an active order
    if (transitioningToCancelled) {
      db.prepare(
        `UPDATE marketplace_listings
         SET stock = stock + ?, status = CASE WHEN status = 'sold' THEN 'active' ELSE status END, updated_at = ?
         WHERE id = ?`
      ).run(Number(existing.quantity), now, existing.listing_id);
    }

    const updated = getMarketplaceOrderById(existing.id);
    db.exec('COMMIT');
    return updated;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

export function listAllMarketplaceAdmin(): {
  listings: DbMarketplaceListingRow[];
  orders: DbMarketplaceOrderRow[];
} {
  const listings = db
    .prepare('SELECT * FROM marketplace_listings ORDER BY created_at DESC LIMIT 150')
    .all() as unknown as DbMarketplaceListingRow[];
  const orders = db
    .prepare('SELECT * FROM marketplace_orders ORDER BY created_at DESC LIMIT 150')
    .all() as unknown as DbMarketplaceOrderRow[];
  return { listings, orders };
}

// ==================== LOST PHONE GUARD: SESSIONS, LOCK PIN, BACKUP & REMOTE WIPE ====================
export interface DbUserSessionRow {
  id: string;
  user_id: string;
  device_label: string;
  user_agent_short: string;
  ip_hash: string;
  revoked: number;
  wipe_requested: number;
  created_at: string;
  last_seen_at: string;
}

export interface DbUserSecurityRow {
  user_id: string;
  recovery_phone: string | null;
  lock_pin_hash: string | null;
  recovery_code_hash: string | null;
  updated_at: string;
}

export interface DbUserBackupRow {
  id: string;
  user_id: string;
  label: string;
  snapshot_json: string;
  items_count: number;
  created_at: string;
}

export function normalizePhoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('92') && digits.length === 12) {
    return `0${digits.slice(2)}`;
  }
  return digits.slice(0, 15);
}

export function detectDeviceLabel(userAgent: string): { label: string; shortUa: string } {
  const ua = userAgent || '';
  const isAndroid = /Android/i.test(ua);
  const isIPhone = /iPhone/i.test(ua);
  const isIPad = /iPad/i.test(ua);
  const isWindows = /Windows/i.test(ua);
  const isMac = /Macintosh|Mac OS/i.test(ua);
  const isChrome = /Chrome|CriOS/i.test(ua) && !/Edg/i.test(ua);
  const isEdge = /Edg/i.test(ua);
  const isSafari = /Safari/i.test(ua) && !/Chrome|CriOS|Edg/i.test(ua);
  const isFirefox = /Firefox/i.test(ua);

  const os = isAndroid ? 'Android Phone' : isIPhone ? 'iPhone' : isIPad ? 'iPad' : isWindows ? 'Windows PC' : isMac ? 'Mac' : 'Device';
  const browser = isEdge ? 'Edge' : isChrome ? 'Chrome' : isSafari ? 'Safari' : isFirefox ? 'Firefox' : 'Browser';
  return {
    label: `${os} · ${browser}`,
    shortUa: ua.slice(0, 120),
  };
}

export function createUserSession(params: {
  userId: string;
  userAgent: string;
  ipHash: string;
}): DbUserSessionRow {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const dev = detectDeviceLabel(params.userAgent);
  db.prepare(
    `INSERT INTO user_sessions (id, user_id, device_label, user_agent_short, ip_hash, revoked, wipe_requested, created_at, last_seen_at)
     VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?)`
  ).run(id, params.userId, dev.label, dev.shortUa, params.ipHash, now, now);
  return db
    .prepare('SELECT * FROM user_sessions WHERE id = ?')
    .get(id) as unknown as DbUserSessionRow;
}

export function getUserSessionById(sessionId: string): DbUserSessionRow | null {
  const row = db
    .prepare('SELECT * FROM user_sessions WHERE id = ?')
    .get(sessionId) as unknown as DbUserSessionRow | undefined;
  return row ?? null;
}

export function touchUserSession(sessionId: string): void {
  db.prepare('UPDATE user_sessions SET last_seen_at = ? WHERE id = ?').run(new Date().toISOString(), sessionId);
}

export function listUserSessions(userId: string): DbUserSessionRow[] {
  return db
    .prepare('SELECT * FROM user_sessions WHERE user_id = ? ORDER BY last_seen_at DESC LIMIT 30')
    .all(userId) as unknown as DbUserSessionRow[];
}

export function revokeUserSession(params: {
  userId: string;
  sessionId: string;
  wipeRequested: boolean;
}): boolean {
  const res = db
    .prepare(
      `UPDATE user_sessions
       SET revoked = 1, wipe_requested = CASE WHEN ? = 1 THEN 1 ELSE wipe_requested END
       WHERE id = ? AND user_id = ?`
    )
    .run(params.wipeRequested ? 1 : 0, params.sessionId, params.userId);
  return Number(res.changes || 0) > 0;
}

export function revokeOtherUserSessions(params: {
  userId: string;
  keepSessionId?: string | null;
  wipeRequested: boolean;
}): number {
  const keep = params.keepSessionId || '';
  const res = db
    .prepare(
      `UPDATE user_sessions
       SET revoked = 1, wipe_requested = CASE WHEN ? = 1 THEN 1 ELSE wipe_requested END
       WHERE user_id = ? AND id != ? AND (revoked = 0 OR wipe_requested = 0)`
    )
    .run(params.wipeRequested ? 1 : 0, params.userId, keep);
  return Number(res.changes || 0);
}

export function getUserSecurity(userId: string): DbUserSecurityRow | null {
  const row = db
    .prepare('SELECT * FROM user_security WHERE user_id = ?')
    .get(userId) as unknown as DbUserSecurityRow | undefined;
  return row ?? null;
}

export function upsertUserSecurity(params: {
  userId: string;
  recoveryPhone?: string | null;
  lockPinHash?: string | null;
  recoveryCodeHash?: string | null;
}): DbUserSecurityRow {
  const existing = getUserSecurity(params.userId);
  const now = new Date().toISOString();
  const nextPhone = params.recoveryPhone !== undefined ? params.recoveryPhone : existing?.recovery_phone ?? null;
  const nextPin = params.lockPinHash !== undefined ? params.lockPinHash : existing?.lock_pin_hash ?? null;
  const nextCode = params.recoveryCodeHash !== undefined ? params.recoveryCodeHash : existing?.recovery_code_hash ?? null;

  db.prepare(
    `INSERT INTO user_security (user_id, recovery_phone, lock_pin_hash, recovery_code_hash, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       recovery_phone = excluded.recovery_phone,
       lock_pin_hash = excluded.lock_pin_hash,
       recovery_code_hash = excluded.recovery_code_hash,
       updated_at = excluded.updated_at`
  ).run(params.userId, nextPhone, nextPin, nextCode, now);

  return getUserSecurity(params.userId)!;
}

export function findUsersByRecoveryPhone(normalizedPhone: string): Array<{ user: DbUserRow; security: DbUserSecurityRow }> {
  const rows = db
    .prepare(
      `SELECT u.*, s.recovery_phone, s.lock_pin_hash, s.recovery_code_hash, s.updated_at as sec_updated_at
       FROM user_security s
       JOIN users u ON u.id = s.user_id
       WHERE s.recovery_phone = ?
       LIMIT 5`
    )
    .all(normalizedPhone) as unknown as Array<
      DbUserRow & {
        recovery_phone: string | null;
        lock_pin_hash: string | null;
        recovery_code_hash: string | null;
        sec_updated_at: string;
      }
    >;

  return rows.map((r) => ({
    user: r,
    security: {
      user_id: r.id,
      recovery_phone: r.recovery_phone,
      lock_pin_hash: r.lock_pin_hash,
      recovery_code_hash: r.recovery_code_hash,
      updated_at: r.sec_updated_at,
    },
  }));
}

export function getUserCloudDataStats(userId: string): { chatSessions: number; savedItems: number } {
  const chats = db
    .prepare('SELECT COUNT(*) as cnt FROM chat_sessions WHERE user_id = ?')
    .get(userId) as unknown as { cnt: number };
  const saved = db
    .prepare('SELECT COUNT(*) as cnt FROM saved_items WHERE user_id = ?')
    .get(userId) as unknown as { cnt: number };
  return {
    chatSessions: Number(chats?.cnt || 0),
    savedItems: Number(saved?.cnt || 0),
  };
}

export function createUserBackupSnapshot(userId: string, label: string): DbUserBackupRow {
  const user = getUserById(userId);
  const sessions = db
    .prepare('SELECT id, title, created_at, updated_at FROM chat_sessions WHERE user_id = ? ORDER BY updated_at DESC LIMIT 80')
    .all(userId) as unknown as Array<{ id: string; title: string; created_at: string; updated_at: string }>;
  const messages = db
    .prepare('SELECT id, session_id, role, content, created_at FROM chat_messages WHERE user_id = ? ORDER BY created_at ASC LIMIT 600')
    .all(userId) as unknown as Array<{ id: string; session_id: string; role: string; content: string; created_at: string }>;
  const saved = db
    .prepare('SELECT id, tool_id, tool_name, title, prompt, content, created_at FROM saved_items WHERE user_id = ? ORDER BY created_at DESC LIMIT 200')
    .all(userId) as unknown as Array<{ id: string; tool_id: string; tool_name: string; title: string; prompt: string; content: string; created_at: string }>;

  const snapshot = {
    version: 1,
    createdAt: new Date().toISOString(),
    preferences: {
      language: user?.language || 'en',
      theme: user?.theme || 'dark',
    },
    chatSessions: sessions,
    chatMessages: messages,
    savedItems: saved,
  };

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const itemsCount = sessions.length + saved.length;
  db.prepare(
    `INSERT INTO user_cloud_backups (id, user_id, label, snapshot_json, items_count, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, userId, label.slice(0, 80), JSON.stringify(snapshot), itemsCount, now);

  // Keep latest 10 backups per user
  db.prepare(
    `DELETE FROM user_cloud_backups
     WHERE user_id = ? AND id NOT IN (
       SELECT id FROM user_cloud_backups WHERE user_id = ? ORDER BY created_at DESC LIMIT 10
     )`
  ).run(userId, userId);

  return db
    .prepare('SELECT * FROM user_cloud_backups WHERE id = ?')
    .get(id) as unknown as DbUserBackupRow;
}

export function listUserBackups(userId: string): Array<{ id: string; label: string; itemsCount: number; createdAt: string }> {
  const rows = db
    .prepare('SELECT id, label, items_count, created_at FROM user_cloud_backups WHERE user_id = ? ORDER BY created_at DESC LIMIT 10')
    .all(userId) as unknown as Array<{ id: string; label: string; items_count: number; created_at: string }>;
  return rows.map((r) => ({
    id: r.id,
    label: r.label,
    itemsCount: Number(r.items_count || 0),
    createdAt: r.created_at,
  }));
}

export function restoreUserBackupSnapshot(
  userId: string,
  backupId: string
): { ok: true; restoredChats: number; restoredSaved: number } | { ok: false; error: string } {
  const row = db
    .prepare('SELECT * FROM user_cloud_backups WHERE id = ? AND user_id = ?')
    .get(backupId, userId) as unknown as DbUserBackupRow | undefined;
  if (!row) {
    return { ok: false, error: 'Backup snapshot not found.' };
  }

  let parsed: {
    preferences?: { language?: string; theme?: string };
    chatSessions?: Array<{ id: string; title: string; created_at: string; updated_at: string }>;
    chatMessages?: Array<{ id: string; session_id: string; role: string; content: string; created_at: string }>;
    savedItems?: Array<{ id: string; tool_id: string; tool_name: string; title: string; prompt: string; content: string; created_at: string }>;
  };

  try {
    parsed = JSON.parse(row.snapshot_json);
  } catch {
    return { ok: false, error: 'Backup data is unreadable.' };
  }

  let restoredChats = 0;
  let restoredSaved = 0;

  db.exec('BEGIN IMMEDIATE');
  try {
    if (Array.isArray(parsed.chatSessions)) {
      const stmt = db.prepare(
        `INSERT OR IGNORE INTO chat_sessions (id, user_id, title, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`
      );
      for (const s of parsed.chatSessions.slice(0, 80)) {
        if (!s?.id || typeof s.title !== 'string') continue;
        const r = stmt.run(s.id, userId, s.title.slice(0, 200), s.created_at || new Date().toISOString(), s.updated_at || new Date().toISOString());
        if (Number(r.changes || 0) > 0) restoredChats++;
      }
    }

    if (Array.isArray(parsed.chatMessages)) {
      const stmt = db.prepare(
        `INSERT OR IGNORE INTO chat_messages (id, session_id, user_id, role, content, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      const validSessionIds = new Set(
        (db.prepare('SELECT id FROM chat_sessions WHERE user_id = ?').all(userId) as unknown as Array<{ id: string }>).map(
          (x) => x.id
        )
      );
      for (const m of parsed.chatMessages.slice(0, 600)) {
        if (!m?.id || !validSessionIds.has(m.session_id)) continue;
        stmt.run(m.id, m.session_id, userId, m.role === 'user' ? 'user' : 'assistant', String(m.content || ''), m.created_at || new Date().toISOString());
      }
    }

    if (Array.isArray(parsed.savedItems)) {
      const stmt = db.prepare(
        `INSERT OR IGNORE INTO saved_items (id, user_id, tool_id, tool_name, title, prompt, content, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const item of parsed.savedItems.slice(0, 200)) {
        if (!item?.id || typeof item.content !== 'string') continue;
        const r = stmt.run(
          item.id,
          userId,
          String(item.tool_id || 'chat'),
          String(item.tool_name || 'Saved Item'),
          String(item.title || 'Restored Item').slice(0, 200),
          String(item.prompt || ''),
          item.content,
          item.created_at || new Date().toISOString()
        );
        if (Number(r.changes || 0) > 0) restoredSaved++;
      }
    }

    db.exec('COMMIT');
    return { ok: true, restoredChats, restoredSaved };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

export function wipeUserCloudDataAtomic(userId: string): { deletedChats: number; deletedSaved: number } {
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM chat_messages WHERE user_id = ?').run(userId);
    const cRes = db.prepare('DELETE FROM chat_sessions WHERE user_id = ?').run(userId);
    const sRes = db.prepare('DELETE FROM saved_items WHERE user_id = ?').run(userId);
    db.exec('COMMIT');
    return {
      deletedChats: Number(cRes.changes || 0),
      deletedSaved: Number(sRes.changes || 0),
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

// ==================== CREATOR VIDEOS, MONETIZATION (100 SUBS, 20 REFERRALS, 1000 VIEWS) & WATCH-TO-EARN ====================
export const CREATOR_MONETIZATION_REFERRALS = 20;
export const CREATOR_MONETIZATION_SUBSCRIBERS = 100;
export const CREATOR_MONETIZATION_VIEWS = 1000;
export const WATCH_EARN_REWARD_CREDITS = 2;
export const CREATOR_VIEW_REWARD_CREDITS = 1;
export const WATCH_EARN_MIN_SECONDS = 20;

db.exec(`
  CREATE TABLE IF NOT EXISTS creator_videos (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    creator_name TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    youtube_video_id TEXT NOT NULL,
    video_url TEXT NOT NULL,
    thumbnail_url TEXT NOT NULL,
    views_count INTEGER NOT NULL DEFAULT 0,
    likes_count INTEGER NOT NULL DEFAULT 0,
    credits_earned INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_creator_videos_status ON creator_videos(status, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_creator_videos_user ON creator_videos(user_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS creator_subscribers (
    creator_id TEXT NOT NULL,
    subscriber_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY(creator_id, subscriber_id)
  );
  CREATE INDEX IF NOT EXISTS idx_creator_subs_creator ON creator_subscribers(creator_id);

  CREATE TABLE IF NOT EXISTS creator_video_views (
    id TEXT PRIMARY KEY,
    video_id TEXT NOT NULL,
    viewer_key TEXT NOT NULL,
    view_date TEXT NOT NULL,
    credited INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    UNIQUE(video_id, viewer_key, view_date)
  );

  CREATE TABLE IF NOT EXISTS watch_earn_videos (
    id TEXT PRIMARY KEY,
    youtube_video_id TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    channel_title TEXT NOT NULL DEFAULT 'TLP MEDIA 786',
    thumbnail_url TEXT NOT NULL,
    reward_credits INTEGER NOT NULL DEFAULT 2,
    source TEXT NOT NULL DEFAULT 'youtube_rss',
    is_active INTEGER NOT NULL DEFAULT 1,
    published_at TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_watch_earn_active ON watch_earn_videos(is_active, published_at DESC, created_at DESC);

  CREATE TABLE IF NOT EXISTS watch_earn_sessions (
    user_id TEXT NOT NULL,
    video_id TEXT NOT NULL,
    started_at_ms INTEGER NOT NULL,
    PRIMARY KEY(user_id, video_id)
  );

  CREATE TABLE IF NOT EXISTS watch_earn_claims (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    video_id TEXT NOT NULL,
    credits_awarded INTEGER NOT NULL,
    claimed_at TEXT NOT NULL,
    UNIQUE(user_id, video_id)
  );

  CREATE TABLE IF NOT EXISTS ad_earn_sessions (
    user_id TEXT PRIMARY KEY,
    session_token TEXT NOT NULL,
    started_at_ms INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ad_earn_claims (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    claim_day TEXT NOT NULL,
    credits_awarded INTEGER NOT NULL,
    claimed_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_ad_earn_claims_user_day ON ad_earn_claims(user_id, claim_day);
`);

// Safe additive migration for native uploaded creator videos
const creatorVideoCols = db
  .prepare('PRAGMA table_info(creator_videos)')
  .all() as unknown as Array<{ name: string }>;
const creatorColNames = new Set(creatorVideoCols.map((c) => c.name));
if (!creatorColNames.has('media_type')) {
  db.exec("ALTER TABLE creator_videos ADD COLUMN media_type TEXT NOT NULL DEFAULT 'youtube'");
}
if (!creatorColNames.has('video_filename')) {
  db.exec('ALTER TABLE creator_videos ADD COLUMN video_filename TEXT');
}
if (!creatorColNames.has('video_format')) {
  db.exec("ALTER TABLE creator_videos ADD COLUMN video_format TEXT NOT NULL DEFAULT 'long'");
}

db.exec(`
  CREATE TABLE IF NOT EXISTS creator_live_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    creator_name TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    format TEXT NOT NULL DEFAULT 'long',
    status TEXT NOT NULL DEFAULT 'live',
    viewers_count INTEGER NOT NULL DEFAULT 0,
    peak_viewers INTEGER NOT NULL DEFAULT 0,
    likes_count INTEGER NOT NULL DEFAULT 0,
    thumbnail_data TEXT NOT NULL DEFAULT '',
    started_at TEXT NOT NULL,
    ended_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_creator_live_status ON creator_live_sessions(status, started_at DESC);

  CREATE TABLE IF NOT EXISTS creator_live_messages (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    user_name TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_creator_live_msg_session ON creator_live_messages(session_id, created_at ASC);

  CREATE TABLE IF NOT EXISTS creator_live_gifts (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    sender_name TEXT NOT NULL,
    host_id TEXT NOT NULL,
    gift_key TEXT NOT NULL,
    gift_label TEXT NOT NULL,
    gift_emoji TEXT NOT NULL,
    credits INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_creator_live_gifts_session ON creator_live_gifts(session_id, created_at DESC);
`);

const liveCols = db.prepare('PRAGMA table_info(creator_live_sessions)').all() as Array<{ name: string }>;
const liveColNames = new Set(liveCols.map((c) => c.name));
if (!liveColNames.has('gifts_credits')) {
  db.exec('ALTER TABLE creator_live_sessions ADD COLUMN gifts_credits INTEGER NOT NULL DEFAULT 0');
}

db.exec(`
  CREATE TABLE IF NOT EXISTS creator_video_likes (
    video_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY(video_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS creator_video_comments (
    id TEXT PRIMARY KEY,
    video_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    user_name TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_creator_comments_video ON creator_video_comments(video_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS creator_video_reposts (
    video_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY(video_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_creator_reposts_user ON creator_video_reposts(user_id);

  CREATE TABLE IF NOT EXISTS creator_video_saves (
    video_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY(video_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_creator_saves_user ON creator_video_saves(user_id);
`);

export interface DbCreatorCommentRow {
  id: string;
  video_id: string;
  user_id: string;
  user_name: string;
  body: string;
  created_at: string;
}

export interface DbCreatorVideoRow {
  id: string;
  user_id: string;
  creator_name: string;
  title: string;
  description: string;
  media_type?: string;
  video_filename?: string | null;
  video_format?: string;
  youtube_video_id: string;
  video_url: string;
  thumbnail_url: string;
  views_count: number;
  likes_count: number;
  credits_earned: number;
  status: string;
  created_at: string;
  creator_referrals?: number;
  creator_subscribers?: number;
  creator_total_views?: number;
  comments_count?: number;
  reposts_count?: number;
  saves_count?: number;
}

export interface DbWatchEarnVideoRow {
  id: string;
  youtube_video_id: string;
  title: string;
  channel_title: string;
  thumbnail_url: string;
  reward_credits: number;
  source: string;
  is_active: number;
  published_at: string | null;
  created_at: string;
}

export function getCreatorSubscribersCount(creatorId: string): number {
  const row = db
    .prepare('SELECT COUNT(*) as cnt FROM creator_subscribers WHERE creator_id = ?')
    .get(creatorId) as unknown as { cnt: number };
  return Number(row?.cnt || 0);
}

export function getSubscribedCreatorIds(subscriberId: string): Set<string> {
  const rows = db
    .prepare('SELECT creator_id FROM creator_subscribers WHERE subscriber_id = ?')
    .all(subscriberId) as unknown as Array<{ creator_id: string }>;
  return new Set(rows.map((r) => r.creator_id));
}

export function toggleCreatorSubscription(
  creatorId: string,
  subscriberId: string
): { subscribed: boolean; subscribersCount: number } {
  const existing = db
    .prepare('SELECT 1 as ok FROM creator_subscribers WHERE creator_id = ? AND subscriber_id = ?')
    .get(creatorId, subscriberId) as unknown as { ok: number } | undefined;
  let subscribed = false;
  if (existing) {
    db.prepare('DELETE FROM creator_subscribers WHERE creator_id = ? AND subscriber_id = ?').run(creatorId, subscriberId);
    subscribed = false;
  } else {
    db.prepare('INSERT OR IGNORE INTO creator_subscribers (creator_id, subscriber_id, created_at) VALUES (?, ?, ?)').run(
      creatorId,
      subscriberId,
      new Date().toISOString()
    );
    subscribed = true;
  }
  return { subscribed, subscribersCount: getCreatorSubscribersCount(creatorId) };
}

export function listCreatorVideos(limit = 60): DbCreatorVideoRow[] {
  return db
    .prepare(
      `SELECT cv.*,
              COALESCE(u.referrals_count, 0) as creator_referrals,
              (SELECT COUNT(*) FROM creator_subscribers cs WHERE cs.creator_id = cv.user_id) as creator_subscribers,
              (SELECT COALESCE(SUM(v2.views_count), 0) FROM creator_videos v2 WHERE v2.user_id = cv.user_id AND v2.status = 'active') as creator_total_views,
              (SELECT COUNT(*) FROM creator_video_comments cc WHERE cc.video_id = cv.id) as comments_count,
              (SELECT COUNT(*) FROM creator_video_reposts cr WHERE cr.video_id = cv.id) as reposts_count,
              (SELECT COUNT(*) FROM creator_video_saves csv WHERE csv.video_id = cv.id) as saves_count
       FROM creator_videos cv
       LEFT JOIN users u ON u.id = cv.user_id
       WHERE cv.status = 'active'
       ORDER BY cv.created_at DESC
       LIMIT ?`
    )
    .all(Math.max(1, Math.min(200, limit))) as unknown as DbCreatorVideoRow[];
}

export function getCreatorVideoById(id: string): DbCreatorVideoRow | null {
  const row = db
    .prepare(
      `SELECT cv.*,
              COALESCE(u.referrals_count, 0) as creator_referrals,
              (SELECT COUNT(*) FROM creator_subscribers cs WHERE cs.creator_id = cv.user_id) as creator_subscribers,
              (SELECT COALESCE(SUM(v2.views_count), 0) FROM creator_videos v2 WHERE v2.user_id = cv.user_id AND v2.status = 'active') as creator_total_views,
              (SELECT COUNT(*) FROM creator_video_comments cc WHERE cc.video_id = cv.id) as comments_count,
              (SELECT COUNT(*) FROM creator_video_reposts cr WHERE cr.video_id = cv.id) as reposts_count,
              (SELECT COUNT(*) FROM creator_video_saves csv WHERE csv.video_id = cv.id) as saves_count
       FROM creator_videos cv
       LEFT JOIN users u ON u.id = cv.user_id
       WHERE cv.id = ?`
    )
    .get(id) as unknown as DbCreatorVideoRow | undefined;
  return row ?? null;
}

export function getUserVideoEngagementSets(userId: string): {
  likedIds: Set<string>;
  repostedIds: Set<string>;
  savedIds: Set<string>;
} {
  const likes = db
    .prepare('SELECT video_id FROM creator_video_likes WHERE user_id = ?')
    .all(userId) as unknown as Array<{ video_id: string }>;
  const reposts = db
    .prepare('SELECT video_id FROM creator_video_reposts WHERE user_id = ?')
    .all(userId) as unknown as Array<{ video_id: string }>;
  const saves = db
    .prepare('SELECT video_id FROM creator_video_saves WHERE user_id = ?')
    .all(userId) as unknown as Array<{ video_id: string }>;
  return {
    likedIds: new Set(likes.map((r) => r.video_id)),
    repostedIds: new Set(reposts.map((r) => r.video_id)),
    savedIds: new Set(saves.map((r) => r.video_id)),
  };
}

export function toggleCreatorVideoLike(
  videoId: string,
  userId: string
): { liked: boolean; video: DbCreatorVideoRow | null } {
  let liked = false;
  db.exec('BEGIN IMMEDIATE');
  try {
    const exists = db
      .prepare('SELECT 1 as ok FROM creator_video_likes WHERE video_id = ? AND user_id = ?')
      .get(videoId, userId) as unknown as { ok: number } | undefined;
    if (exists) {
      db.prepare('DELETE FROM creator_video_likes WHERE video_id = ? AND user_id = ?').run(videoId, userId);
      db.prepare('UPDATE creator_videos SET likes_count = MAX(0, likes_count - 1) WHERE id = ?').run(videoId);
      liked = false;
    } else {
      db.prepare('INSERT INTO creator_video_likes (video_id, user_id, created_at) VALUES (?, ?, ?)').run(
        videoId,
        userId,
        new Date().toISOString()
      );
      db.prepare('UPDATE creator_videos SET likes_count = likes_count + 1 WHERE id = ?').run(videoId);
      liked = true;
    }
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
  return { liked, video: getCreatorVideoById(videoId) };
}

export function toggleCreatorVideoRepost(
  videoId: string,
  userId: string
): { reposted: boolean; video: DbCreatorVideoRow | null } {
  const exists = db
    .prepare('SELECT 1 as ok FROM creator_video_reposts WHERE video_id = ? AND user_id = ?')
    .get(videoId, userId) as unknown as { ok: number } | undefined;
  let reposted = false;
  if (exists) {
    db.prepare('DELETE FROM creator_video_reposts WHERE video_id = ? AND user_id = ?').run(videoId, userId);
    reposted = false;
  } else {
    db.prepare('INSERT INTO creator_video_reposts (video_id, user_id, created_at) VALUES (?, ?, ?)').run(
      videoId,
      userId,
      new Date().toISOString()
    );
    reposted = true;
  }
  return { reposted, video: getCreatorVideoById(videoId) };
}

export function toggleCreatorVideoSave(
  videoId: string,
  userId: string
): { saved: boolean; video: DbCreatorVideoRow | null } {
  const exists = db
    .prepare('SELECT 1 as ok FROM creator_video_saves WHERE video_id = ? AND user_id = ?')
    .get(videoId, userId) as unknown as { ok: number } | undefined;
  let saved = false;
  if (exists) {
    db.prepare('DELETE FROM creator_video_saves WHERE video_id = ? AND user_id = ?').run(videoId, userId);
    saved = false;
  } else {
    db.prepare('INSERT INTO creator_video_saves (video_id, user_id, created_at) VALUES (?, ?, ?)').run(
      videoId,
      userId,
      new Date().toISOString()
    );
    saved = true;
  }
  return { saved, video: getCreatorVideoById(videoId) };
}

export function listCreatorVideoComments(videoId: string, limit = 100): DbCreatorCommentRow[] {
  return db
    .prepare(
      `SELECT * FROM creator_video_comments
       WHERE video_id = ?
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(videoId, Math.max(1, Math.min(200, limit))) as unknown as DbCreatorCommentRow[];
}

export function createCreatorVideoComment(params: {
  videoId: string;
  userId: string;
  userName: string;
  body: string;
}): DbCreatorCommentRow {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO creator_video_comments (id, video_id, user_id, user_name, body, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, params.videoId, params.userId, params.userName.slice(0, 80), params.body.slice(0, 500), now);
  return db
    .prepare('SELECT * FROM creator_video_comments WHERE id = ?')
    .get(id) as unknown as DbCreatorCommentRow;
}

export function deleteCreatorVideoComment(commentId: string, userId: string, isAdmin: boolean): boolean {
  const res = isAdmin
    ? db.prepare('DELETE FROM creator_video_comments WHERE id = ?').run(commentId)
    : db.prepare('DELETE FROM creator_video_comments WHERE id = ? AND user_id = ?').run(commentId, userId);
  return Number(res.changes || 0) > 0;
}

export function createCreatorVideo(params: {
  userId: string;
  creatorName: string;
  title: string;
  description: string;
  mediaType?: 'upload' | 'youtube';
  videoFormat?: 'long' | 'short';
  videoFilename?: string | null;
  youtubeVideoId: string;
  videoUrl: string;
  thumbnailUrl?: string;
}): DbCreatorVideoRow {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const mediaType = params.mediaType === 'upload' ? 'upload' : 'youtube';
  const videoFormat = params.videoFormat === 'short' ? 'short' : 'long';
  const thumb =
    params.thumbnailUrl ??
    (mediaType === 'youtube' && params.youtubeVideoId
      ? `https://i.ytimg.com/vi/${params.youtubeVideoId}/hqdefault.jpg`
      : '');
  db.prepare(
    `INSERT INTO creator_videos (id, user_id, creator_name, title, description, media_type, video_format, video_filename, youtube_video_id, video_url, thumbnail_url, views_count, likes_count, credits_earned, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 'active', ?)`
  ).run(
    id,
    params.userId,
    params.creatorName.slice(0, 80),
    params.title.slice(0, 140),
    params.description.slice(0, 600),
    mediaType,
    videoFormat,
    params.videoFilename ?? null,
    params.youtubeVideoId,
    params.videoUrl,
    thumb,
    now
  );
  return getCreatorVideoById(id)!;
}

export function deleteCreatorVideo(id: string, userId: string, isAdmin: boolean): boolean {
  const res = isAdmin
    ? db.prepare('DELETE FROM creator_videos WHERE id = ?').run(id)
    : db.prepare('DELETE FROM creator_videos WHERE id = ? AND user_id = ?').run(id, userId);
  return Number(res.changes || 0) > 0;
}

export function likeCreatorVideo(id: string): DbCreatorVideoRow | null {
  db.prepare("UPDATE creator_videos SET likes_count = likes_count + 1 WHERE id = ? AND status = 'active'").run(id);
  return getCreatorVideoById(id);
}

export function recordCreatorVideoViewAtomic(params: {
  videoId: string;
  viewerKey: string;
  viewerUserId: string | null;
}): { counted: boolean; creatorCredited: boolean; video: DbCreatorVideoRow | null } {
  const viewDate = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();
  let counted = false;
  let creatorCredited = false;

  db.exec('BEGIN IMMEDIATE');
  try {
    const video = db
      .prepare("SELECT * FROM creator_videos WHERE id = ? AND status = 'active'")
      .get(params.videoId) as unknown as DbCreatorVideoRow | undefined;
    if (!video) {
      db.exec('COMMIT');
      return { counted: false, creatorCredited: false, video: null };
    }

    const ins = db
      .prepare(
        `INSERT OR IGNORE INTO creator_video_views (id, video_id, viewer_key, view_date, credited, created_at)
         VALUES (?, ?, ?, ?, 0, ?)`
      )
      .run(crypto.randomUUID(), video.id, params.viewerKey, viewDate, now);

    if (Number(ins.changes || 0) > 0) {
      counted = true;
      db.prepare('UPDATE creator_videos SET views_count = views_count + 1 WHERE id = ?').run(video.id);

      const creator = getUserById(video.user_id);
      const isSelfView = Boolean(params.viewerUserId && params.viewerUserId === video.user_id);
      if (creator && !isSelfView) {
        const stats = getCreatorStatsForUser(creator.id);
        const meetsAllThresholds =
          Number(creator.referrals_count || 0) >= CREATOR_MONETIZATION_REFERRALS &&
          stats.subscribersCount >= CREATOR_MONETIZATION_SUBSCRIBERS &&
          stats.totalViews >= CREATOR_MONETIZATION_VIEWS;
        if (meetsAllThresholds) {
          db.prepare('UPDATE users SET credits = credits + ? WHERE id = ?').run(CREATOR_VIEW_REWARD_CREDITS, creator.id);
          db.prepare('UPDATE creator_videos SET credits_earned = credits_earned + ? WHERE id = ?').run(
            CREATOR_VIEW_REWARD_CREDITS,
            video.id
          );
          db.prepare('UPDATE creator_video_views SET credited = 1 WHERE video_id = ? AND viewer_key = ? AND view_date = ?').run(
            video.id,
            params.viewerKey,
            viewDate
          );
          creatorCredited = true;
        }
      }
    }

    db.exec('COMMIT');
    return { counted, creatorCredited, video: getCreatorVideoById(params.videoId) };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

export function getCreatorStatsForUser(userId: string): {
  subscribersCount: number;
  videosCount: number;
  totalViews: number;
  totalEarned: number;
} {
  const row = db
    .prepare(
      `SELECT COUNT(*) as cnt, COALESCE(SUM(views_count), 0) as views, COALESCE(SUM(credits_earned), 0) as earned
       FROM creator_videos
       WHERE user_id = ? AND status = 'active'`
    )
    .get(userId) as unknown as { cnt: number; views: number; earned: number };
  return {
    subscribersCount: getCreatorSubscribersCount(userId),
    videosCount: Number(row?.cnt || 0),
    totalViews: Number(row?.views || 0),
    totalEarned: Number(row?.earned || 0),
  };
}

export function upsertWatchEarnVideo(params: {
  youtubeVideoId: string;
  title: string;
  channelTitle: string;
  rewardCredits?: number;
  source: 'youtube_rss' | 'admin';
  publishedAt?: string | null;
}): void {
  const now = new Date().toISOString();
  const reward = Math.max(1, Math.min(20, Math.round(params.rewardCredits ?? WATCH_EARN_REWARD_CREDITS)));
  const thumb = `https://i.ytimg.com/vi/${params.youtubeVideoId}/hqdefault.jpg`;
  db.prepare(
    `INSERT INTO watch_earn_videos (id, youtube_video_id, title, channel_title, thumbnail_url, reward_credits, source, is_active, published_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
     ON CONFLICT(youtube_video_id) DO UPDATE SET
       title = excluded.title,
       channel_title = excluded.channel_title,
       thumbnail_url = excluded.thumbnail_url,
       is_active = 1,
       published_at = COALESCE(excluded.published_at, watch_earn_videos.published_at)`
  ).run(crypto.randomUUID(), params.youtubeVideoId, params.title.slice(0, 180), params.channelTitle.slice(0, 80), thumb, reward, params.source, params.publishedAt ?? now, now);
}

export function listWatchEarnVideos(userId?: string | null): Array<DbWatchEarnVideoRow & { claimed: boolean }> {
  const rows = db
    .prepare(
      `SELECT * FROM watch_earn_videos
       WHERE is_active = 1
       ORDER BY COALESCE(published_at, created_at) DESC
       LIMIT 100`
    )
    .all() as unknown as DbWatchEarnVideoRow[];

  let claimedIds = new Set<string>();
  if (userId) {
    const claims = db
      .prepare('SELECT video_id FROM watch_earn_claims WHERE user_id = ?')
      .all(userId) as unknown as Array<{ video_id: string }>;
    claimedIds = new Set(claims.map((c) => c.video_id));
  }

  return rows.map((r) => ({ ...r, claimed: claimedIds.has(r.id) }));
}

export function deleteWatchEarnVideo(id: string): boolean {
  const res = db.prepare('DELETE FROM watch_earn_videos WHERE id = ?').run(id);
  return Number(res.changes || 0) > 0;
}

export function startWatchEarnSession(userId: string, videoId: string): { ok: boolean; startedAtMs?: number; alreadyClaimed?: boolean } {
  const video = db
    .prepare('SELECT id FROM watch_earn_videos WHERE id = ? AND is_active = 1')
    .get(videoId) as unknown as { id: string } | undefined;
  if (!video) return { ok: false };

  const claimed = db
    .prepare('SELECT id FROM watch_earn_claims WHERE user_id = ? AND video_id = ?')
    .get(userId, videoId) as unknown as { id: string } | undefined;
  if (claimed) return { ok: true, alreadyClaimed: true };

  const existing = db
    .prepare('SELECT started_at_ms FROM watch_earn_sessions WHERE user_id = ? AND video_id = ?')
    .get(userId, videoId) as unknown as { started_at_ms: number } | undefined;
  const nowMs = Date.now();
  if (existing && nowMs - existing.started_at_ms < 1000 * 60 * 30) {
    return { ok: true, startedAtMs: existing.started_at_ms };
  }

  db.prepare(
    `INSERT INTO watch_earn_sessions (user_id, video_id, started_at_ms)
     VALUES (?, ?, ?)
     ON CONFLICT(user_id, video_id) DO UPDATE SET started_at_ms = excluded.started_at_ms`
  ).run(userId, videoId, nowMs);
  return { ok: true, startedAtMs: nowMs };
}

export function claimWatchEarnRewardAtomic(
  userId: string,
  videoId: string
):
  | { ok: true; creditsAwarded: number; creditsRemaining: number }
  | { ok: false; code: 'not_found' | 'already_claimed' | 'too_early'; error: string; remainingSec?: number } {
  db.exec('BEGIN IMMEDIATE');
  try {
    const video = db
      .prepare('SELECT id, reward_credits, title FROM watch_earn_videos WHERE id = ? AND is_active = 1')
      .get(videoId) as unknown as { id: string; reward_credits: number; title: string } | undefined;
    if (!video) {
      db.exec('COMMIT');
      return { ok: false, code: 'not_found', error: 'Video not found.' };
    }

    const existingClaim = db
      .prepare('SELECT id FROM watch_earn_claims WHERE user_id = ? AND video_id = ?')
      .get(userId, videoId) as unknown as { id: string } | undefined;
    if (existingClaim) {
      db.exec('COMMIT');
      return { ok: false, code: 'already_claimed', error: 'You already claimed the reward for this video.' };
    }

    const session = db
      .prepare('SELECT started_at_ms FROM watch_earn_sessions WHERE user_id = ? AND video_id = ?')
      .get(userId, videoId) as unknown as { started_at_ms: number } | undefined;
    const elapsedSec = session ? (Date.now() - session.started_at_ms) / 1000 : 0;
    if (!session || elapsedSec < WATCH_EARN_MIN_SECONDS) {
      const remainingSec = Math.max(1, Math.ceil(WATCH_EARN_MIN_SECONDS - elapsedSec));
      db.exec('COMMIT');
      return {
        ok: false,
        code: 'too_early',
        error: `Please watch for ${remainingSec} more second(s) to unlock +${video.reward_credits} credits.`,
        remainingSec,
      };
    }

    const reward = Number(video.reward_credits || WATCH_EARN_REWARD_CREDITS);
    db.prepare(
      'INSERT INTO watch_earn_claims (id, user_id, video_id, credits_awarded, claimed_at) VALUES (?, ?, ?, ?, ?)'
    ).run(crypto.randomUUID(), userId, videoId, reward, new Date().toISOString());
    db.prepare('UPDATE users SET credits = credits + ? WHERE id = ?').run(reward, userId);
    const updatedUser = getUserById(userId)!;
    db.exec('COMMIT');
    return {
      ok: true,
      creditsAwarded: reward,
      creditsRemaining: updatedUser.credits,
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

export const AD_EARN_REWARD_CREDITS = 2;
export const AD_EARN_MIN_SECONDS = 15;
export const AD_EARN_DAILY_LIMIT = 15;

function currentUtcDay(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getAdEarnStatus(userId?: string | null): {
  rewardCredits: number;
  minSeconds: number;
  dailyLimit: number;
  watchedToday: number;
  remainingToday: number;
} {
  if (!userId) {
    return {
      rewardCredits: AD_EARN_REWARD_CREDITS,
      minSeconds: AD_EARN_MIN_SECONDS,
      dailyLimit: AD_EARN_DAILY_LIMIT,
      watchedToday: 0,
      remainingToday: AD_EARN_DAILY_LIMIT,
    };
  }
  const day = currentUtcDay();
  const row = db
    .prepare('SELECT COUNT(*) as cnt FROM ad_earn_claims WHERE user_id = ? AND claim_day = ?')
    .get(userId, day) as unknown as { cnt: number } | undefined;
  const watchedToday = Number(row?.cnt || 0);
  return {
    rewardCredits: AD_EARN_REWARD_CREDITS,
    minSeconds: AD_EARN_MIN_SECONDS,
    dailyLimit: AD_EARN_DAILY_LIMIT,
    watchedToday,
    remainingToday: Math.max(0, AD_EARN_DAILY_LIMIT - watchedToday),
  };
}

export function startAdEarnSession(userId: string): {
  ok: true;
  sessionToken: string;
  startedAtMs: number;
  minSeconds: number;
  dailyLimit: number;
  watchedToday: number;
  remainingToday: number;
} | {
  ok: false;
  code: 'daily_limit';
  error: string;
} {
  const status = getAdEarnStatus(userId);
  if (status.remainingToday <= 0) {
    return {
      ok: false,
      code: 'daily_limit',
      error: `Daily ad limit (${AD_EARN_DAILY_LIMIT}) reached. Come back tomorrow!`,
    };
  }
  const sessionToken = crypto.randomUUID();
  const startedAtMs = Date.now();
  db.prepare(
    `INSERT INTO ad_earn_sessions (user_id, session_token, started_at_ms)
     VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET session_token = excluded.session_token, started_at_ms = excluded.started_at_ms`
  ).run(userId, sessionToken, startedAtMs);
  return {
    ok: true,
    sessionToken,
    startedAtMs,
    minSeconds: AD_EARN_MIN_SECONDS,
    dailyLimit: AD_EARN_DAILY_LIMIT,
    watchedToday: status.watchedToday,
    remainingToday: status.remainingToday,
  };
}

export function claimAdEarnRewardAtomic(
  userId: string,
  sessionToken: string
):
  | {
      ok: true;
      creditsAwarded: number;
      creditsRemaining: number;
      watchedToday: number;
      remainingToday: number;
    }
  | {
      ok: false;
      code: 'invalid_session' | 'too_early' | 'daily_limit';
      error: string;
      remainingSec?: number;
    } {
  db.exec('BEGIN IMMEDIATE');
  try {
    const day = currentUtcDay();
    const countRow = db
      .prepare('SELECT COUNT(*) as cnt FROM ad_earn_claims WHERE user_id = ? AND claim_day = ?')
      .get(userId, day) as unknown as { cnt: number } | undefined;
    const watchedToday = Number(countRow?.cnt || 0);
    if (watchedToday >= AD_EARN_DAILY_LIMIT) {
      db.exec('COMMIT');
      return {
        ok: false,
        code: 'daily_limit',
        error: `Daily ad limit (${AD_EARN_DAILY_LIMIT}) reached. Come back tomorrow!`,
      };
    }

    const session = db
      .prepare('SELECT session_token, started_at_ms FROM ad_earn_sessions WHERE user_id = ?')
      .get(userId) as unknown as { session_token: string; started_at_ms: number } | undefined;

    if (!session || !sessionToken || session.session_token !== sessionToken) {
      db.exec('COMMIT');
      return {
        ok: false,
        code: 'invalid_session',
        error: 'Ad session expired or invalid. Please start watching the ad again.',
      };
    }

    const elapsedSec = (Date.now() - session.started_at_ms) / 1000;
    if (elapsedSec < AD_EARN_MIN_SECONDS) {
      const remainingSec = Math.max(1, Math.ceil(AD_EARN_MIN_SECONDS - elapsedSec));
      db.exec('COMMIT');
      return {
        ok: false,
        code: 'too_early',
        error: `Please view the ad for ${remainingSec} more second(s) to unlock +${AD_EARN_REWARD_CREDITS} credits.`,
        remainingSec,
      };
    }

    db.prepare('DELETE FROM ad_earn_sessions WHERE user_id = ?').run(userId);
    db.prepare(
      'INSERT INTO ad_earn_claims (id, user_id, claim_day, credits_awarded, claimed_at) VALUES (?, ?, ?, ?, ?)'
    ).run(crypto.randomUUID(), userId, day, AD_EARN_REWARD_CREDITS, new Date().toISOString());
    db.prepare('UPDATE users SET credits = credits + ? WHERE id = ?').run(AD_EARN_REWARD_CREDITS, userId);
    const updatedUser = getUserById(userId)!;
    db.exec('COMMIT');

    const newWatched = watchedToday + 1;
    return {
      ok: true,
      creditsAwarded: AD_EARN_REWARD_CREDITS,
      creditsRemaining: updatedUser.credits,
      watchedToday: newWatched,
      remainingToday: Math.max(0, AD_EARN_DAILY_LIMIT - newWatched),
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

export interface DbCreatorLiveSessionRow {
  id: string;
  user_id: string;
  creator_name: string;
  title: string;
  description: string;
  format: 'long' | 'short';
  status: 'live' | 'ended';
  viewers_count: number;
  peak_viewers: number;
  likes_count: number;
  gifts_credits: number;
  thumbnail_data: string;
  started_at: string;
  ended_at: string | null;
}

export interface DbCreatorLiveMessageRow {
  id: string;
  session_id: string;
  user_id: string;
  user_name: string;
  body: string;
  created_at: string;
}

export function createCreatorLiveSession(params: {
  userId: string;
  creatorName: string;
  title: string;
  description: string;
  format: 'long' | 'short';
}): DbCreatorLiveSessionRow {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  // End any stale active live session owned by the same user
  db.prepare("UPDATE creator_live_sessions SET status = 'ended', viewers_count = 0, ended_at = ? WHERE user_id = ? AND status = 'live'").run(
    now,
    params.userId
  );
  db.prepare(
    `INSERT INTO creator_live_sessions (id, user_id, creator_name, title, description, format, status, viewers_count, peak_viewers, likes_count, thumbnail_data, started_at, ended_at)
     VALUES (?, ?, ?, ?, ?, ?, 'live', 0, 0, 0, '', ?, NULL)`
  ).run(
    id,
    params.userId,
    params.creatorName.slice(0, 80),
    params.title.slice(0, 140),
    params.description.slice(0, 500),
    params.format === 'short' ? 'short' : 'long',
    now
  );
  return db.prepare('SELECT * FROM creator_live_sessions WHERE id = ?').get(id) as unknown as DbCreatorLiveSessionRow;
}

export function endCreatorLiveSession(sessionId: string): void {
  db.prepare("UPDATE creator_live_sessions SET status = 'ended', viewers_count = 0, ended_at = ? WHERE id = ?").run(
    new Date().toISOString(),
    sessionId
  );
}

export function getCreatorLiveSessionById(sessionId: string): DbCreatorLiveSessionRow | null {
  const row = db
    .prepare('SELECT * FROM creator_live_sessions WHERE id = ?')
    .get(sessionId) as unknown as DbCreatorLiveSessionRow | undefined;
  return row ?? null;
}

export function listActiveCreatorLiveSessions(limit = 30): DbCreatorLiveSessionRow[] {
  return db
    .prepare(
      `SELECT * FROM creator_live_sessions
       WHERE status = 'live'
       ORDER BY started_at DESC
       LIMIT ?`
    )
    .all(Math.max(1, Math.min(100, limit))) as unknown as DbCreatorLiveSessionRow[];
}

export function updateCreatorLiveViewers(sessionId: string, viewersCount: number): void {
  const v = Math.max(0, Math.round(viewersCount));
  db.prepare(
    'UPDATE creator_live_sessions SET viewers_count = ?, peak_viewers = MAX(peak_viewers, ?) WHERE id = ?'
  ).run(v, v, sessionId);
}

export function updateCreatorLiveThumbnail(sessionId: string, thumbnailData: string): void {
  if (!thumbnailData.startsWith('data:image/jpeg;base64,') || thumbnailData.length > 180_000) return;
  db.prepare('UPDATE creator_live_sessions SET thumbnail_data = ? WHERE id = ?').run(thumbnailData, sessionId);
}

export function incrementCreatorLiveLike(sessionId: string): number {
  db.prepare("UPDATE creator_live_sessions SET likes_count = likes_count + 1 WHERE id = ? AND status = 'live'").run(
    sessionId
  );
  const row = db
    .prepare('SELECT likes_count FROM creator_live_sessions WHERE id = ?')
    .get(sessionId) as unknown as { likes_count: number } | undefined;
  return Number(row?.likes_count || 0);
}

export function createCreatorLiveMessage(params: {
  sessionId: string;
  userId: string;
  userName: string;
  body: string;
}): DbCreatorLiveMessageRow {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO creator_live_messages (id, session_id, user_id, user_name, body, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, params.sessionId, params.userId, params.userName.slice(0, 80), params.body.slice(0, 400), now);
  return db.prepare('SELECT * FROM creator_live_messages WHERE id = ?').get(id) as unknown as DbCreatorLiveMessageRow;
}

export function listCreatorLiveMessages(sessionId: string, limit = 80): DbCreatorLiveMessageRow[] {
  return db
    .prepare(
      `SELECT * FROM creator_live_messages
       WHERE session_id = ?
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(sessionId, Math.max(1, Math.min(200, limit)))
    .reverse() as unknown as DbCreatorLiveMessageRow[];
}

export interface LiveGiftCatalogItem {
  key: string;
  label: string;
  labelUr: string;
  emoji: string;
  credits: number;
}

export const LIVE_GIFT_CATALOG: readonly LiveGiftCatalogItem[] = [
  { key: 'rose', label: 'Rose', labelUr: 'گلاب', emoji: '🌹', credits: 5 },
  { key: 'heart', label: 'Heart', labelUr: 'دل', emoji: '💖', credits: 10 },
  { key: 'chai', label: 'Chai', labelUr: 'چائے', emoji: '☕', credits: 15 },
  { key: 'star', label: 'Star', labelUr: 'ستارہ', emoji: '⭐', credits: 25 },
  { key: 'crown', label: 'Crown', labelUr: 'تاج', emoji: '👑', credits: 50 },
  { key: 'rocket', label: 'Rocket', labelUr: 'راکٹ', emoji: '🚀', credits: 100 },
  { key: 'diamond', label: 'Diamond', labelUr: 'ہیرا', emoji: '💎', credits: 250 },
];

export interface SendLiveGiftResult {
  ok: boolean;
  error?: string;
  senderCredits?: number;
  hostCredits?: number;
  giftsCredits?: number;
  gift?: {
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
  };
  chatMessage?: DbCreatorLiveMessageRow;
}

export function sendCreatorLiveGiftAtomic(params: {
  sessionId: string;
  senderId: string;
  senderName: string;
  giftKey: string;
}): SendLiveGiftResult {
  const giftDef = LIVE_GIFT_CATALOG.find((g) => g.key === params.giftKey);
  if (!giftDef) return { ok: false, error: 'Invalid gift selected.' };

  db.exec('BEGIN IMMEDIATE');
  try {
    const session = db
      .prepare('SELECT id, user_id, status FROM creator_live_sessions WHERE id = ?')
      .get(params.sessionId) as unknown as { id: string; user_id: string; status: string } | undefined;
    if (!session || session.status !== 'live') {
      db.exec('ROLLBACK');
      return { ok: false, error: 'Live stream is not active.' };
    }
    if (session.user_id === params.senderId) {
      db.exec('ROLLBACK');
      return { ok: false, error: 'You cannot send a gift to your own live stream.' };
    }

    const deductRes = db
      .prepare('UPDATE users SET credits = credits - ? WHERE id = ? AND credits >= ? AND disabled = 0')
      .run(giftDef.credits, params.senderId, giftDef.credits);
    if (Number(deductRes.changes || 0) === 0) {
      db.exec('ROLLBACK');
      return { ok: false, error: `Insufficient credits. Need ${giftDef.credits} Cr.` };
    }

    db.prepare('UPDATE users SET credits = credits + ? WHERE id = ?').run(giftDef.credits, session.user_id);
    db.prepare('UPDATE creator_live_sessions SET gifts_credits = gifts_credits + ? WHERE id = ?').run(
      giftDef.credits,
      session.id
    );

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const safeSenderName = params.senderName.slice(0, 80);

    db.prepare(
      `INSERT INTO creator_live_gifts (id, session_id, sender_id, sender_name, host_id, gift_key, gift_label, gift_emoji, credits, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      session.id,
      params.senderId,
      safeSenderName,
      session.user_id,
      giftDef.key,
      giftDef.label,
      giftDef.emoji,
      giftDef.credits,
      now
    );

    const msgId = crypto.randomUUID();
    const msgBody = `${giftDef.emoji} Sent ${giftDef.label} (+${giftDef.credits} Cr)`;
    db.prepare(
      `INSERT INTO creator_live_messages (id, session_id, user_id, user_name, body, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(msgId, session.id, params.senderId, safeSenderName, msgBody, now);

    const senderRow = db
      .prepare('SELECT credits FROM users WHERE id = ?')
      .get(params.senderId) as unknown as { credits: number } | undefined;
    const hostRow = db
      .prepare('SELECT credits FROM users WHERE id = ?')
      .get(session.user_id) as unknown as { credits: number } | undefined;
    const sessRow = db
      .prepare('SELECT gifts_credits FROM creator_live_sessions WHERE id = ?')
      .get(session.id) as unknown as { gifts_credits: number } | undefined;
    const chatMessage = db
      .prepare('SELECT * FROM creator_live_messages WHERE id = ?')
      .get(msgId) as unknown as DbCreatorLiveMessageRow;

    db.exec('COMMIT');
    return {
      ok: true,
      senderCredits: Number(senderRow?.credits ?? 0),
      hostCredits: Number(hostRow?.credits ?? 0),
      giftsCredits: Number(sessRow?.gifts_credits ?? 0),
      gift: {
        id,
        sessionId: session.id,
        senderId: params.senderId,
        senderName: safeSenderName,
        hostId: session.user_id,
        giftKey: giftDef.key,
        giftLabel: giftDef.label,
        giftEmoji: giftDef.emoji,
        credits: giftDef.credits,
        createdAt: now,
      },
      chatMessage,
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}









