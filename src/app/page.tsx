"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Building2,
  Clock,
  Download,
  HandCoins,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  User,
  Wallet as WalletIcon,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useKanz } from "@/context/KanzProvider";
import {
  calculateDebtSummary,
  calculateWalletTotalsByCurrency,
  convertCurrency,
  formatMoney,
} from "@/lib/finance/ledger-engine";
import { cn, formatShortDate } from "@/lib/utils";
import type { CurrencyCode, TransactionType } from "@/types/kanz";

export default function DashboardPage() {
  const {
    wallets,
    contacts,
    transactions,
    categories,
    settings,
    t,
    canInstallPwa,
    isIosSafari,
    triggerPwaInstall,
    deleteTransaction,
  } = useKanz();

  const openQuickAddRef = useRef<((type?: TransactionType, contactId?: string) => void) | null>(null);
  const [dismissIosBanner, setDismissIosBanner] = useState(false);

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

  const recentTxs = useMemo(() => transactions.slice(0, 8), [transactions]);
  const contactMap = useMemo(() => new Map(contacts.map((c) => [c.id, c])), [contacts]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const hidden = settings.privacyMode;
  const currencyEntries = Object.entries(walletTotals) as [CurrencyCode, number][];

  return (
    <AppShell onOpenQuickAddRef={openQuickAddRef}>
      <div className="space-y-5">
        {/* PWA Install Prompt Banner */}
        {(canInstallPwa || (isIosSafari && !dismissIosBanner)) && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <Download className="h-4.5 w-4.5" />
              </div>
              <div>
                <p className="font-semibold text-emerald-900 dark:text-emerald-200">
                  {t.common.installApp}
                </p>
                <p className="text-xs text-emerald-700/80 dark:text-emerald-300/80">
                  {canInstallPwa ? t.common.installHint : t.common.iosInstallHint}
                </p>
              </div>
            </div>
            {canInstallPwa ? (
              <button
                type="button"
                onClick={() => void triggerPwaInstall()}
                className="shrink-0 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                {t.common.installBtn}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setDismissIosBanner(true)}
                className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-500/15"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        {/* Hero Liquidity Card */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-slate-900 p-6 text-white shadow-xl shadow-emerald-900/15">
          <div className="pointer-events-none absolute -end-10 -top-10 h-44 w-44 rounded-full bg-amber-400/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-12 start-10 h-36 w-36 rounded-full bg-emerald-400/15 blur-2xl" />

          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-emerald-100/80">{t.dashboard.netWorth}</p>
              <div className="tabular-nums mt-1.5 text-3xl font-bold tracking-tight sm:text-4xl" dir="ltr">
                {formatMoney(totalLiquidityInBase, settings.baseCurrency, { hidden })}
              </div>
              <p className="mt-1 text-xs text-emerald-100/75">
                {t.dashboard.estimatedInBase} {settings.baseCurrency} • 1 USD ={" "}
                <span className="tabular-nums font-semibold">
                  {settings.usdToIqdRate.toLocaleString("en-US")}
                </span>{" "}
                IQD
              </p>
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-emerald-100 backdrop-blur-sm">
              <ShieldCheck className="h-3.5 w-3.5 text-amber-300" />
              <span>{t.common.encryptedBadge}</span>
            </div>
          </div>

          {/* Multi-currency Wallet Chips */}
          <div className="relative mt-5 flex flex-wrap gap-2">
            {currencyEntries.length > 0 ? (
              currencyEntries.map(([curr, val]) => (
                <div
                  key={curr}
                  className="flex items-center gap-2 rounded-2xl bg-white/10 px-3.5 py-2 backdrop-blur-xs"
                >
                  <WalletIcon className="h-3.5 w-3.5 text-amber-300" />
                  <span className="text-xs text-emerald-100/80">{curr}</span>
                  <span className="tabular-nums text-sm font-bold" dir="ltr">
                    {formatMoney(val, curr, { hidden })}
                  </span>
                </div>
              ))
            ) : (
              <div className="text-xs text-emerald-100/70">IQD / USD</div>
            )}
          </div>
        </section>

        {/* Debts Overview Cards (Owed to You vs You Owe) */}
        <section className="grid grid-cols-2 gap-3 sm:gap-4">
          <Link
            href="/debts?filter=owed_to_you"
            className="group rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 shadow-xs transition hover:border-emerald-500/40 sm:p-5"
          >
            <div className="flex items-center justify-between">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                <ArrowDownLeft className="h-5 w-5" />
              </span>
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                {debtSummary.individualsCount} {t.debts.individuals} • {debtSummary.companiesCount}{" "}
                {t.debts.companies}
              </span>
            </div>
            <p className="mt-3 text-xs font-medium text-[var(--text-secondary)]">
              {t.dashboard.owedToYou}
            </p>
            <p
              className="tabular-nums mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400 sm:text-2xl"
              dir="ltr"
            >
              {formatMoney(debtSummary.owedToYouInBase, settings.baseCurrency, { hidden })}
            </p>
          </Link>

          <Link
            href="/debts?filter=you_owe"
            className="group rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 shadow-xs transition hover:border-rose-500/40 sm:p-5"
          >
            <div className="flex items-center justify-between">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-600 dark:text-rose-400">
                <ArrowUpRight className="h-5 w-5" />
              </span>
              {debtSummary.overdueCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                  <Clock className="h-3 w-3" />
                  {debtSummary.overdueCount} {t.common.overdue}
                </span>
              )}
            </div>
            <p className="mt-3 text-xs font-medium text-[var(--text-secondary)]">
              {t.dashboard.youOwe}
            </p>
            <p
              className="tabular-nums mt-1 text-xl font-bold text-rose-600 dark:text-rose-400 sm:text-2xl"
              dir="ltr"
            >
              {formatMoney(debtSummary.youOweInBase, settings.baseCurrency, { hidden })}
            </p>
          </Link>
        </section>

        {/* Quick Actions Grid */}
        <section>
          <h2 className="mb-3 text-sm font-bold text-[var(--text-secondary)]">
            {t.dashboard.quickActions}
          </h2>
          <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
            {[
              {
                label: t.dashboard.addExpense,
                icon: TrendingDown,
                color: "bg-rose-500/12 text-rose-600 dark:text-rose-400",
                type: "expense" as TransactionType,
              },
              {
                label: t.dashboard.addIncome,
                icon: TrendingUp,
                color: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
                type: "income" as TransactionType,
              },
              {
                label: t.dashboard.addDebt,
                icon: HandCoins,
                color: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
                type: "debt_given" as TransactionType,
              },
              {
                label: t.dashboard.addTransfer,
                icon: ArrowLeftRight,
                color: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400",
                type: "transfer" as TransactionType,
              },
            ].map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.type}
                  type="button"
                  onClick={() => openQuickAddRef.current?.(act.type)}
                  className="flex flex-col items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5 text-center shadow-xs transition hover:border-emerald-500/40 active:scale-[0.98]"
                >
                  <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl", act.color)}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="text-xs font-semibold">{act.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Monthly Cashflow Mini Summary */}
        <section className="grid grid-cols-3 gap-2.5 sm:gap-3">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5">
            <p className="text-[11px] font-medium text-[var(--text-secondary)]">
              {t.dashboard.incomeMonth}
            </p>
            <p className="tabular-nums mt-1 text-sm font-bold text-emerald-600 dark:text-emerald-400 sm:text-base" dir="ltr">
              {formatMoney(monthlyStats.income, settings.baseCurrency, { hidden, compact: true })}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5">
            <p className="text-[11px] font-medium text-[var(--text-secondary)]">
              {t.dashboard.expenseMonth}
            </p>
            <p className="tabular-nums mt-1 text-sm font-bold text-rose-600 dark:text-rose-400 sm:text-base" dir="ltr">
              {formatMoney(monthlyStats.expense, settings.baseCurrency, { hidden, compact: true })}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5">
            <p className="text-[11px] font-medium text-[var(--text-secondary)]">
              {t.dashboard.netMonth}
            </p>
            <p
              className={cn(
                "tabular-nums mt-1 text-sm font-bold sm:text-base",
                monthlyStats.net >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              )}
              dir="ltr"
            >
              {formatMoney(monthlyStats.net, settings.baseCurrency, { hidden, signed: true, compact: true })}
            </p>
          </div>
        </section>

        {/* Recent Transactions */}
        <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold">{t.dashboard.recentTransactions}</h2>
            <Link
              href="/wallets"
              className="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
            >
              {t.common.viewAll}
            </Link>
          </div>

          {recentTxs.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-subtle)] py-10 text-center">
              <Sparkles className="mb-2 h-8 w-8 text-emerald-500/60" />
              <p className="text-sm font-medium text-[var(--text-secondary)]">
                {t.dashboard.welcomeHint}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => openQuickAddRef.current?.("expense")}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  + {t.tx.quickAddTitle}
                </button>
                <Link
                  href="/debts"
                  className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold hover:bg-[var(--bg-muted)]"
                >
                  + {t.debts.newContact}
                </Link>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {recentTxs.map((tx) => {
                const contact = tx.contactId ? contactMap.get(tx.contactId) : undefined;
                const category = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
                const isPositive = tx.type === "income" || tx.type === "debt_received";
                const isTransfer = tx.type === "transfer";

                return (
                  <div key={tx.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={cn(
                          "flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl",
                          isTransfer
                            ? "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400"
                            : isPositive
                              ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                              : "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                        )}
                      >
                        {contact ? (
                          contact.kind === "company" ? (
                            <Building2 className="h-4.5 w-4.5" />
                          ) : (
                            <User className="h-4.5 w-4.5" />
                          )
                        ) : isTransfer ? (
                          <ArrowLeftRight className="h-4.5 w-4.5" />
                        ) : isPositive ? (
                          <TrendingUp className="h-4.5 w-4.5" />
                        ) : (
                          <TrendingDown className="h-4.5 w-4.5" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{tx.title}</p>
                        <p className="truncate text-xs text-[var(--text-secondary)]">
                          {formatShortDate(tx.date, settings.language)}
                          {contact ? ` • ${contact.name}` : ""}
                          {category
                            ? ` • ${settings.language === "ar" ? category.nameAr : category.nameEn}`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        dir="ltr"
                        className={cn(
                          "tabular-nums text-sm font-bold",
                          isTransfer
                            ? "text-indigo-600 dark:text-indigo-400"
                            : isPositive
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                        )}
                      >
                        {isTransfer ? "" : isPositive ? "+" : "-"}
                        {formatMoney(tx.amount, tx.currency, { hidden })}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(t.common.confirmDelete)) {
                            void deleteTransaction(tx.id);
                          }
                        }}
                        className="rounded-lg p-1.5 text-[var(--text-secondary)] opacity-60 transition hover:bg-rose-500/10 hover:text-rose-500 hover:opacity-100"
                        aria-label={t.common.delete}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
