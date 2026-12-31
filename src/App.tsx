import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Bookmark,
  Clock,
  CreditCard,
  Globe,
  Home,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Search,
  Settings,
  Shield,
  Sun,
  X,
} from 'lucide-react';
import { AccountPages } from './components/AccountPages';
import {
  AdNativeCard,
  AdSideRail,
  FloatingPopunderSponsorBar,
  ResponsiveTopAdBanner,
} from './components/AdBannerFrame';
import { AdInterstitialModal, type AdGateReason } from './components/AdInterstitialModal';
import { AdminDashboard } from './components/AdminDashboard';
import { AD_INTERSTITIAL_COOLDOWN_MS } from './config/ads';
import { AuthView } from './components/AuthView';
import { AutoPublisherWorkspace } from './components/AutoPublisherWorkspace';
import { CameraStudioWorkspace } from './components/CameraStudioWorkspace';
import { ChatWorkspace } from './components/ChatWorkspace';
import { ConnectWorkspace } from './components/ConnectWorkspace';
import { CreatorHubWorkspace } from './components/CreatorHubWorkspace';
import { DeviceGuardWorkspace } from './components/DeviceGuardWorkspace';
import { GamesArcadeWorkspace } from './components/GamesArcadeWorkspace';
import { ImageWorkspace } from './components/ImageWorkspace';
import { LandingPage } from './components/LandingPage';
import { LiveStudioWorkspace } from './components/LiveStudioWorkspace';
import { HassanLogo } from './components/Logo';
import { OfflineBanner } from './components/OfflineBanner';
import { PricingPreview } from './components/PricingPreview';
import { ProjectBuilderWorkspace } from './components/ProjectBuilderWorkspace';
import { PublicShowcaseWorkspace } from './components/PublicShowcaseWorkspace';
import { PWAInstallButton } from './components/PWAInstallButton';
import { MarketplaceWorkspace } from './components/MarketplaceWorkspace';
import { SocialServicesWorkspace } from './components/SocialServicesWorkspace';
import { SavedVaultWorkspace } from './components/SavedVaultWorkspace';
import { ShopCalculator } from './components/ShopCalculator';
import { StandardToolWorkspace } from './components/StandardToolWorkspace';
import { StaticPages } from './components/StaticPages';
import { StudyStudioWorkspace } from './components/StudyStudioWorkspace';
import { SwitchAccountModal } from './components/SwitchAccountModal';
import { ToolIcon } from './components/ToolIcon';
import { VideoWorkspace } from './components/VideoWorkspace';
import { VoiceWorkspace } from './components/VoiceWorkspace';
import { VpnStoreWorkspace } from './components/VpnStoreWorkspace';
import { WatchEarnWorkspace } from './components/WatchEarnWorkspace';
import { WhatsAppBotWorkspace } from './components/WhatsAppBotWorkspace';
import { apiRequest, getAuthToken, getCachedUser, saveCachedUser, setAuthToken, setRemoteWipeHandler, upsertSavedAccount, type ApiError } from './lib/api';
import { COPY } from './lib/i18n';
import {
  TOOLS_CATALOG,
  type Language,
  type ThemeMode,
  type ToolId,
  type UserProfile,
} from './types/hassan';

type AppRoute =
  | 'landing'
  | 'workspace'
  | 'auth'
  | 'pricing'
  | 'about'
  | 'contact'
  | 'privacy'
  | 'terms';

type WorkspaceTab =
  | { kind: 'tool'; toolId: ToolId }
  | { kind: 'account'; section: 'dashboard' | 'topup' | 'saved' | 'usage' | 'settings' }
  | { kind: 'admin' };

