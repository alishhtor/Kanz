"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Clock,
  Download,
  HandCoins,
  Pencil,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet as WalletIcon,
  X,
} from "lucide-react";
import { AppShell, type QuickAddTriggerOptions } from "@/components/layout/AppShell";
import { useKanz } from "@/context/KanzProvider";
import {
  calculateDebtSummary,
  calculateWalletBalance,
  calculateWalletTotalsByCurrency,
  convertCurrency,
  formatMoney,
} from "@/lib/finance/ledger-engine";
import { BiDiSafeText, CategoryIcon, ContactAvatar } from "@/components/ui/CategoryIcon";
import { cn, formatAccountCount, formatShortDate, todayIsoDate } from "@/lib/utils";
import type { CurrencyCode, Transaction, TransactionType } from "@/types/kanz";

export default function DashboardPage() {
  const {
    wallets,
    contacts,
    transactions,
    categories,
    settings,
    t,
    cloudUser,
    canInstallPwa,
    isIosSafari,
    triggerPwaInstall,
    deleteTransaction,
    loadDemoData,
    clearDemoData,
  } = useKanz();

  const openQuickAddRef = useRef<((opts?: QuickAddTriggerOptions) => void) | null>(null);
  const [dismissIosBanner, setDismissIosBanner] = useState(false);
  const [heroMode, setHeroMode] = useState<"liquidity" | "networth">("liquidity");

  const isAr = settings.language === "ar";
  const hidden = settings.privacyMode;
  const lang = settings.language;

  const walletTotals = useMemo(
    () => calculateWalletTotalsByCurrency(wallets, transactions),
    [wallets, transactions]
  );

  const totalLiquidityInBase = useMemo(() => {
    let sum = 0;
    for (const [curr, val] of Object.entries(walletTotals) as [CurrencyCode, number][]) {
      sum += convertCurrency(
        val,
        curr,
        settings.baseCurrency,
        settings.usdToIqdRate,
        settings.exchangeRatesToUsd
      );
    }
    return Math.round(sum * 100) / 100;
  }, [walletTotals, settings]);

  const debtSummary = useMemo(
    () => calculateDebtSummary(contacts, transactions, settings),
    [contacts, transactions, settings]
  );

  const trueNetWorth = Math.round((totalLiquidityInBase + debtSummary.netDebtInBase) * 100) / 100;

  const currentMonth = new Date().toISOString().slice(0, 7);
  const monthlyStats = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of transactions) {
      if (!tx.date.startsWith(currentMonth)) continue;
      const inBase = convertCurrency(
        tx.amount,
        tx.currency,
        settings.baseCurrency,
        settings.usdToIqdRate,
        settings.exchangeRatesToUsd
      );
      if (tx.type === "income") income += inBase;
      if (tx.type === "expense") expense += inBase;
    }
    return {
      income: Math.round(income * 100) / 100,
      expense: Math.round(expense * 100) / 100,
      net: Math.round((income - expense) * 100) / 100,
    };
  }, [transactions, currentMonth, settings]);

  const contactMap = useMemo(() => new Map(contacts.map((c) => [c.id, c])), [contacts]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const groupedRecent = useMemo(() => {
    const recent = transactions.slice(0, 12);
    const today = todayIsoDate();
    const yDate = new Date();
    yDate.setDate(yDate.getDate() - 1);
    const yesterday = yDate.toISOString().slice(0, 10);

    const groups = new Map<string, { label: string; items: Transaction[] }>();
    for (const tx of recent) {
      const key = tx.date;
      if (!groups.has(key)) {
        const label =
          key === today
            ? isAr
              ? "اليوم"
              : "Today"
            : key === yesterday
              ? isAr
                ? "أمس"
                : "Yesterday"
              : formatShortDate(key, lang);
        groups.set(key, { label, items: [] });
      }
      groups.get(key)!.items.push(tx);
    }
    return Array.from(groups.entries());
  }, [transactions, isAr, lang]);

  const activeWallets = useMemo(() => wallets.filter((w) => !w.isArchived), [wallets]);
  const displayHeroAmount = heroMode === "liquidity" ? totalLiquidityInBase : trueNetWorth;

  return (
    <AppShell onOpenQuickAddRef={openQuickAddRef}>
      <div className="space-y-5">
        {/* Demo Mode Banner (للزوار المحليين فقط — لا يظهر أبداً للحساب الحقيقي المسجّل) */}
        {!cloudUser && settings.isDemoDataLoaded && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs">
            <span className="inline-flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>
                {isAr
                  ? "أنت تستعرض بيانات تجريبية — يمكنك تصفيرها في أي وقت للبدء ببياناتك"
                  : "Demo data active — reset anytime to start with your real vault"}
              </span>
            </span>
            <button
              type="button"
              onClick={() => void clearDemoData()}
              className="min-h-[44px] rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700"
            >
              {isAr ? "تصفير الخزنة" : "Reset Vault"}
            </button>
          </div>
        )}

        {/* PWA Install Prompt Banner */}
        {(canInstallPwa || (isIosSafari && !dismissIosBanner)) && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <Download className="h-4.5 w-4.5" />
              </div>
              <div>
                <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  {t.common.installApp}
                </p>
                <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                  {canInstallPwa ? t.common.installHint : t.common.iosInstallHint}
                </p>
              </div>
            </div>
            {canInstallPwa ? (
              <button
                type="button"
                onClick={() => void triggerPwaInstall()}
                className="min-h-[44px] shrink-0 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
              >
                {t.common.installBtn}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setDismissIosBanner(true)}
                aria-label={t.common.close}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-emerald-700 hover:bg-emerald-500/15"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        {/* Metallic Emerald-Gold Hero Vault Card (Clean — بدون شارة AES-256، بدون تجاوز أفقي) */}
        <section className="kanz-hero-vault relative overflow-hidden rounded-[2rem] p-5 text-white shadow-2xl shadow-emerald-950/30 sm:p-6">
          <div className="relative flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-2xl bg-black/20 p-1 backdrop-blur-md">
              <button
                type="button"
                onClick={() => setHeroMode("liquidity")}
                className={cn(
                  "min-h-[44px] rounded-xl px-4 py-2 text-xs font-bold transition",
                  heroMode === "liquidity"
                    ? "bg-white text-emerald-950 shadow-xs"
                    : "text-emerald-100/85 hover:text-white"
                )}
              >
                {t.dashboard.netWorth}
              </button>
              <button
                type="button"
                onClick={() => setHeroMode("networth")}
                className={cn(
                  "min-h-[44px] rounded-xl px-4 py-2 text-xs font-bold transition",
                  heroMode === "networth"
                    ? "bg-white text-emerald-950 shadow-xs"
                    : "text-emerald-100/85 hover:text-white"
                )}
              >
                {isAr ? "صافي الثروة (مع الديون)" : "Net Worth (+ Debts)"}
              </button>
            </div>
          </div>

          <div className="relative mt-5">
            <div className="tabular-nums text-3xl font-bold tracking-tight sm:text-4xl" dir="ltr">
              {formatMoney(displayHeroAmount, settings.baseCurrency, { hidden, language: lang })}
            </div>
            <p className="mt-1.5 text-xs text-emerald-100/80">
              {heroMode === "networth" ? (
                isAr ? (
                  "السيولة النقدية + ما لك عند الآخرين − ما عليك"
                ) : (
                  "Wallets liquidity + Receivables − Payables"
                )
              ) : (
                <>
                  {t.dashboard.estimatedInBase} {settings.baseCurrency} •{" "}
                  <span dir="ltr" className="tabular-nums inline-block [unicode-bidi:isolate]">
                    1 USD = {settings.usdToIqdRate.toLocaleString("en-US")} IQD
                  </span>
                </>
              )}
            </p>
          </div>

          {/* Responsive Wallet Strip — عرض 132px على الهاتف لإظهار طرف البطاقة الثالثة بوضوح (Peek) */}
          <div className="relative mt-5">
            <div className="no-scrollbar flex w-full max-w-full snap-x snap-mandatory gap-2 overflow-x-auto pb-1 pe-6">
              {activeWallets.map((w) => {
                const bal = calculateWalletBalance(w, transactions);
                const formattedBal = formatMoney(bal, w.currency, { hidden, language: lang });
                return (
                  <Link
                    key={w.id}
                    href="/wallets"
                    aria-label={`${w.name} — ${formattedBal}`}
                    className="flex w-[132px] min-w-[132px] shrink-0 snap-start items-center gap-2 rounded-2xl bg-white/10 px-2.5 py-2.5 ring-1 ring-white/15 backdrop-blur-md transition hover:bg-white/18 sm:w-auto sm:min-w-[164px] sm:gap-2.5 sm:px-3.5"
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-white shadow-xs sm:h-8 sm:w-8"
                      style={{ backgroundColor: w.color }}
                    >
                      <WalletIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[10px] font-medium text-emerald-100/85 sm:text-[11px]">
                        {w.name}
                      </p>
                      <p dir="ltr" className="tabular-nums truncate text-[11px] font-bold sm:text-xs">
                        {formattedBal}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
            {activeWallets.length > 2 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 end-0 w-7 bg-gradient-to-l from-emerald-950/65 to-transparent rtl:bg-gradient-to-r sm:hidden"
              />
            )}
          </div>
        </section>

        {/* Quick Actions Bar */}
        <section className="grid grid-cols-4 gap-2 sm:gap-3">
          {[
            {
              label: t.dashboard.addExpense,
              icon: TrendingDown,
              bg: "from-rose-500/15 to-rose-500/5 text-rose-600 dark:text-rose-400",
              type: "expense" as TransactionType,
            },
            {
              label: t.dashboard.addIncome,
              icon: TrendingUp,
              bg: "from-emerald-500/15 to-emerald-500/5 text-emerald-600 dark:text-emerald-400",
              type: "income" as TransactionType,
            },
            {
              label: t.dashboard.addDebt,
              icon: HandCoins,
              bg: "from-amber-500/15 to-amber-500/5 text-amber-600 dark:text-amber-400",
              type: "debt_given" as TransactionType,
            },
            {
              label: t.dashboard.addTransfer,
              icon: ArrowLeftRight,
              bg: "from-indigo-500/15 to-indigo-500/5 text-indigo-600 dark:text-indigo-400",
              type: "transfer" as TransactionType,
            },
          ].map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.type}
                type="button"
                onClick={() => openQuickAddRef.current?.({ type: act.type })}
                className="kanz-card flex min-h-[82px] flex-col items-center justify-center gap-2 rounded-3xl p-3 text-center transition hover:-translate-y-0.5 hover:border-emerald-500/40 active:scale-95"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br",
                    act.bg
                  )}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <span className="text-[11px] font-bold sm:text-xs">{act.label}</span>
              </button>
            );
          })}
        </section>

        {/* Debts Overview Cards (Accurate Arabic Plurals + DOM Redacted Privacy) */}
        <section className="grid grid-cols-2 gap-3 sm:gap-4">
          <Link
            href="/debts"
            className="kanz-card group rounded-3xl p-4 transition hover:border-emerald-500/40 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                aria-hidden="true"
                className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
              >
                <ArrowDownLeft className="h-5 w-5" />
              </span>
              <span className="rounded-xl bg-[var(--bg-muted)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-secondary)]">
                {formatAccountCount(
                  debtSummary.individualsCount + debtSummary.companiesCount,
                  lang
                )}
              </span>
            </div>
            <p className="mt-3 text-xs font-semibold text-[var(--text-secondary)]">
              {t.dashboard.owedToYou}
            </p>
            <p
              className="tabular-nums mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400 sm:text-2xl"
              dir="ltr"
            >
              {formatMoney(debtSummary.owedToYouInBase, settings.baseCurrency, {
                hidden,
                language: lang,
              })}
            </p>
          </Link>

          <Link
            href="/debts"
            className="kanz-card group rounded-3xl p-4 transition hover:border-rose-500/40 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                aria-hidden="true"
                className="flex h-10 w-10 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-600 dark:text-rose-400"
              >
                <ArrowUpRight className="h-5 w-5" />
              </span>
              {debtSummary.overdueCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                  <Clock className="h-3 w-3" />
                  {debtSummary.overdueCount} {t.common.overdue}
                </span>
              )}
            </div>
            <p className="mt-3 text-xs font-semibold text-[var(--text-secondary)]">
              {t.dashboard.youOwe}
            </p>
            <p
              className="tabular-nums mt-1 text-lg font-bold text-rose-600 dark:text-rose-400 sm:text-2xl"
              dir="ltr"
            >
              {formatMoney(debtSummary.youOweInBase, settings.baseCurrency, {
                hidden,
                language: lang,
              })}
            </p>
          </Link>
        </section>

        {/* Monthly Cashflow Summary — أرقام مالية دقيقة كاملة بدون قصّ أو تقريب مضلّل */}
        <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
          <div className="kanz-card flex items-center justify-between rounded-2xl p-4 sm:block">
            <p className="text-xs font-semibold text-[var(--text-secondary)]">
              {t.dashboard.incomeMonth}
            </p>
            <p
              className="tabular-nums text-base font-bold text-emerald-600 dark:text-emerald-400 sm:mt-1.5"
              dir="ltr"
            >
              {formatMoney(monthlyStats.income, settings.baseCurrency, {
                hidden,
                language: lang,
              })}
            </p>
          </div>
          <div className="kanz-card flex items-center justify-between rounded-2xl p-4 sm:block">
            <p className="text-xs font-semibold text-[var(--text-secondary)]">
              {t.dashboard.expenseMonth}
            </p>
            <p
              className="tabular-nums text-base font-bold text-rose-600 dark:text-rose-400 sm:mt-1.5"
              dir="ltr"
            >
              {formatMoney(monthlyStats.expense, settings.baseCurrency, {
                hidden,
                language: lang,
              })}
            </p>
          </div>
          <div className="kanz-card flex items-center justify-between rounded-2xl p-4 sm:block">
            <p className="text-xs font-semibold text-[var(--text-secondary)]">
              {t.dashboard.netMonth}
            </p>
            <p
              className={cn(
                "tabular-nums text-base font-bold sm:mt-1.5",
                monthlyStats.net >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              )}
              dir="ltr"
            >
              {formatMoney(monthlyStats.net, settings.baseCurrency, {
                hidden,
                signed: true,
                language: lang,
              })}
            </p>
          </div>
        </section>

        {/* Date-Grouped Recent Transactions Timeline */}
        <section className="kanz-card rounded-3xl p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold">{t.dashboard.recentTransactions}</h2>
            <Link
              href="/wallets"
              className="inline-flex min-h-[44px] items-center rounded-xl px-3 text-xs font-bold text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400"
            >
              {t.common.viewAll}
            </Link>
          </div>

          {groupedRecent.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-subtle)] py-10 text-center">
              <Sparkles className="mb-2.5 h-8 w-8 text-emerald-500/60" />
              <p className="max-w-xs text-sm font-semibold">{t.dashboard.welcomeHint}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => openQuickAddRef.current?.({ type: "expense" })}
                  className="min-h-[44px] rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
                >
                  + {t.tx.quickAddTitle}
                </button>
                {!cloudUser && (
                  <button
                    type="button"
                    onClick={() => void loadDemoData()}
                    className="min-h-[44px] rounded-xl border border-[var(--border-subtle)] px-4 py-2.5 text-xs font-bold hover:bg-[var(--bg-muted)]"
                  >
                    {isAr ? "عرض بيانات تجريبية" : "Try Demo Data"}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {groupedRecent.map(([dateKey, group]) => (
                <div key={dateKey}>
                  <p className="mb-2 text-[11px] font-bold text-[var(--text-secondary)]">
                    {group.label}
                  </p>
                  <div className="divide-y divide-[var(--border-subtle)] rounded-2xl bg-[var(--bg-muted)]/35 px-3">
                    {group.items.map((tx) => {
                      const contact = tx.contactId ? contactMap.get(tx.contactId) : undefined;
                      const category = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
                      const isPositive = tx.type === "income" || tx.type === "debt_received";
                      const isTransfer = tx.type === "transfer";

                      return (
                        <div
                          key={tx.id}
                          className="group flex items-center justify-between gap-2 py-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => openQuickAddRef.current?.({ editTx: tx })}
                            aria-label={`${tx.title} — ${contact ? contact.name : category ? (isAr ? category.nameAr : category.nameEn) : t.tx[tx.type]}`}
                            className="flex min-h-[46px] min-w-0 flex-1 items-center gap-3 text-start"
                          >
                            {contact ? (
                              <ContactAvatar name={contact.name} kind={contact.kind} size="sm" />
                            ) : (
                              <div
                                aria-hidden="true"
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                                style={{
                                  backgroundColor: isTransfer
                                    ? "#4F46E5"
                                    : category?.color || (isPositive ? "#059669" : "#E11D48"),
                                }}
                              >
                                {isTransfer ? (
                                  <ArrowLeftRight className="h-4 w-4" />
                                ) : (
                                  <CategoryIcon name={category?.icon} className="h-4 w-4" />
                                )}
                              </div>
                            )}

                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold">
                                <BiDiSafeText text={tx.title} />
                              </p>
                              <p className="truncate text-[11px] text-[var(--text-secondary)]">
                                {contact
                                  ? contact.name
                                  : category
                                    ? isAr
                                      ? category.nameAr
                                      : category.nameEn
                                    : t.tx[tx.type]}
                              </p>
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center gap-1">
                            <span
                              dir="ltr"
                              className={cn(
                                "tabular-nums inline-block text-sm font-bold [unicode-bidi:isolate]",
                                isTransfer
                                  ? "text-indigo-500"
                                  : isPositive
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-rose-600 dark:text-rose-400"
                              )}
                            >
                              {hidden
                                ? "••••••"
                                : `${isTransfer ? "" : isPositive ? "+" : "-"}${formatMoney(tx.amount, tx.currency, { language: lang })}`}
                            </span>
                            {/* إظهار أزرار التعديل/الحذف بتباين عالٍ عند التحويم على الحاسوب */}
                            <div className="hidden items-center gap-0.5 transition lg:flex lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100">
                              <button
                                type="button"
                                onClick={() => openQuickAddRef.current?.({ editTx: tx })}
                                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition hover:bg-[var(--bg-card)] hover:text-emerald-600 dark:text-slate-300 dark:hover:text-emerald-400"
                                aria-label={`${t.common.edit}: ${tx.title}`}
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void deleteTransaction(tx.id)}
                                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition hover:bg-rose-500/15 hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-400"
                                aria-label={`${t.common.delete}: ${tx.title}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
