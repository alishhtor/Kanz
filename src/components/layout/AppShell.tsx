"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Eye,
  EyeOff,
  Home,
  Languages,
  Moon,
  Plus,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  Wallet,
} from "lucide-react";
import { useKanz } from "@/context/KanzProvider";
import { cn } from "@/lib/utils";
import { PinLockScreen } from "@/components/security/PinLockScreen";
import { QuickAddModal } from "@/components/modals/QuickAddModal";
import type { TransactionType } from "@/types/kanz";

export function AppShell({
  children,
  onOpenQuickAddRef,
}: {
  children: React.ReactNode;
  onOpenQuickAddRef?: React.MutableRefObject<((type?: TransactionType, contactId?: string) => void) | null>;
}) {
  const pathname = usePathname();
  const {
    ready,
    settings,
    t,
    isLocked,
    toggleLanguage,
    toggleTheme,
    togglePrivacyMode,
    toastMessage,
    syncStatus,
  } = useKanz();

  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddType, setQuickAddType] = useState<TransactionType>("expense");
  const [quickAddContactId, setQuickAddContactId] = useState<string | undefined>(undefined);

  const openQuickAdd = (type: TransactionType = "expense", contactId?: string) => {
    setQuickAddType(type);
    setQuickAddContactId(contactId);
    setQuickAddOpen(true);
  };

  if (onOpenQuickAddRef) {
    onOpenQuickAddRef.current = openQuickAdd;
  }

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-page)]">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-14 w-14 animate-pulse items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-lg shadow-emerald-600/30">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <p className="text-sm font-medium text-[var(--text-secondary)]">كنز | Kanz</p>
        </div>
      </div>
    );
  }

  if (isLocked) {
    return <PinLockScreen />;
  }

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

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="no-print fixed inset-y-0 start-0 z-30 hidden w-64 flex-col border-e border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-5 lg:flex">
        <Link href="/" className="mb-6 flex items-center gap-3 px-2">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-800 text-amber-300 shadow-md shadow-emerald-600/20">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xl font-bold tracking-tight">{t.appName}</span>
              <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                AES-256
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">{t.appTagline}</p>
          </div>
        </Link>

        <button
          type="button"
          onClick={() => openQuickAdd("expense")}
          className="mb-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-700 active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          <span>{t.tx.quickAddTitle}</span>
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
                  "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition",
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

        <div className="mt-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 p-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>{t.common.encryptedBadge}</span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
            {syncStatus === "syncing"
              ? settings.language === "ar"
                ? "جارٍ المزامنة المشفّرة..."
                : "Encrypted sync in progress..."
              : t.common.offlineReady}
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:ps-64">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-card)]/85 backdrop-blur-md">
          <div className="mx-auto flex h-15 max-w-5xl items-center justify-between px-4 sm:px-6">
            <div className="flex items-center gap-2.5 lg:hidden">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-emerald-800 text-amber-300 shadow-sm">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="text-base font-bold leading-tight">{t.appName}</div>
                <div className="flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span>{t.common.encryptedBadge}</span>
                </div>
              </div>
            </div>

            <div className="hidden items-center gap-2 lg:flex">
              <span className="text-sm font-semibold text-[var(--text-secondary)]">
                {settings.ownerDisplayName}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void togglePrivacyMode()}
                title={t.settings.privacyMask}
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] transition hover:bg-[var(--bg-muted)]",
                  settings.privacyMode && "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                )}
              >
                {settings.privacyMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => void toggleLanguage()}
                title={t.settings.language}
                className="flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-2.5 text-xs font-semibold transition hover:bg-[var(--bg-muted)]"
              >
                <Languages className="h-3.5 w-3.5" />
                <span>{settings.language === "ar" ? "EN" : "عربي"}</span>
              </button>

              <button
                type="button"
                onClick={() => void toggleTheme()}
                title={t.settings.theme}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] transition hover:bg-[var(--bg-muted)]"
              >
                {settings.theme === "dark" ? (
                  <Sun className="h-4 w-4 text-amber-400" />
                ) : (
                  <Moon className="h-4 w-4 text-slate-600" />
                )}
              </button>

              <Link
                href="/settings"
                title={t.nav.settings}
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] transition hover:bg-[var(--bg-muted)] lg:hidden",
                  isRouteActive("/settings") && "border-emerald-500/40 bg-emerald-500/10 text-emerald-600"
                )}
              >
                <Settings className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-5 sm:px-6 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation with Floating Quick-Add */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-card)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5 items-center px-2 py-1.5">
          {[navItems[0], navItems[1]].map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition",
                  active ? "text-emerald-600 dark:text-emerald-400" : "text-[var(--text-secondary)]"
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
              onClick={() => openQuickAdd("expense")}
              aria-label={t.tx.quickAddTitle}
              className="-mt-6 flex h-13 w-13 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-700 text-white shadow-lg shadow-emerald-600/35 ring-4 ring-[var(--bg-card)] transition active:scale-95"
            >
              <Plus className="h-6 w-6" />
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
                  "flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition",
                  active ? "text-emerald-600 dark:text-emerald-400" : "text-[var(--text-secondary)]"
                )}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Quick Add Modal */}
      <QuickAddModal
        open={quickAddOpen}
        initialType={quickAddType}
        initialContactId={quickAddContactId}
        onClose={() => setQuickAddOpen(false)}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <div className="no-print fixed bottom-24 left-1/2 z-50 -translate-x-1/2 lg:bottom-6">
          <div className="rounded-2xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xl dark:bg-emerald-600">
            {toastMessage}
          </div>
        </div>
      )}
    </div>
  );
}