export default function App() {
  const [route, setRoute] = useState<AppRoute>('landing');
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>({ kind: 'tool', toolId: 'creator-hub' });
  const [user, setUser] = useState<UserProfile | null>(() => getCachedUser<UserProfile>());
  const [language, setLanguage] = useState<Language>(() => getCachedUser<UserProfile>()?.language || 'en');
  const [theme, setTheme] = useState<ThemeMode>(() => getCachedUser<UserProfile>()?.theme || 'dark');
  const [initialChatPrompt, setInitialChatPrompt] = useState<string | undefined>(undefined);
  const [historySessionId, setHistorySessionId] = useState<string | null>(null);
  const [toolSearch, setToolSearch] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [paidVideoConfigured, setPaidVideoConfigured] = useState(false);
  const [pendingReferralCode, setPendingReferralCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const fromQuery = new URLSearchParams(window.location.search).get('ref')?.trim().toUpperCase() || '';
    if (fromQuery) {
      window.localStorage.setItem('hassan_pending_ref', fromQuery);
      return fromQuery;
    }
    return window.localStorage.getItem('hassan_pending_ref') || '';
  });
  const [authPreset, setAuthPreset] = useState<{ email?: string; mode?: 'login' | 'signup' }>({});
  const [remoteWipeBanner, setRemoteWipeBanner] = useState('');
  const [switchAccountOpen, setSwitchAccountOpen] = useState(false);
  const [adGate, setAdGate] = useState<{ open: boolean; reason: AdGateReason; seq: number }>({
    open: false,
    reason: 'app-open',
    seq: 0,
  });
  const pendingAdActionRef = useRef<(() => void) | null>(null);
  const lastAdShownAtRef = useRef<number>(0);
  const appOpenShownRef = useRef(false);

  const triggerAdGate = useCallback((reason: AdGateReason, afterAction?: () => void, force = false) => {
    const now = Date.now();
    if (!force && now - lastAdShownAtRef.current < AD_INTERSTITIAL_COOLDOWN_MS) {
      afterAction?.();
      return;
    }
    lastAdShownAtRef.current = now;
    pendingAdActionRef.current = afterAction || null;
    setAdGate((prev) => ({ open: true, reason, seq: prev.seq + 1 }));
  }, []);

  const handleCloseAdGate = useCallback(() => {
    lastAdShownAtRef.current = Date.now();
    setAdGate((prev) => ({ ...prev, open: false }));
    const action = pendingAdActionRef.current;
    pendingAdActionRef.current = null;
    action?.();
  }, []);

  // Show full-screen 30s App-Open ad on every fresh app open (excluding login/admin)
  useEffect(() => {
    if (appOpenShownRef.current) return;
    if (route === 'auth') return;
    if (workspaceTab.kind === 'admin') return;
    appOpenShownRef.current = true;
    triggerAdGate('app-open', undefined, true);
  }, [route, workspaceTab.kind, triggerAdGate]);

  const t = COPY[language];
  const isUr = language === 'ur';

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  useEffect(() => {
    apiRequest<{ paidVideoConfigured: boolean }>('/api/health')
      .then((d) => setPaidVideoConfigured(Boolean(d.paidVideoConfigured)))
      .catch(() => {});
  }, []);

  // Automatically restore & refresh persistent sign-in on every app open/reload
  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;
    let active = true;
    apiRequest<{ user: UserProfile }>('/api/auth/me')
      .then((res) => {
        if (!active || !res.user) return;
        setUser(res.user);
        saveCachedUser(res.user);
        upsertSavedAccount(token, res.user);
        setLanguage(res.user.language);
        setTheme(res.user.theme);
      })
      .catch((err: ApiError) => {
        if (!active) return;
        // Only clear saved sign-in if server explicitly rejected token (401), never on temporary offline errors
        if (err?.status === 401) {
          setAuthToken(null);
          saveCachedUser(null);
          setUser(null);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // Support deep links from PWA home-screen shortcuts & Google Search (e.g. /?tool=marketplace)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const toolParam = new URLSearchParams(window.location.search).get('tool')?.trim();
    if (toolParam && TOOLS_CATALOG.some((item) => item.id === toolParam)) {
      setWorkspaceTab({ kind: 'tool', toolId: toolParam as ToolId });
      setRoute('workspace');
    }
  }, []);

  useEffect(() => {
    setRemoteWipeHandler((reason) => {
      setUser(null);
      setHistorySessionId(null);
      setRemoteWipeBanner(reason);
      setRoute('auth');
    });
    return () => setRemoteWipeHandler(null);
  }, []);

  const toggleTheme = () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (user) {
      apiRequest('/api/user/profile', {
        method: 'PATCH',
        body: JSON.stringify({ theme: next }),
      }).catch(() => {});
    }
  };

  const toggleLanguage = () => {
    const next: Language = language === 'en' ? 'ur' : 'en';
    setLanguage(next);
    if (user) {
      apiRequest('/api/user/profile', {
        method: 'PATCH',
        body: JSON.stringify({ language: next }),
      }).catch(() => {});
    }
  };

  const openWorkspaceTool = (toolId: ToolId = 'chat', prompt?: string) => {
    const navigate = () => {
      if (prompt) setInitialChatPrompt(prompt);
      setHistorySessionId(null);
      setWorkspaceTab({ kind: 'tool', toolId });
      setRoute('workspace');
      setSidebarOpen(false);
    };
    triggerAdGate('switch-feature', navigate);
  };

  const openPage = (
    page: 'auth' | 'pricing' | 'about' | 'contact' | 'privacy' | 'terms' | 'admin' | 'dashboard'
  ) => {
    if (page === 'admin') {
      setWorkspaceTab({ kind: 'admin' });
      setRoute('workspace');
      return;
    }
    if (page === 'dashboard') {
      if (!user) {
        setRoute('auth');
        return;
      }
      setWorkspaceTab({ kind: 'account', section: 'dashboard' });
      setRoute('workspace');
      return;
    }
    setRoute(page);
  };

  const handleAuthSuccess = (loggedInUser: UserProfile) => {
    setUser(loggedInUser);
    saveCachedUser(loggedInUser);
    const tok = getAuthToken();
    if (tok) upsertSavedAccount(tok, loggedInUser);
    setLanguage(loggedInUser.language);
    setTheme(loggedInUser.theme);
    setWorkspaceTab({ kind: 'tool', toolId: 'creator-hub' });
    setRoute('workspace');
  };

  const handleLogout = () => {
    setAuthToken(null);
    saveCachedUser(null);
    setUser(null);
    setHistorySessionId(null);
    setRoute('landing');
  };

  const handleCreditsUpdated = useCallback((credits: number) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, credits };
      saveCachedUser(next);
      const tok = getAuthToken();
      if (tok) upsertSavedAccount(tok, next);
      return next;
    });
  }, []);

  if (route === 'landing') {
    return (
      <>
        <LandingPage
          language={language}
          theme={theme}
          user={user}
          onToggleLanguage={toggleLanguage}
          onToggleTheme={toggleTheme}
          onOpenWorkspace={openWorkspaceTool}
          onOpenPage={openPage}
        />
        <AdInterstitialModal
          open={adGate.open}
          reason={adGate.reason}
          adKey={adGate.seq}
          language={language}
          onContinue={handleCloseAdGate}
          onOpenWatchAds={() => {
            pendingAdActionRef.current = null;
            setAdGate((prev) => ({ ...prev, open: false }));
            setHistorySessionId(null);
            setWorkspaceTab({ kind: 'tool', toolId: 'watch-earn' });
            setRoute('workspace');
          }}
        />
        <FloatingPopunderSponsorBar language={language} />
      </>
    );
  }

  if (route === 'auth') {
    return (
      <div className="min-h-screen">
        {remoteWipeBanner && (
          <div className="bg-rose-600 text-white px-4 py-3 text-center text-sm font-medium flex items-center justify-center gap-3">
            <span>{remoteWipeBanner}</span>
            <button
              type="button"
              onClick={() => setRemoteWipeBanner('')}
              className="underline text-xs opacity-90 hover:opacity-100"
            >
              {isUr ? 'بند کریں' : 'Dismiss'}
            </button>
          </div>
        )}
        <AuthView
          language={language}
          initialEmail={authPreset.email}
          initialMode={authPreset.mode}
          initialReferralCode={pendingReferralCode}
          onSuccess={(loggedInUser) => {
            setPendingReferralCode('');
            setAuthPreset({});
            setRemoteWipeBanner('');
            handleAuthSuccess(loggedInUser);
          }}
          onBack={() => setRoute('landing')}
          onContinueGuest={() => openWorkspaceTool('chat')}
        />
      </div>
    );
  }

  if (route === 'pricing') {
    return (
      <PricingPreview
        language={language}
        onBack={() => setRoute('landing')}
        onGetStarted={() => (user ? openWorkspaceTool('chat') : setRoute('auth'))}
        onBuyCredits={() => {
          if (user) {
            setWorkspaceTab({ kind: 'account', section: 'topup' });
            setRoute('workspace');
          } else {
            setRoute('auth');
          }
        }}
      />
    );
  }

  if (route === 'about' || route === 'contact' || route === 'privacy' || route === 'terms') {
    return (
      <StaticPages
        page={route}
        language={language}
        onBack={() => setRoute('landing')}
        onNavigate={(nextPage) => setRoute(nextPage)}
      />
    );
  }

  // Workspace Shell (16 Tools + User Account + Protected Admin)
  const filteredTools = TOOLS_CATALOG.filter((tool) => {
    const q = toolSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      tool.nameEn.toLowerCase().includes(q) ||
      tool.nameUr.includes(q) ||
      tool.category.toLowerCase().includes(q)
    );
  });

  const activeToolId = workspaceTab.kind === 'tool' ? workspaceTab.toolId : null;
  const activeToolMeta = activeToolId ? TOOLS_CATALOG.find((x) => x.id === activeToolId) : null;

  const breadcrumbLabel =
    workspaceTab.kind === 'tool'
      ? isUr
        ? activeToolMeta?.nameUr
        : activeToolMeta?.nameEn
      : workspaceTab.kind === 'admin'
        ? t.adminPanel
        : workspaceTab.section === 'dashboard'
          ? t.dashboard
          : workspaceTab.section === 'topup'
            ? (isUr ? 'کریڈٹس خریدیں' : 'Buy Credits')
            : workspaceTab.section === 'saved'
              ? t.savedContent
              : workspaceTab.section === 'usage'
                ? t.usageHistory
                : t.accountSettings;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#090E23] border-e border-slate-200 dark:border-slate-800">
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => {
            setSidebarOpen(false);
            triggerAdGate('close-feature', () => setRoute('landing'));
          }}
          className="cursor-pointer"
        >
          <HassanLogo />
        </button>
        <button
          type="button"
          aria-label="Close Sidebar"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Search Tools */}
      <div className="p-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={toolSearch}
            onChange={(e) => setToolSearch(e.target.value)}
            placeholder={t.searchToolsPlaceholder}
            className="w-full ps-8 pe-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D132D] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {/* Tools + Account Navigation */}
      <div className="flex-1 overflow-y-auto p-3 space-y-5">
        <div className="space-y-1">
          <div className="px-2.5 py-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            {isUr ? '26 ٹولز اور فیچرز' : 'Tools (26)'}
          </div>
          {filteredTools.map((tool) => {
            const isActive = workspaceTab.kind === 'tool' && workspaceTab.toolId === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => {
                  const nextTool = tool.id;
                  if (workspaceTab.kind === 'tool' && workspaceTab.toolId === nextTool) {
                    setSidebarOpen(false);
                    return;
                  }
                  const go = () => {
                    setWorkspaceTab({ kind: 'tool', toolId: nextTool });
                    setSidebarOpen(false);
                  };
                  triggerAdGate('switch-feature', go);
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-indigo-600 text-white font-medium'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <ToolIcon name={tool.iconName} className="w-4 h-4 shrink-0" />
                  <span className="truncate">{isUr ? tool.nameUr : tool.nameEn}</span>
                </span>
                <span className={`font-mono text-[10px] tabular-nums shrink-0 ${isActive ? 'text-indigo-100' : 'text-slate-400'}`}>
                  {tool.creditCost}c
                </span>
              </button>
            );
          })}
        </div>

        <div className="space-y-1 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="px-2.5 py-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            {isUr ? 'اکاؤنٹ اور نظام' : 'Account & Platform'}
          </div>
          {user && (
            <>
              {(
                [
                  { id: 'dashboard', label: t.dashboard, icon: LayoutDashboard },
                  { id: 'topup', label: isUr ? 'کریڈٹس خریدیں' : 'Buy Credits', icon: CreditCard },
                  { id: 'saved', label: t.savedContent, icon: Bookmark },
                  { id: 'usage', label: t.usageHistory, icon: Clock },
                  { id: 'settings', label: t.accountSettings, icon: Settings },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const isActive = workspaceTab.kind === 'account' && workspaceTab.section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (workspaceTab.kind === 'account' && workspaceTab.section === item.id) {
                        setSidebarOpen(false);
                        return;
                      }
                      triggerAdGate('switch-feature', () => {
                        setWorkspaceTab({ kind: 'account', section: item.id });
                        setSidebarOpen(false);
                      });
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-indigo-600 text-white font-medium'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </>
          )}

          <button
            type="button"
            onClick={() => {
              setWorkspaceTab({ kind: 'admin' });
              setSidebarOpen(false);
            }}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
              workspaceTab.kind === 'admin'
                ? 'bg-indigo-600 text-white font-medium'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
            }`}
          >
            <Shield className="w-4 h-4 shrink-0" />
            <span>{t.adminPanel}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              triggerAdGate('close-feature', () => setRoute('landing'));
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 cursor-pointer"
          >
            <Home className="w-4 h-4 shrink-0" />
            <span>{t.navHome}</span>
          </button>
        </div>
      </div>

      {/* Bottom User Strip */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0">
        {user ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{user.name}</div>
              <div className="text-[11px] font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                {user.credits} {t.creditsLabel}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSidebarOpen(false);
                  setSwitchAccountOpen(true);
                }}
                title={isUr ? 'اکاؤنٹ بدلیں / نیا بنائیں' : 'Switch or Create Account'}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer shrink-0"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleLogout}
                title={t.logout}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-500 cursor-pointer shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                setSidebarOpen(false);
                setSwitchAccountOpen(true);
              }}
              className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium cursor-pointer flex items-center justify-center gap-1.5"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>{isUr ? 'اکاؤنٹ بنائیں / بدلیں' : 'Create / Switch Account'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div dir={isUr ? 'rtl' : 'ltr'} className="min-h-screen flex bg-slate-50 dark:bg-[#060918] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-72 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[85vw] h-full shadow-2xl">{sidebarContent}</div>
          <div className="flex-1 bg-black/50" onClick={() => setSidebarOpen(false)} />
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
        <header className="sticky top-0 z-30 h-14 sm:h-16 px-3 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#060918]/90 backdrop-blur-md flex items-center justify-between gap-2 sm:gap-4 min-w-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              aria-label="Open Menu"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 truncate min-w-0">
              <span className="hidden sm:inline text-slate-400">HASSAN AI / </span>
              <span className="text-slate-900 dark:text-white font-semibold">{breadcrumbLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setWorkspaceTab({ kind: 'tool', toolId: 'watch-earn' });
                setSidebarOpen(false);
              }}
              title={isUr ? 'اشتہار دیکھیں اور کریڈٹ کمائیں' : 'Watch Ads & Earn'}
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] sm:text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Megaphone className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">{isUr ? 'اشتہار دیکھیں' : 'Watch Ads'}</span>
            </button>
            <PWAInstallButton language={language} compact />
            {user && (
              <>
                <button
                  type="button"
                  onClick={() => setSwitchAccountOpen(true)}
                  title={isUr ? 'اکاؤنٹ بدلیں / نیا بنائیں' : 'Switch Account'}
                  className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span className="hidden sm:inline">{isUr ? 'اکاؤنٹ بدلیں' : 'Switch'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setWorkspaceTab({ kind: 'account', section: 'usage' })}
                  className="px-2 sm:px-3 py-1.5 rounded-lg bg-indigo-600/10 dark:bg-indigo-500/15 border border-indigo-500/30 text-[11px] sm:text-xs font-mono font-semibold tabular-nums text-indigo-700 dark:text-indigo-300 cursor-pointer whitespace-nowrap"
                >
                  {user.credits} <span className="hidden sm:inline">{t.creditsLabel}</span>
                  <span className="sm:hidden">c</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={toggleLanguage}
              title="Switch English / Urdu"
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-[11px] sm:text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              <span>{language === 'en' ? 'اردو' : 'EN'}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle Light/Dark Theme"
              className="p-1.5 sm:p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-600" />}
            </button>
            {!user && (
              <button
                type="button"
                onClick={() => setRoute('auth')}
                className="px-2.5 sm:px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] sm:text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                {t.signIn}
              </button>
            )}
          </div>
        </header>

        {workspaceTab.kind !== 'admin' && (
          <div className="px-3 sm:px-6 pt-2 border-b border-slate-200/70 dark:border-slate-800/70 bg-white/50 dark:bg-[#060918]/50">
            <ResponsiveTopAdBanner label={isUr ? 'اسپانسرڈ' : 'Sponsored'} />
          </div>
        )}

        <div className="flex-1 flex justify-center min-w-0">
        <main className="flex-1 p-3 sm:p-6 max-w-6xl w-full min-w-0">
          {workspaceTab.kind === 'tool' && workspaceTab.toolId === 'chat' && (
            <ChatWorkspace
              language={language}
              user={user}
              initialPrompt={initialChatPrompt}
              onConsumeInitialPrompt={() => setInitialChatPrompt(undefined)}
              onCreditsUpdated={handleCreditsUpdated}
              onRequireAuth={() => setRoute('auth')}
              activeSessionIdFromHistory={historySessionId}
            />
          )}

          {workspaceTab.kind === 'tool' && workspaceTab.toolId === 'image' && (
            <ImageWorkspace
              language={language}
              user={user}
              onCreditsUpdated={handleCreditsUpdated}
              onRequireAuth={() => setRoute('auth')}
            />
          )}

          {workspaceTab.kind === 'tool' && workspaceTab.toolId === 'video' && (
            <VideoWorkspace
              language={language}
              user={user}
              paidVideoConfigured={paidVideoConfigured}
              initialPrompt={initialChatPrompt}
              onConsumeInitialPrompt={() => setInitialChatPrompt(undefined)}
              onCreditsUpdated={handleCreditsUpdated}
              onRequireAuth={() => setRoute('auth')}
            />
          )}

          {workspaceTab.kind === 'tool' && workspaceTab.toolId === 'voice' && (
            <VoiceWorkspace
              language={language}
              user={user}
              onCreditsUpdated={handleCreditsUpdated}
              onRequireAuth={() => setRoute('auth')}
            />
          )}

          {workspaceTab.kind === 'tool' && workspaceTab.toolId === 'calculator' && (
            <ShopCalculator language={language} />
          )}

          {workspaceTab.kind === 'tool' && workspaceTab.toolId === 'connect' && (
            <ConnectWorkspace
              language={language}
              user={user}
              onRequireAuth={() => setRoute('auth')}
            />
          )}

          {workspaceTab.kind === 'tool' && workspaceTab.toolId === 'website-builder' && (
            <ProjectBuilderWorkspace
              key="website-builder"
              mode="website"
              language={language}
              user={user}
              onCreditsUpdated={handleCreditsUpdated}
              onRequireAuth={() => setRoute('auth')}
              onOpenPublicShowcase={() => openWorkspaceTool('public-showcase')}
            />
          )}

          {workspaceTab.kind === 'tool' && workspaceTab.toolId === 'app-builder' && (
            <ProjectBuilderWorkspace
              key="app-builder"
              mode="app"
              language={language}
              user={user}
              onCreditsUpdated={handleCreditsUpdated}
              onRequireAuth={() => setRoute('auth')}
              onOpenPublicShowcase={() => openWorkspaceTool('public-showcase')}
            />
          )}

          {workspaceTab.kind === 'tool' && workspaceTab.toolId === 'public-showcase' && (
            <PublicShowcaseWorkspace
              language={language}
              user={user}
              onCreateWebsite={() => openWorkspaceTool('website-builder')}
              onCreateApp={() => openWorkspaceTool('app-builder')}
            />
          )}

          {workspaceTab.kind === 'tool' && workspaceTab.toolId === 'vpn-store' && (
            <VpnStoreWorkspace
              language={language}
              user={user}
              onRequireAuth={() => setRoute('auth')}
            />
          )}

          {workspaceTab.kind === 'tool' && workspaceTab.toolId === 'saved-vault' && (
            <SavedVaultWorkspace
              language={language}
              user={user}
              onRequireAuth={() => setRoute('auth')}
            />
          )}

          {workspaceTab.kind === 'tool' && workspaceTab.toolId === 'games-arcade' && (
            <GamesArcadeWorkspace
              language={language}
              user={user}
              onCreditsUpdated={handleCreditsUpdated}
              onRequireAuth={() => setRoute('auth')}
            />
          )}

          {workspaceTab.kind === 'tool' && workspaceTab.toolId === 'live-studio' && (
            <LiveStudioWorkspace
              language={language}
              user={user}
              onRequireAuth={() => setRoute('auth')}
            />
          )}

          {workspaceTab.kind === 'tool' && workspaceTab.toolId === 'auto-publisher' && (
            <AutoPublisherWorkspace
              language={language}
              user={user}
              onCreditsUpdated={handleCreditsUpdated}
              onRequireAuth={() => setRoute('auth')}
              onOpenVideoWithPrompt={(prompt) => openWorkspaceTool('video', prompt)}
            />
          )}

          {workspaceTab.kind === 'tool' && workspaceTab.toolId === 'study' && (
            <StudyStudioWorkspace
              language={language}
              user={user}
              onCreditsUpdated={handleCreditsUpdated}
              onRequireAuth={() => setRoute('auth')}
            />
          )}

          {workspaceTab.kind === 'tool' && workspaceTab.toolId === 'whatsapp-bot' && (
            <WhatsAppBotWorkspace
              language={language}
              user={user}
              onRequireAuth={() => setRoute('auth')}
            />
          )}

          {workspaceTab.kind === 'tool' && workspaceTab.toolId === 'camera-studio' && (
            <CameraStudioWorkspace
              language={language}
              user={user}
              onRequireAuth={() => setRoute('auth')}
            />
          )}

          {workspaceTab.kind === 'tool' && workspaceTab.toolId === 'social-services' && (
            <SocialServicesWorkspace
              language={language}
              user={user}
              onRequireAuth={() => setRoute('auth')}
            />
          )}

          {workspaceTab.kind === 'tool' && workspaceTab.toolId === 'marketplace' && (
            <MarketplaceWorkspace
              language={language}
              user={user}
              onRequireAuth={() => setRoute('auth')}
            />
          )}

          {workspaceTab.kind === 'tool' && workspaceTab.toolId === 'device-guard' && (
            <DeviceGuardWorkspace
              language={language}
              user={user}
              onRequireAuth={() => setRoute('auth')}
              onUserRecovered={(recoveredUser, token) => {
                setAuthToken(token);
                saveCachedUser(recoveredUser);
                upsertSavedAccount(token, recoveredUser);
                setUser(recoveredUser);
                setLanguage(recoveredUser.language);
                setTheme(recoveredUser.theme);
                setRemoteWipeBanner('');
              }}
            />
          )}

          {workspaceTab.kind === 'tool' && workspaceTab.toolId === 'creator-hub' && (
            <CreatorHubWorkspace
              language={language}
              user={user}
              onCreditsUpdated={handleCreditsUpdated}
              onRequireAuth={() => setRoute('auth')}
              onOpenSwitchAccount={() => setSwitchAccountOpen(true)}
            />
          )}

          {workspaceTab.kind === 'tool' && workspaceTab.toolId === 'watch-earn' && (
            <WatchEarnWorkspace
              language={language}
              user={user}
              onCreditsUpdated={handleCreditsUpdated}
              onRequireAuth={() => setRoute('auth')}
            />
          )}

          {workspaceTab.kind === 'tool' &&
            workspaceTab.toolId !== 'chat' &&
            workspaceTab.toolId !== 'image' &&
            workspaceTab.toolId !== 'video' &&
            workspaceTab.toolId !== 'voice' &&
            workspaceTab.toolId !== 'calculator' &&
            workspaceTab.toolId !== 'connect' &&
            workspaceTab.toolId !== 'website-builder' &&
            workspaceTab.toolId !== 'app-builder' &&
            workspaceTab.toolId !== 'public-showcase' &&
            workspaceTab.toolId !== 'vpn-store' &&
            workspaceTab.toolId !== 'saved-vault' &&
            workspaceTab.toolId !== 'games-arcade' &&
            workspaceTab.toolId !== 'live-studio' &&
            workspaceTab.toolId !== 'auto-publisher' &&
            workspaceTab.toolId !== 'whatsapp-bot' &&
            workspaceTab.toolId !== 'study' &&
            workspaceTab.toolId !== 'camera-studio' &&
            workspaceTab.toolId !== 'social-services' &&
            workspaceTab.toolId !== 'marketplace' &&
            workspaceTab.toolId !== 'device-guard' &&
            workspaceTab.toolId !== 'creator-hub' &&
            workspaceTab.toolId !== 'watch-earn' && (
              <StandardToolWorkspace
                toolId={workspaceTab.toolId}
                language={language}
                user={user}
                onCreditsUpdated={handleCreditsUpdated}
                onRequireAuth={() => setRoute('auth')}
              />
            )}

          {workspaceTab.kind === 'account' && user && (
            <AccountPages
              section={workspaceTab.section}
              user={user}
              language={language}
              theme={theme}
              onUpdateUser={setUser}
              onChangeLanguage={setLanguage}
              onChangeTheme={setTheme}
              onOpenTool={(toolId, sessionId) => {
                setHistorySessionId(sessionId || null);
                setWorkspaceTab({ kind: 'tool', toolId });
              }}
              onOpenTopUp={() => setWorkspaceTab({ kind: 'account', section: 'topup' })}
            />
          )}

          {workspaceTab.kind === 'admin' && (
            <AdminDashboard
              user={user}
              onUserUpdated={setUser}
              onRequireAuth={() => {
                setAuthPreset({});
                setRoute('auth');
              }}
              onOpenAdminGmailAuth={() => {
                setAuthToken(null);
                setUser(null);
                setAuthPreset({ email: 'hunzalam72@gmail.com', mode: 'login' });
                setRoute('auth');
              }}
            />
          )}
          {workspaceTab.kind !== 'admin' && (
            <div className="mt-8">
              <AdNativeCard label={isUr ? 'اسپانسرڈ اشتہارات' : 'Sponsored'} />
            </div>
          )}
        </main>
        {workspaceTab.kind !== 'admin' && <AdSideRail />}
        </div>
      </div>
      <SwitchAccountModal
        open={switchAccountOpen}
        language={language}
        currentUser={user}
        onClose={() => setSwitchAccountOpen(false)}
        onAccountSwitched={(_token, nextUser) => {
          setUser(nextUser);
          setLanguage(nextUser.language);
          setTheme(nextUser.theme);
          setHistorySessionId(null);
        }}
      />
      <AdInterstitialModal
        open={adGate.open}
        reason={adGate.reason}
        adKey={adGate.seq}
        language={language}
        onContinue={handleCloseAdGate}
        onOpenWatchAds={() => {
          pendingAdActionRef.current = null;
          setAdGate((prev) => ({ ...prev, open: false }));
          setHistorySessionId(null);
          setWorkspaceTab({ kind: 'tool', toolId: 'watch-earn' });
          setRoute('workspace');
        }}
      />
      {workspaceTab.kind !== 'admin' && <FloatingPopunderSponsorBar language={language} />}
      <OfflineBanner language={language} />
    </div>
  );
}
