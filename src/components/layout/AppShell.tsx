"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Check,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  Home,
  LogIn,
  Plus,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { useKanz } from "@/context/KanzProvider";
import { cn } from "@/lib/utils";
import { PinLockScreen } from "@/components/security/PinLockScreen";
import { QuickAddModal } from "@/components/modals/QuickAddModal";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { CloudAuthModal } from "@/components/auth/CloudAuthModal";
import { CommandPaletteModal } from "@/components/modals/CommandPaletteModal";
import type { CurrencyCode, Transaction, TransactionType } from "@/types/kanz";

export interface QuickAddTriggerOptions {
  type?: TransactionType;
  contactId?: string;
  amount?: number;
  currency?: CurrencyCode;
  title?: string;
  editTx?: Transaction;
}

export function AppShell({
  children,
  onOpenQuickAddRef,
}: {
  children: React.ReactNode;
  onOpenQuickAddRef?: React.MutableRefObject<((opts?: QuickAddTriggerOptions) => void) | null>;
}) {
  const pathname = usePathname();
  const {
    ready,
    transactions,
    contacts,
    settings,
    t,
    isLocked,
    cloudUser,
    syncStatus,
    toast,
    authModalOpen,
    authModalMode,
    openAuthModal,
    closeAuthModal,
    togglePrivacyMode,
    updateSettings,
    showToast,
  } = useKanz();

  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddOpts, setQuickAddOpts] = useState<QuickAddTriggerOptions>({ type: "expense" });
  const [cmdOpen, setCmdOpen] = useState(false);

  // نافذة مصغّرة تفاعلية لتعديل سعر الصرف من الشريط العلوي خلال ثانيتين
  const [rateEditorOpen, setRateEditorOpen] = useState(false);
  const [rateDraft, setRateDraft] = useState("");

  const openQuickAdd = (opts: QuickAddTriggerOptions = { type: "expense" }) => {
    setQuickAddOpts(opts);
    setQuickAddOpen(true);
  };

  if (onOpenQuickAddRef) {
    onOpenQuickAddRef.current = openQuickAdd;
  }

  // اختصارات لوحة المفاتيح لمعايير 2026: Ctrl/Cmd+K للبحث السريع، وN لإضافة حركة جديدة
  useEffect(() => {
    if (!ready || isLocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
        return;
      }
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (!isTyping && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        openQuickAdd({ type: "expense" });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [ready, isLocked]);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-page)]">
        <div className="flex flex-col items-center gap-3">
          <div className="kanz-hero-vault flex h-16 w-16 animate-pulse items-center justify-center rounded-3xl text-amber-300 shadow-xl">
            <ShieldCheck className="h-8 w-8" />
          </div>
          <p className="text-sm font-bold tracking-tight text-[var(--text-secondary)]">
            كنز | Kanz
          </p>
        </div>
      </div>
    );
  }

  if (isLocked) {
    return <PinLockScreen />;
  }

  if (
    !settings.onboardingCompleted &&
    transactions.length === 0 &&
    contacts.length === 0 &&
    pathname === "/"
  ) {
    return <OnboardingFlow />;
  }

  const isAr = settings.language === "ar";
  const navItems = [
    { href: "/", label: t.nav.home, icon: Home },
    { href: "/wallets", label: t.nav.wallets, icon: Wallet },
    { href: "/debts", label: t.nav.debts, icon: Users },
    { href: "/analytics", label: t.nav.analytics, icon: BarChart3 },
    { href: "/settings", label: t.nav.settings, icon: Settings },
  ];

  const isRouteActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const handleSaveQuickRate = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(rateDraft);
    if (!num || num <= 0) return;
    await updateSettings({ usdToIqdRate: num });
    setRateEditorOpen(false);
    showToast(isAr ? "تم تحديث سعر الصرف فوراً" : "Exchange rate updated");
  };

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="no-print fixed inset-y-0 start-0 z-30 hidden w-68 flex-col border-e border-[var(--border-subtle)] bg-[var(--bg-card)]/95 px-4 py-5 backdrop-blur-xl lg:flex">
        <Link href="/" className="mb-6 flex items-center gap-3 px-2">
          <div className="kanz-hero-vault flex h-11 w-11 items-center justify-center rounded-2xl text-amber-300 shadow-md shadow-emerald-900/20">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight">{t.appName}</span>
            <p className="text-[11px] text-[var(--text-secondary)]">{t.appTagline}</p>
          </div>
        </Link>

        <button
          type="button"
          onClick={() => openQuickAdd({ type: "expense" })}
          className="mb-5 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-emerald-500 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:brightness-105 active:scale-[0.98]"
        >
          <Plus className="h-4.5 w-4.5" />
          <span>{t.tx.quickAddTitle}</span>
          <kbd className="ms-auto hidden rounded-lg bg-white/15 px-1.5 py-0.5 text-[10px] font-bold xl:inline">
            N
          </kbd>
        </button>

        <nav className="flex-1 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex min-h-[44px] items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition",
                  active
                    ? "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
                )}
              >
                <Icon className="h-4.5 w-4.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Cloud Sync Status Card */}
        <div className="mt-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 p-3.5">
          {cloudUser ? (
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                <Cloud className="h-4 w-4 shrink-0" />
                <span>
                  {syncStatus === "syncing"
                    ? isAr
                      ? "جارٍ المزامنة..."
                      : "Syncing..."
                    : isAr
                      ? "المزامنة السحابية نشطة"
                      : "Cloud Sync Active"}
                </span>
              </div>
              <p className="mt-1 truncate text-[11px] text-[var(--text-secondary)]">
                {cloudUser.email}
              </p>
            </div>
          ) : (
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-amber-600 dark:text-amber-400">
                <CloudOff className="h-4 w-4 shrink-0" />
                <span>{isAr ? "تخزين محلي فقط" : "Local Storage Only"}</span>
              </div>
              <button
                type="button"
                onClick={() => openAuthModal("register")}
                className="mt-2 min-h-[44px] w-full rounded-xl bg-emerald-600/12 px-3 py-2 text-xs font-bold text-emerald-700 transition hover:bg-emerald-600/20 dark:text-emerald-300"
              >
                {isAr ? "تفعيل المزامنة السحابية" : "Enable Cloud Sync"}
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:ps-68">
        {/* Clean 2026 Minimal Header — اللغة والمظهر في الإعدادات فقط؛ مساحة مريحة للشعار على الهاتف */}
        <header className="no-print sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/85 backdrop-blur-xl">
          <div className="mx-auto flex min-h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
            {/* Mobile Brand (Full name "كنز", never truncated, 44x44 touch target) */}
            <Link
              href="/"
              className="flex min-h-[44px] items-center gap-2.5 lg:hidden"
            >
              <div className="kanz-hero-vault flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-amber-300 shadow-xs">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="text-base font-bold leading-tight">{t.appName}</div>
                <div className="flex items-center gap-1 text-[10px] font-semibold text-[var(--text-secondary)]">
                  <span
                    className={cn(
                      "h-1.5 w-1.5 shrink-0 rounded-full",
                      cloudUser ? "bg-emerald-500" : "bg-amber-500"
                    )}
                  />
                  <span>
                    {cloudUser
                      ? isAr
                        ? "متصل"
                        : "Synced"
                      : isAr
                        ? "محلي"
                        : "Local"}
                  </span>
                </div>
              </div>
            </Link>

            {/* Desktop Account Name + Interactive Exchange Rate Pill */}
            <div className="relative hidden items-center gap-3 lg:flex">
              <span className="text-sm font-bold">{settings.ownerDisplayName}</span>
              <button
                type="button"
                onClick={() => {
                  setRateDraft(String(settings.usdToIqdRate));
                  setRateEditorOpen((v) => !v);
                }}
                aria-label={t.settings.usdRate}
                title={isAr ? "اضغط لتعديل سعر الصرف سريعاً" : "Click to update exchange rate"}
                className="min-h-[36px] rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1 text-xs font-bold text-[var(--text-secondary)] transition hover:border-emerald-500/40 hover:text-[var(--text-primary)]"
              >
                <span dir="ltr" className="tabular-nums inline-block [unicode-bidi:isolate]">
                  1 USD = {settings.usdToIqdRate.toLocaleString("en-US")} IQD
                </span>
              </button>

              {rateEditorOpen && (
                <form
                  onSubmit={handleSaveQuickRate}
                  className="kanz-card animate-kanz-fade absolute start-0 top-12 z-40 flex items-center gap-2 rounded-2xl p-2.5"
                >
                  <label
                    htmlFor="quick-rate-input"
                    dir="ltr"
                    className="shrink-0 whitespace-nowrap text-xs font-bold text-[var(--text-secondary)] [unicode-bidi:isolate]"
                  >
                    1 USD =
                  </label>
                  <input
                    id="quick-rate-input"
                    type="number"
                    step="any"
                    dir="ltr"
                    autoFocus
                    value={rateDraft}
                    onChange={(e) => setRateDraft(e.target.value)}
                    className="tabular-nums h-9 w-24 shrink-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-2.5 text-xs font-bold outline-none focus:border-emerald-500"
                  />
                  <span className="shrink-0 whitespace-nowrap text-xs font-bold text-[var(--text-secondary)]">
                    IQD
                  </span>
                  <button
                    type="submit"
                    aria-label={t.common.save}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    <Check className="h-4 w-4" />
                  </button>
                </form>
              )}
            </div>

            {/* Right/End Minimal Actions */}
            <div className="flex shrink-0 items-center gap-2">
              {/* Quick Search Trigger (Cmd+K) on Desktop */}
              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                aria-label={t.common.search}
                className="hidden h-11 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-xs font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--bg-muted)] lg:inline-flex"
              >
                <Search className="h-4 w-4" />
                <span>{t.common.search}</span>
                <kbd
                  dir="ltr"
                  className="rounded-md bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px] font-bold"
                >
                  ⌘K
                </kbd>
              </button>

              {!cloudUser && (
                <button
                  type="button"
                  onClick={() => openAuthModal("login")}
                  className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-emerald-600/12 px-3.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-600/20 dark:text-emerald-300"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{isAr ? "تسجيل الدخول" : "Sign In"}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void togglePrivacyMode()}
                aria-label={t.settings.privacyMask}
                title={t.settings.privacyMask}
                className={cn(
                  "flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] transition hover:bg-[var(--bg-muted)]",
                  settings.privacyMode &&
                    "border-amber-500/40 bg-amber-500/12 text-amber-600 dark:text-amber-400"
                )}
              >
                {settings.privacyMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>

              <Link
                href="/settings"
                aria-label={t.nav.settings}
                title={t.nav.settings}
                className={cn(
                  "flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] transition hover:bg-[var(--bg-muted)] lg:hidden",
                  isRouteActive("/settings") &&
                    "border-emerald-500/40 bg-emerald-500/12 text-emerald-600"
                )}
              >
                <Settings className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="animate-kanz-fade mx-auto w-full max-w-5xl flex-1 px-4 pb-[calc(116px+env(safe-area-inset-bottom))] pt-5 sm:px-6 lg:pb-12">
          {children}
        </main>
      </div>

      {/* Floating Glass Mobile Bottom Navigation */}
      <nav
        aria-label={isAr ? "التنقل الرئيسي" : "Main navigation"}
        className="no-print fixed inset-x-3 bottom-3 z-30 mx-auto max-w-md rounded-[1.75rem] border border-[var(--border-subtle)] bg-[var(--bg-card)]/92 px-2 py-1.5 shadow-2xl shadow-black/15 backdrop-blur-xl lg:hidden"
      >
        <div className="grid grid-cols-5 items-center">
          {[navItems[0], navItems[1]].map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 text-[11px] font-semibold transition",
                  active
                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    : "text-[var(--text-secondary)]"
                )}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => openQuickAdd({ type: "expense" })}
              aria-label={t.tx.quickAddTitle}
              className="-mt-7 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-700 text-white shadow-xl shadow-emerald-600/40 ring-4 ring-[var(--bg-page)] transition active:scale-95"
            >
              <Plus className="h-6.5 w-6.5" />
            </button>
          </div>

          {[navItems[2], navItems[3]].map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 text-[11px] font-semibold transition",
                  active
                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    : "text-[var(--text-secondary)]"
                )}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Portal Modals (z-60 in document.body) */}
      <QuickAddModal
        open={quickAddOpen}
        options={quickAddOpts}
        onClose={() => setQuickAddOpen(false)}
      />

      <CloudAuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        onClose={closeAuthModal}
      />

      <CommandPaletteModal
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        onQuickAdd={openQuickAdd}
      />

      {/* Toast + Undo Snackbar */}
      {toast && (
        <div className="no-print pointer-events-none fixed inset-x-4 bottom-28 z-[70] flex justify-center lg:bottom-6">
          <div
            role="status"
            aria-live="polite"
            className="animate-kanz-fade pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-2xl dark:bg-emerald-700"
          >
            <span>{toast.message}</span>
            {toast.undoLabel && toast.onUndo && (
              <button
                type="button"
                onClick={toast.onUndo}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-amber-300 transition hover:bg-white/25"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{toast.undoLabel}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
