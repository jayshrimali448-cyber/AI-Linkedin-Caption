import { useCallback, useEffect, useState } from 'react';
import {
  CreditCard,
  History,
  Image as ImageIcon,
  LogOut,
  Menu,
  PenLine,
  Shield,
  X,
} from 'lucide-react';
import { api, formatDate, setAuthToken } from './lib/api';
import { AuthScreen } from './components/AuthScreen';
import { CaptionStudio } from './components/CaptionStudio';
import { PosterEditor } from './components/PosterEditor';
import { HistoryView } from './components/HistoryView';
import { BillingView } from './components/BillingView';
import { AdminView } from './components/AdminView';
import type { AuthResponse, CaptionRecord, UserProfile } from './types';

type ViewKey = 'studio' | 'poster' | 'history' | 'billing' | 'admin';

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [activeView, setActiveView] = useState<ViewKey>('studio');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [draftCaption, setDraftCaption] = useState<CaptionRecord | null>(null);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);

  const notify = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleAuthenticated = useCallback(
    (auth: AuthResponse) => {
      setAuthToken(auth.token);
      setUser(auth.user);
      // After trial expires, route immediately to the subscription page
      setActiveView(auth.user.accessTier === 'expired' ? 'billing' : 'studio');
      notify(`Welcome, ${auth.user.name}.`);
    },
    [notify],
  );

  const handleLogout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Ignore network errors during sign out
    }
    setAuthToken(null);
    setUser(null);
    setDraftCaption(null);
    setMobileMenuOpen(false);
    setActiveView('studio');
  }, []);

  const handleLoadIntoStudio = useCallback((caption: CaptionRecord) => {
    setDraftCaption(caption);
    setActiveView('studio');
  }, []);

  const handleUserUpdated = useCallback((next: UserProfile) => {
    setUser(next);
    // Keep pricing/subscription view hidden during the 30-day free trial
    setActiveView((current) => {
      if (next.accessTier === 'trial' && current === 'billing') {
        return 'studio';
      }
      if (next.accessTier === 'expired' && current === 'studio') {
        return 'billing';
      }
      return current;
    });
  }, []);

  if (!user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  // Two main sections + History + Subscription (hidden during 30-day free trial) + Admin
  const navItems: { key: ViewKey; label: string; icon: typeof PenLine }[] = [
    { key: 'studio', label: 'AI Caption Generator', icon: PenLine },
    { key: 'poster', label: 'AI Photo & Poster Editor', icon: ImageIcon },
    { key: 'history', label: 'History', icon: History },
    ...(user.accessTier !== 'trial'
      ? [{ key: 'billing' as ViewKey, label: 'Subscription', icon: CreditCard }]
      : []),
    { key: 'admin', label: 'Admin', icon: Shield },
  ];

  const activeLabel = navItems.find((i) => i.key === activeView)?.label || 'Studio';
  const statusText =
    user.accessTier === 'subscribed'
      ? `Expires ${formatDate(user.subscriptionExpiresAt)}`
      : user.accessTier === 'trial'
        ? `${user.trialDaysRemaining} ${
            user.trialDaysRemaining === 1 ? 'day' : 'days'
          } left in free trial`
        : 'Your free trial has ended';

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white flex flex-col lg:flex-row">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-[276px] lg:shrink-0 flex-col justify-between border-r border-[#262626] bg-[#111111] px-5 py-6">
        <div className="space-y-8">
          <div className="px-2">
            <div className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
              Aspireya Consulting
            </div>
            <div className="mt-0.5 text-xs text-[#A3A3A3] whitespace-nowrap">
              AI LinkedIn Caption Studio
            </div>
          </div>

          <nav className="space-y-1.5" aria-label="Main navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveView(item.key)}
                  className={`w-full h-11 px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-all duration-200 whitespace-nowrap ${
                    isActive
                      ? 'btn-blue-gradient font-semibold'
                      : 'text-[#A3A3A3] hover:bg-[#171717] hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Account footer */}
        <div className="pt-5 border-t border-[#262626] space-y-4">
          <div className="px-2">
            <div className="text-sm font-semibold text-white truncate">{user.name}</div>
            <div className="text-xs text-[#A3A3A3] truncate mt-0.5">{user.email}</div>
            <div
              className={`mt-2 font-mono text-xs tabular-nums ${
                user.accessTier === 'expired'
                  ? 'text-[#FCA5A5]'
                  : user.accessTier === 'subscribed'
                    ? 'text-[#4ADE80]'
                    : 'text-[#60A5FA]'
              }`}
            >
              {statusText}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full h-10 px-3 rounded-xl border border-[#262626] bg-[#171717] hover:bg-[#1F1F1F] hover:border-[#3A3A3A] text-xs font-medium text-white flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main viewport column */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#0A0A0A]">
        {/* Top bar */}
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-8 border-b border-[#262626] bg-[#0A0A0A]/90 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden h-9 w-9 flex items-center justify-center rounded-xl border border-[#262626] bg-[#171717] text-white shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm text-[#A3A3A3] flex items-center gap-2 truncate">
              <span className="hidden sm:inline whitespace-nowrap">Caption Studio</span>
              <span className="hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-display font-bold text-white whitespace-nowrap">
                {activeLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span
              className={`hidden sm:inline font-mono text-xs tabular-nums whitespace-nowrap ${
                user.accessTier === 'expired'
                  ? 'text-[#FCA5A5]'
                  : user.accessTier === 'subscribed'
                    ? 'text-[#4ADE80]'
                    : 'text-[#60A5FA]'
              }`}
            >
              {statusText}
            </span>

            {/* Show Subscribe button strictly after free trial expires */}
            {user.accessTier === 'expired' && activeView !== 'billing' && (
              <button
                type="button"
                onClick={() => setActiveView('billing')}
                className="btn-blue-gradient h-9 px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Subscribe Now – ₹99
              </button>
            )}
          </div>
        </header>

        {/* Mobile slide-over navigation */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/70"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 w-72 max-w-[82vw] bg-[#111111] h-full border-r border-[#262626] p-5 flex flex-col justify-between">
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-display text-base font-bold text-white">
                      Aspireya Consulting
                    </div>
                    <div className="text-xs text-[#A3A3A3]">AI LinkedIn Caption Studio</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Close navigation menu"
                    className="h-9 w-9 flex items-center justify-center rounded-xl border border-[#262626] bg-[#171717] text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <nav className="space-y-1.5">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeView === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          setActiveView(item.key);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full h-11 px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium ${
                          isActive
                            ? 'btn-blue-gradient font-semibold'
                            : 'text-[#A3A3A3] hover:bg-[#171717] hover:text-white'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>

              <div className="pt-4 border-t border-[#262626] space-y-3">
                <div>
                  <div className="text-sm font-semibold text-white truncate">{user.name}</div>
                  <div className="text-xs text-[#A3A3A3] truncate">{user.email}</div>
                  <div
                    className={`mt-1 font-mono text-xs tabular-nums ${
                      user.accessTier === 'expired'
                        ? 'text-[#FCA5A5]'
                        : user.accessTier === 'subscribed'
                          ? 'text-[#4ADE80]'
                          : 'text-[#60A5FA]'
                    }`}
                  >
                    {statusText}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="w-full h-10 px-3 rounded-xl border border-[#262626] bg-[#171717] text-xs font-medium text-white flex items-center justify-center gap-2"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Content body */}
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-8 py-8">
          {activeView === 'studio' && (
            <CaptionStudio
              key={draftCaption?.id || 'studio-new'}
              user={user}
              initialDraft={draftCaption}
              onClearInitialDraft={() => setDraftCaption(null)}
              onUserUpdated={handleUserUpdated}
              onCaptionSaved={() => setHistoryRefresh((prev) => prev + 1)}
              onNavigateBilling={() => setActiveView('billing')}
              onNotify={notify}
            />
          )}

          {activeView === 'poster' && (
            <PosterEditor
              user={user}
              onNavigateBilling={() => setActiveView('billing')}
              onNotify={notify}
            />
          )}

          {activeView === 'history' && (
            <HistoryView
              refreshSignal={historyRefresh}
              onLoadIntoStudio={handleLoadIntoStudio}
              onNotify={notify}
              onNavigateStudio={() =>
                setActiveView(user.accessTier === 'expired' ? 'billing' : 'studio')
              }
            />
          )}

          {activeView === 'billing' && user.accessTier !== 'trial' && (
            <BillingView
              user={user}
              onUserUpdated={handleUserUpdated}
              onNavigateStudio={() => setActiveView('studio')}
              onNotify={notify}
            />
          )}

          {activeView === 'admin' && (
            <AdminView onUserUpdated={handleUserUpdated} onNotify={notify} />
          )}
        </main>
      </div>

      {/* Transient toast notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl border text-sm font-medium max-w-sm ${
            toast.tone === 'error'
              ? 'bg-[#2A1215] border-[#7F1D1D] text-[#FCA5A5]'
              : 'bg-[#171717] border-[#3B82F6]/60 text-white'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
