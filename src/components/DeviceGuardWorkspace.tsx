import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CloudDownload,
  CloudUpload,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  Lock,
  Phone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api';
import type { Language, SecurityOverview, UserProfile } from '../types/hassan';

interface DeviceGuardWorkspaceProps {
  language: Language;
  user: UserProfile | null;
  onRequireAuth: () => void;
  onUserRecovered: (user: UserProfile, token: string) => void;
}

type TabKey = 'devices' | 'lock' | 'backup' | 'recover';

export const DeviceGuardWorkspace: React.FC<DeviceGuardWorkspaceProps> = ({
  language,
  user,
  onRequireAuth,
  onUserRecovered,
}) => {
  const isUr = language === 'ur';
  const [tab, setTab] = useState<TabKey>(user ? 'devices' : 'recover');
  const [overview, setOverview] = useState<SecurityOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Setup & Recovery Phone state
  const [recoveryPhone, setRecoveryPhone] = useState('');
  const [setupPin, setSetupPin] = useState('');
  const [setupCurrentAuth, setSetupCurrentAuth] = useState('');
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Change Lock PIN & Password state
  const [verifySecret, setVerifySecret] = useState('');
  const [newLockPin, setNewLockPin] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [wipeOthersOnChange, setWipeOthersOnChange] = useState(true);

  // Wipe Cloud Data state
  const [wipeSecret, setWipeSecret] = useState('');
  const [wipeConfirmText, setWipeConfirmText] = useState('');
  const [showWipeCloudBox, setShowWipeCloudBox] = useState(false);

  // Backup state
  const [backupLabel, setBackupLabel] = useState('');

  // Phone-based Recovery (works even when logged out)
  const [recPhone, setRecPhone] = useState('');
  const [recSecret, setRecSecret] = useState('');
  const [recWipeOld, setRecWipeOld] = useState(true);
  const [recNewPin, setRecNewPin] = useState('');
  const [recNewPassword, setRecNewPassword] = useState('');

  const clearFlash = () => {
    setErrorMsg('');
    setSuccessMsg('');
  };

  const fetchOverview = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const data = await apiRequest<SecurityOverview>('/api/security/overview');
      setOverview(data);
      if (data.recoveryPhone) setRecoveryPhone(data.recoveryPhone);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : isUr ? 'ڈیٹا لوڈ نہیں ہو سکا۔' : 'Could not load security settings.');
    } finally {
      setLoading(false);
    }
  }, [user, isUr]);

  useEffect(() => {
    if (user) {
      fetchOverview();
    } else {
      setOverview(null);
      setTab('recover');
    }
  }, [user, fetchOverview]);

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleString(isUr ? 'ur-PK' : 'en-GB', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  const handleRevokeSession = async (sessionId: string, wipeRequested: boolean) => {
    clearFlash();
    setBusyAction(`sess:${sessionId}`);
    try {
      const res = await apiRequest<{ overview: SecurityOverview }>(`/api/security/sessions/${sessionId}/revoke`, {
        method: 'POST',
        body: JSON.stringify({ wipeRequested }),
      });
      setOverview(res.overview);
      setSuccessMsg(
        wipeRequested
          ? isUr
            ? 'یہ موبائل لاگ آؤٹ کر کے ریموٹ وائپ پر لگا دیا گیا ہے۔ اگلے انٹرنیٹ کنکشن پر اس کا سارا ایپ ڈیٹا خود صاف ہو جائے گا۔'
            : 'Device marked for remote wipe and signed out. Its local app data will be purged automatically on its next request.'
          : isUr
          ? 'یہ ڈیوائس کامیابی سے لاگ آؤٹ کر دی گئی ہے۔'
          : 'Device session signed out.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleWipeAllOtherDevices = async () => {
    clearFlash();
    setBusyAction('wipe-others');
    try {
      const res = await apiRequest<{ wipedCount: number; overview: SecurityOverview }>(
        '/api/security/remote-wipe-others',
        { method: 'POST' }
      );
      setOverview(res.overview);
      setSuccessMsg(
        isUr
          ? `دیگر ${res.wipedCount} ڈیوائسز کو لاگ آؤٹ اور ریموٹ وائپ کے لیے نشان زد کر دیا گیا ہے۔`
          : `${res.wipedCount} other device session(s) revoked and queued for remote wipe.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Remote wipe failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleWipeCloudData = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFlash();
    setBusyAction('wipe-cloud');
    try {
      const isCode = /^[A-Za-z0-9]{8}$/.test(wipeSecret.trim()) && wipeSecret.trim() === wipeSecret.trim().toUpperCase();
      const res = await apiRequest<{
        deletedChats: number;
        deletedSaved: number;
        wipedDevices: number;
        overview: SecurityOverview;
      }>('/api/security/wipe-cloud-data', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: isCode ? undefined : wipeSecret,
          recoveryCode: isCode ? wipeSecret.trim().toUpperCase() : undefined,
          confirmText: wipeConfirmText,
        }),
      });
      setOverview(res.overview);
      setWipeSecret('');
      setWipeConfirmText('');
      setShowWipeCloudBox(false);
      setSuccessMsg(
        isUr
          ? `کلاؤڈ سے ${res.deletedChats} چیٹس اور ${res.deletedSaved} محفوظ آئٹمز حذف کر دیے گئے، اور دیگر ${res.wipedDevices} ڈیوائسز وائپ کر دی گئیں۔`
          : `Deleted ${res.deletedChats} chat(s) and ${res.deletedSaved} saved item(s) from the cloud, and queued ${res.wipedDevices} other device(s) for wipe.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete cloud data.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveSetup = async (generateCode: boolean) => {
    clearFlash();
    setBusyAction(generateCode ? 'gen-code' : 'save-setup');
    try {
      const payload: Record<string, unknown> = {};
      if (recoveryPhone.trim()) payload.recoveryPhone = recoveryPhone.trim();
      if (setupPin.trim()) {
        payload.lockPin = setupPin.trim();
        if (setupCurrentAuth) {
          if (/^\d{4,6}$/.test(setupCurrentAuth.trim())) {
            payload.currentPin = setupCurrentAuth.trim();
          } else {
            payload.currentPassword = setupCurrentAuth;
          }
        }
      }
      if (generateCode) payload.generateRecoveryCode = true;

      const res = await apiRequest<{ overview: SecurityOverview; recoveryCode?: string }>('/api/security/setup', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setOverview(res.overview);
      setSetupPin('');
      setSetupCurrentAuth('');
      if (res.recoveryCode) {
        setGeneratedCode(res.recoveryCode);
        setCopiedCode(false);
        setSuccessMsg(
          isUr
            ? 'نیا ریکوری کوڈ تیار ہو گیا ہے! اسے ابھی کاپی کر کے محفوظ جگہ پر لکھ لیں — یہ دوبارہ نظر نہیں آئے گا۔'
            : 'New recovery code generated. Copy and store it safely now — it is shown only once.'
        );
      } else {
        setSuccessMsg(
          isUr ? 'موبائل نمبر اور سیکیورٹی سیٹنگز محفوظ ہو گئیں۔' : 'Recovery phone and security settings saved.'
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleChangeLock = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFlash();
    setBusyAction('change-lock');
    try {
      const trimmed = verifySecret.trim();
      const body: Record<string, unknown> = {
        newLockPin: newLockPin.trim() || undefined,
        newPassword: newPassword || undefined,
        revokeOthers: true,
        wipeOthers: wipeOthersOnChange,
      };
      if (/^\d{4,6}$/.test(trimmed)) {
        body.currentPin = trimmed;
      } else if (/^[A-Za-z0-9]{8}$/.test(trimmed) && trimmed === trimmed.toUpperCase()) {
        body.recoveryCode = trimmed;
      } else {
        body.currentPassword = verifySecret;
      }

      const res = await apiRequest<{ revokedCount: number; overview: SecurityOverview }>(
        '/api/security/change-lock',
        { method: 'POST', body: JSON.stringify(body) }
      );
      setOverview(res.overview);
      setVerifySecret('');
      setNewLockPin('');
      setNewPassword('');
      setSuccessMsg(
        isUr
          ? `لاک اور پاس ورڈ کامیابی سے تبدیل ہو گئے۔ ${res.revokedCount} دیگر ڈیوائسز کو لاگ آؤٹ کر دیا گیا ہے۔`
          : `Lock updated successfully. ${res.revokedCount} other device session(s) revoked.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update lock.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateBackup = async () => {
    clearFlash();
    setBusyAction('create-backup');
    try {
      const res = await apiRequest<{ overview: SecurityOverview }>('/api/security/backups', {
        method: 'POST',
        body: JSON.stringify({ label: backupLabel.trim() }),
      });
      setOverview(res.overview);
      setBackupLabel('');
      setSuccessMsg(
        isUr
          ? 'آپ کی تمام چیٹس اور محفوظ ڈیٹا کا کلاؤڈ بیک اپ تیار ہو گیا ہے۔'
          : 'Cloud backup snapshot created for your chats and saved items.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Backup failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestoreBackup = async (backupId: string) => {
    clearFlash();
    setBusyAction(`restore:${backupId}`);
    try {
      const res = await apiRequest<{ restoredChats: number; restoredSaved: number; overview: SecurityOverview }>(
        `/api/security/backups/${backupId}/restore`,
        { method: 'POST' }
      );
      setOverview(res.overview);
      setSuccessMsg(
        isUr
          ? `اس موبائل پر ${res.restoredChats} چیٹس اور ${res.restoredSaved} محفوظ آئٹمز کامیابی سے واپس آ گئے ہیں۔`
          : `Restored ${res.restoredChats} chat(s) and ${res.restoredSaved} saved item(s) to your account.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRecoverByPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFlash();
    setBusyAction('recover');
    try {
      const res = await apiRequest<{
        token: string;
        user: UserProfile;
        wipedDevicesCount: number;
        backups: SecurityOverview['backups'];
        overview: SecurityOverview;
      }>('/api/security/recover-by-phone', {
        method: 'POST',
        body: JSON.stringify({
          phone: recPhone.trim(),
          secret: recSecret.trim(),
          wipeLostDevices: recWipeOld,
          newLockPin: recNewPin.trim() || undefined,
          newPassword: recNewPassword || undefined,
        }),
      });
      setAuthToken(res.token);
      setOverview(res.overview);
      onUserRecovered(res.user, res.token);
      setRecSecret('');
      setRecNewPin('');
      setRecNewPassword('');
      setTab(res.backups.length > 0 ? 'backup' : 'devices');
      setSuccessMsg(
        isUr
          ? `مبارک ہو! آپ کا اکاؤنٹ اس نئے موبائل پر کھل گیا ہے۔ ${res.wipedDevicesCount} پرانی ڈیوائسز کو وائپ کر دیا گیا اور ${res.backups.length} کلاؤڈ بیک اپ دستیاب ہیں۔`
          : `Account recovered on this phone. ${res.wipedDevicesCount} old device(s) queued for wipe and ${res.backups.length} cloud backup(s) ready to restore.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Recovery failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const copyRecoveryCode = async () => {
    if (!generatedCode) return;
    try {
      await navigator.clipboard.writeText(generatedCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // clipboard blocked
    }
  };

  const tabs: Array<{ key: TabKey; labelEn: string; labelUr: string; icon: React.ReactNode }> = [
    { key: 'devices', labelEn: 'Devices & Wipe', labelUr: 'موبائل اور وائپ', icon: <Smartphone className="w-4 h-4" /> },
    { key: 'lock', labelEn: 'Lock PIN & Code', labelUr: 'لاک پن اور کوڈ', icon: <Lock className="w-4 h-4" /> },
    { key: 'backup', labelEn: 'Backup & Restore', labelUr: 'بیک اپ اور واپسی', icon: <CloudUpload className="w-4 h-4" /> },
    { key: 'recover', labelEn: 'Recover via Phone', labelUr: 'فون سے ڈیٹا واپس لائیں', icon: <Phone className="w-4 h-4" /> },
  ];

  const activeSessionsCount = overview?.sessions.filter((s) => !s.revoked).length ?? 0;

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6" dir={isUr ? 'rtl' : 'ltr'}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              {isUr ? 'گمشدہ موبائل گارڈ اور ریکوری' : 'Lost Phone Guard & Recovery'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              {isUr
                ? 'موبائل گم یا چوری ہونے پر گھر بیٹھے ڈیٹا ڈیلیٹ کریں، لاک پن بدلیں اور فون نمبر سے نئے موبائل پر ڈیٹا واپس لائیں۔'
                : 'Remotely wipe & sign out a lost phone, change your Lock PIN & password, and recover backups to a new device using your mobile number.'}
            </p>
          </div>
        </div>
        {user && (
          <button
            type="button"
            onClick={fetchOverview}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {isUr ? 'تازہ کریں' : 'Refresh'}
          </button>
        )}
      </div>

      {/* Summary Strip when signed in */}
      {user && overview && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">{isUr ? 'فعال ڈیوائسز' : 'Active Devices'}</p>
            <p className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">{activeSessionsCount}</p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">{isUr ? 'محفوظ فون نمبر' : 'Recovery Phone'}</p>
            <p className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums mt-1.5 truncate">
              {overview.recoveryPhone || (isUr ? 'سیٹ نہیں ہے' : 'Not set')}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">{isUr ? 'لاک پن / کوڈ' : 'Lock PIN / Code'}</p>
            <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 mt-1.5">
              {overview.hasLockPin ? (isUr ? 'پن فعال' : 'PIN On') : isUr ? 'پن نہیں' : 'No PIN'}
              {' · '}
              {overview.hasRecoveryCode ? (isUr ? 'کوڈ فعال' : 'Code On') : isUr ? 'کوڈ نہیں' : 'No Code'}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">{isUr ? 'چیٹس / محفوظ آئٹمز' : 'Chats / Saved'}</p>
            <p className="text-xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
              {overview.stats.chatSessions} / {overview.stats.savedItems}
            </p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {tabs.map((item) => {
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                clearFlash();
                setTab(item.key);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition ${
                active
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {item.icon}
              <span>{isUr ? item.labelUr : item.labelEn}</span>
            </button>
          );
        })}
      </div>

      {/* Feedback banners */}
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Gate for logged-out users on tabs other than recover */}
      {!user && tab !== 'recover' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-4">
          <ShieldCheck className="w-10 h-10 text-emerald-500 mx-auto" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {isUr ? 'اس سیکشن کے لیے لاگ ان کریں' : 'Sign in to manage devices and backups'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            {isUr
              ? 'اگر آپ کا موبائل گم ہو چکا ہے تو لاگ ان کے بغیر "فون سے ڈیٹا واپس لائیں" ٹیب سے اپنا اکاؤنٹ ریکور اور پرانا موبائل وائپ کریں۔'
              : 'If your phone is already lost, use the "Recover via Phone" tab without signing in to lock/wipe it and restore your account here.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onRequireAuth}
              className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition"
            >
              {isUr ? 'سائن ان کریں' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => setTab('recover')}
              className="px-5 py-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-sm font-medium transition"
            >
              {isUr ? 'فون نمبر سے ریکور کریں' : 'Recover via Phone'}
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: DEVICES & REMOTE WIPE */}
      {user && tab === 'devices' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {isUr ? 'لاگ ان شدہ موبائل اور ڈیوائسز' : 'Signed-In Phones & Devices'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {isUr
                    ? 'اگر کوئی موبائل گم یا چوری ہو گیا ہے تو اسے فوراً "وائپ اور لاگ آؤٹ" کریں۔'
                    : 'If any phone is lost or stolen, tap Wipe & Log Out immediately.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleWipeAllOtherDevices}
                disabled={busyAction === 'wipe-others'}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-xs font-semibold transition"
              >
                {busyAction === 'wipe-others' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                {isUr ? 'باقی تمام موبائل وائپ کریں' : 'Wipe All Other Phones'}
              </button>
            </div>

            {loading && !overview ? (
              <div className="py-10 flex justify-center text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin" />
              </div>
            ) : !overview || overview.sessions.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
                {isUr ? 'ابھی تک کوئی ٹریک کردہ سیشن نہیں ملا۔ دوبارہ لاگ ان کرنے پر یہ ڈیوائس یہاں نظر آئے گی۔' : 'No tracked sessions yet. Sign in again to track this device here.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {overview.sessions.map((s) => (
                  <div key={s.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0">
                        <Smartphone className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-medium text-slate-900 dark:text-white">{s.deviceLabel}</p>
                          {s.isCurrent && (
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                              {isUr ? 'یہ موبائل' : 'Current'}
                            </span>
                          )}
                          {s.wipeRequested && (
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300">
                              {isUr ? 'وائپ ہو چکا / قطار میں' : 'Wipe Queued'}
                            </span>
                          )}
                          {!s.wipeRequested && s.revoked && (
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                              {isUr ? 'لاگ آؤٹ' : 'Signed Out'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                          {isUr ? 'آخری بار دیکھا گیا:' : 'Last seen:'} {formatDate(s.lastSeenAt)}
                        </p>
                      </div>
                    </div>

                    {!s.isCurrent && !s.wipeRequested && (
                      <div className="flex items-center gap-2 self-end sm:self-auto">
                        {!s.revoked && (
                          <button
                            type="button"
                            onClick={() => handleRevokeSession(s.id, false)}
                            disabled={busyAction === `sess:${s.id}`}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                          >
                            {isUr ? 'لاگ آؤٹ' : 'Sign Out'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRevokeSession(s.id, true)}
                          disabled={busyAction === `sess:${s.id}`}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-600 hover:bg-rose-500 text-white transition"
                        >
                          {isUr ? 'وائپ اور لاگ آؤٹ' : 'Wipe & Log Out'}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Delete All Cloud Data */}
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-rose-700 dark:text-rose-300">
                  {isUr ? 'میرا سارا کلاؤڈ ڈیٹا مستقل طور پر ڈیلیٹ کریں' : 'Delete All My Cloud Data'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  {isUr
                    ? 'آپ کی تمام چیٹس اور محفوظ آئٹمز سرور سے ڈیلیٹ ہو جائیں گے اور باقی تمام موبائل وائپ ہو جائیں گے۔ بیک اپ محفوظ رہے گا تاکہ آپ نئے موبائل پر ڈیٹا واپس لا سکیں۔'
                    : 'Permanently erases your live cloud chats and saved items and wipes other signed-in phones. Saved backup snapshots remain available if you want to restore later.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowWipeCloudBox((v) => !v)}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 transition self-start sm:self-auto"
              >
                {showWipeCloudBox ? (isUr ? 'بند کریں' : 'Cancel') : isUr ? 'ڈیٹا ڈیلیٹ کھولیں' : 'Erase Cloud Data'}
              </button>
            </div>

            {showWipeCloudBox && (
              <form onSubmit={handleWipeCloudData} className="grid sm:grid-cols-3 gap-3 pt-3 border-t border-rose-500/20">
                <input
                  type="password"
                  value={wipeSecret}
                  onChange={(e) => setWipeSecret(e.target.value)}
                  placeholder={isUr ? 'پاس ورڈ یا ریکوری کوڈ' : 'Password or Recovery Code'}
                  required
                  className="px-3.5 py-2 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={wipeConfirmText}
                  onChange={(e) => setWipeConfirmText(e.target.value)}
                  placeholder={isUr ? 'تصدیق کے لیے DELETE لکھیں' : 'Type DELETE to confirm'}
                  required
                  className="px-3.5 py-2 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={busyAction === 'wipe-cloud'}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-sm font-semibold transition inline-flex items-center justify-center gap-2"
                >
                  {busyAction === 'wipe-cloud' && <Loader2 className="w-4 h-4 animate-spin" />}
                  {isUr ? 'سارا ڈیٹا ڈیلیٹ کریں' : 'Confirm Erase'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: LOCK PIN, RECOVERY PHONE & RECOVERY CODE */}
      {user && tab === 'lock' && (
        <div className="grid lg:grid-cols-2 gap-5">
          {/* Recovery Phone & One-time Code */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {isUr ? 'ریکوری موبائل نمبر اور کوڈ' : 'Recovery Phone & Emergency Code'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isUr
                ? 'اپنا موبائل نمبر محفوظ رکھیں تاکہ موبائل گم ہونے پر نئے فون سے فوراً اکاؤنٹ واپس لا سکیں۔'
                : 'Register your mobile number so you can recover this account and wipe a lost phone from any new device.'}
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isUr ? 'موبائل نمبر (مثلاً 03001234567)' : 'Mobile Phone Number (e.g. 03001234567)'}
                </label>
                <input
                  type="tel"
                  value={recoveryPhone}
                  onChange={(e) => setRecoveryPhone(e.target.value)}
                  placeholder="03001234567"
                  className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              {!overview?.hasLockPin && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {isUr ? 'نیا ایپ لاک پن (4 سے 6 ہندسے - اختیاری)' : 'Initial App Lock PIN (4–6 digits, optional)'}
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={setupPin}
                    onChange={(e) => setSetupPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••"
                    className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
              )}

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleSaveSetup(false)}
                  disabled={busyAction === 'save-setup'}
                  className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-medium transition inline-flex items-center gap-2"
                >
                  {busyAction === 'save-setup' && <Loader2 className="w-4 h-4 animate-spin" />}
                  {isUr ? 'نمبر محفوظ کریں' : 'Save Settings'}
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveSetup(true)}
                  disabled={busyAction === 'gen-code'}
                  className="px-4 py-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-sm font-medium transition inline-flex items-center gap-2"
                >
                  {busyAction === 'gen-code' ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                  {overview?.hasRecoveryCode
                    ? isUr
                      ? 'نیا ریکوری کوڈ بنائیں'
                      : 'Regenerate Code'
                    : isUr
                    ? 'ریکوری کوڈ بنائیں'
                    : 'Generate Recovery Code'}
                </button>
              </div>
            </div>

            {generatedCode && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-2">
                <p className="text-xs font-medium text-amber-800 dark:text-amber-200">
                  {isUr
                    ? 'یہ کوڈ صرف ایک بار دکھایا جا رہا ہے۔ اسے ابھی محفوظ کر لیں:'
                    : 'Save this emergency recovery code now — it will not be shown again:'}
                </p>
                <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 rounded-lg px-3.5 py-2.5 border border-amber-500/30">
                  <span className="font-mono text-lg font-bold tracking-widest text-slate-900 dark:text-white select-all">
                    {generatedCode}
                  </span>
                  <button
                    type="button"
                    onClick={copyRecoveryCode}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                  >
                    {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {copiedCode ? (isUr ? 'کاپی ہو گیا' : 'Copied') : isUr ? 'کاپی' : 'Copy'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Change Lock PIN & Password remotely */}
          <form
            onSubmit={handleChangeLock}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {isUr ? 'اپنا لاک پن اور پاس ورڈ تبدیل کریں' : 'Change Lock PIN & Password'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isUr
                ? 'تصدیق کے لیے موجودہ پاس ورڈ، پن یا ریکوری کوڈ درج کریں۔ باقی تمام ڈیوائسز خود لاگ آؤٹ ہو جائیں گی۔'
                : 'Verify with your current password, PIN, or recovery code. Other signed-in devices are automatically locked out.'}
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isUr ? 'موجودہ پاس ورڈ / پن / ریکوری کوڈ' : 'Current Password, PIN, or Recovery Code'}
                </label>
                <input
                  type="password"
                  value={verifySecret}
                  onChange={(e) => setVerifySecret(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isUr ? 'نیا لاک پن (4 سے 6 ہندسے)' : 'New App Lock PIN (4–6 digits)'}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={newLockPin}
                  onChange={(e) => setNewLockPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isUr ? 'نیا پاس ورڈ (کم از کم 8 حروف - اختیاری)' : 'New Password (min 8 chars, optional)'}
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={wipeOthersOnChange}
                  onChange={(e) => setWipeOthersOnChange(e.target.checked)}
                  className="rounded border-slate-400 text-emerald-600 focus:ring-emerald-500"
                />
                <span>
                  {isUr
                    ? 'تبدیلی کے بعد دیگر تمام موبائل ریموٹ وائپ اور لاگ آؤٹ کریں'
                    : 'Also remotely wipe & sign out all other devices'}
                </span>
              </label>

              <button
                type="submit"
                disabled={busyAction === 'change-lock'}
                className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-medium transition inline-flex items-center justify-center gap-2"
              >
                {busyAction === 'change-lock' && <Loader2 className="w-4 h-4 animate-spin" />}
                {isUr ? 'لاک تبدیل کریں' : 'Update Lock & Password'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 3: CLOUD BACKUP & RESTORE */}
      {user && tab === 'backup' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {isUr ? 'نیا کلاؤڈ بیک اپ بنائیں' : 'Create Cloud Backup Snapshot'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isUr
                ? 'آپ کی تمام چیٹس اور محفوظ مواد محفوظ کلاؤڈ اسنیپ شاٹ میں جمع ہو جائیں گے تاکہ نئے موبائل پر ایک کلک میں واپس آ سکیں۔'
                : 'Save a snapshot of your chat history and saved vault items so you can restore them onto a new phone anytime.'}
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={backupLabel}
                onChange={(e) => setBackupLabel(e.target.value)}
                maxLength={80}
                placeholder={isUr ? 'بیک اپ کا نام (مثلاً میرا فون بیک اپ)' : 'Backup label (e.g. Before Travel)'}
                className="flex-1 px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={handleCreateBackup}
                disabled={busyAction === 'create-backup'}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-medium transition"
              >
                {busyAction === 'create-backup' ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudUpload className="w-4 h-4" />}
                {isUr ? 'ابھی بیک اپ بنائیں' : 'Create Cloud Backup Now'}
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {isUr ? 'محفوظ شدہ بیک اپ (آخری 10)' : 'Saved Backups (Latest 10)'}
            </h3>
            {!overview || overview.backups.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
                {isUr ? 'ابھی کوئی بیک اپ موجود نہیں۔ اوپر بٹن دبا کر پہلا بیک اپ محفوظ کریں۔' : 'No backups yet. Create your first snapshot above.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {overview.backups.map((b) => (
                  <div key={b.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{b.label}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                        {b.itemsCount} {isUr ? 'آئٹمز' : 'items'} · {formatDate(b.createdAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRestoreBackup(b.id)}
                      disabled={busyAction === `restore:${b.id}`}
                      className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition self-start sm:self-auto"
                    >
                      {busyAction === `restore:${b.id}` ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CloudDownload className="w-3.5 h-3.5" />
                      )}
                      {isUr ? 'اس فون پر بحال کریں' : 'Restore to This Phone'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: RECOVER VIA MOBILE PHONE (WORKS EVEN SIGNED OUT) */}
      {tab === 'recover' && (
        <form
          onSubmit={handleRecoverByPhone}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4 max-w-2xl"
        >
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {isUr ? 'موبائل نمبر سے نئے فون پر اکاؤنٹ اور ڈیٹا واپس لائیں' : 'Recover & Transfer Data via Mobile Phone'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isUr
                ? 'لاگ ان کی ضرورت نہیں۔ اپنا رجسٹرڈ موبائل نمبر اور پاس ورڈ یا 8 حروف کا ریکوری کوڈ درج کریں۔ آپ گمشدہ فون کو ریموٹ وائپ کر کے نیا لاک پن بھی لگا سکتے ہیں۔'
                : 'Works even when signed out. Enter your registered mobile number and your password or 8-char recovery code to unlock this phone, wipe your lost device, and access your backups.'}
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {isUr ? 'رجسٹرڈ موبائل نمبر' : 'Registered Mobile Number'}
              </label>
              <input
                type="tel"
                value={recPhone}
                onChange={(e) => setRecPhone(e.target.value)}
                placeholder="03001234567"
                required
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {isUr ? 'اکاؤنٹ پاس ورڈ یا ریکوری کوڈ' : 'Account Password or Recovery Code'}
              </label>
              <input
                type="password"
                value={recSecret}
                onChange={(e) => setRecSecret(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {isUr ? 'نیا لاک پن (4–6 ہندسے، اختیاری)' : 'New Lock PIN (4–6 digits, optional)'}
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={recNewPin}
                onChange={(e) => setRecNewPin(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {isUr ? 'نیا پاس ورڈ (8+ حروف، اختیاری)' : 'New Password (8+ chars, optional)'}
              </label>
              <input
                type="password"
                value={recNewPassword}
                onChange={(e) => setRecNewPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={recWipeOld}
              onChange={(e) => setRecWipeOld(e.target.checked)}
              className="rounded border-slate-400 text-rose-600 focus:ring-rose-500"
            />
            <span>
              {isUr
                ? 'میرے گمشدہ پرانے موبائل کو ریموٹ وائپ اور لاگ آؤٹ کریں'
                : 'Remotely wipe & log out my lost phone immediately'}
            </span>
          </label>

          <button
            type="submit"
            disabled={busyAction === 'recover'}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold transition"
          >
            {busyAction === 'recover' ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            {isUr ? 'اس موبائل پر اکاؤنٹ واپس لائیں' : 'Recover Account on This Phone'}
          </button>
        </form>
      )}

      {/* Honest OS-Level Security Note */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          {isUr
            ? 'اہم وضاحت: یہ ویب / PWA فیچر صرف HASSAN AI کے اندر آپ کا اکاؤنٹ، چیٹس، محفوظ مواد اور ایپ ڈیٹا لاک اور وائپ کر سکتا ہے۔ اگر آپ پورا Android موبائل لاک یا ری سیٹ کرنا چاہتے ہیں تو Google Find My Device استعمال کریں۔'
            : 'Important: This web/PWA guard locks and wipes your HASSAN AI account, chats, saved vault, and local app data. To lock or factory-reset an entire Android phone outside the app, use Google Find My Device.'}
        </p>
        <a
          href="https://www.google.com/android/find"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline shrink-0"
        >
          <span>Google Find My Device</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );
};
