"use client";

import React, { useMemo, useState } from "react";
import { EyeOff } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/layout/AppShell";
import { useKanz } from "@/context/KanzProvider";
import { DateRangeFilter } from "@/components/ui/DateRangeFilter";
import {
  calculateDebtSummary,
  convertCurrency,
  formatChartAxis,
  formatMoney,
} from "@/lib/finance/ledger-engine";
import { cn } from "@/lib/utils";

export default function AnalyticsPage() {
  const { contacts, transactions, categories, settings, t, togglePrivacyMode } = useKanz();
  const hidden = settings.privacyMode;
  const isAr = settings.language === "ar";
  const lang = settings.language;

  const [rangeMode, setRangeMode] = useState<"active" | "6m">("active");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const hasCustomDateRange = Boolean(dateFrom || dateTo);

  const scopedTransactions = useMemo(() => {
    if (!dateFrom && !dateTo) return transactions;
    return transactions.filter((tx) => {
      if (dateFrom && tx.date < dateFrom) return false;
      if (dateTo && tx.date > dateTo) return false;
      return true;
    });
  }, [transactions, dateFrom, dateTo]);

  const allSixMonthsData = useMemo(() => {
    if (hasCustomDateRange) {
      const map = new Map<string, { key: string; label: string; income: number; expense: number }>();
      for (const tx of scopedTransactions) {
        if (tx.type !== "income" && tx.type !== "expense") continue;
        const ym = tx.date.slice(0, 7);
        if (!map.has(ym)) {
          const [y, m] = ym.split("-").map(Number);
          const d = new Date(y, (m || 1) - 1, 1);
          const label = new Intl.DateTimeFormat(isAr ? "ar-IQ-u-nu-latn" : "en-US", {
            month: "short",
            year: "2-digit",
          }).format(d);
          map.set(ym, { key: ym, label, income: 0, expense: 0 });
        }
        const bucket = map.get(ym)!;
        const inBase = convertCurrency(
          tx.amount,
          tx.currency,
          settings.baseCurrency,
          settings.usdToIqdRate,
          settings.exchangeRatesToUsd
        );
        if (tx.type === "income") bucket.income = Math.round((bucket.income + inBase) * 100) / 100;
        if (tx.type === "expense") bucket.expense = Math.round((bucket.expense + inBase) * 100) / 100;
      }
      return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
    }

    const months: Array<{ key: string; label: string; income: number; expense: number }> = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = new Intl.DateTimeFormat(isAr ? "ar-IQ-u-nu-latn" : "en-US", {
        month: "short",
      }).format(d);
      months.push({ key, label, income: 0, expense: 0 });
    }

    for (const tx of scopedTransactions) {
      if (tx.type !== "income" && tx.type !== "expense") continue;
      const ym = tx.date.slice(0, 7);
      const bucket = months.find((m) => m.key === ym);
      if (!bucket) continue;
      const inBase = convertCurrency(
        tx.amount,
        tx.currency,
        settings.baseCurrency,
        settings.usdToIqdRate,
        settings.exchangeRatesToUsd
      );
      if (tx.type === "income") bucket.income = Math.round((bucket.income + inBase) * 100) / 100;
      if (tx.type === "expense") bucket.expense = Math.round((bucket.expense + inBase) * 100) / 100;
    }

    return months;
  }, [scopedTransactions, hasCustomDateRange, settings, isAr]);

  const cashflowData = useMemo(() => {
    if (hasCustomDateRange) return allSixMonthsData;
    if (rangeMode === "6m") return allSixMonthsData;
    const active = allSixMonthsData.filter((m) => m.income > 0 || m.expense > 0);
    return active.length > 0 ? active : allSixMonthsData.slice(-3);
  }, [allSixMonthsData, rangeMode, hasCustomDateRange]);

  const categoryBreakdown = useMemo(() => {
    const catMap = new Map(categories.map((c) => [c.id, c]));
    const totals = new Map<string, number>();

    for (const tx of scopedTransactions) {
      if (tx.type !== "expense") continue;
      const key = tx.categoryId || "cat_other_exp";
      const inBase = convertCurrency(
        tx.amount,
        tx.currency,
        settings.baseCurrency,
        settings.usdToIqdRate,
        settings.exchangeRatesToUsd
      );
      totals.set(key, (totals.get(key) || 0) + inBase);
    }

    return Array.from(totals.entries())
      .map(([catId, value]) => {
        const cat = catMap.get(catId);
        return {
          id: catId,
          name: isAr ? cat?.nameAr || "أخرى" : cat?.nameEn || "Other",
          value: Math.round(value * 100) / 100,
          color: cat?.color || "#64748B",
        };
      })
      .sort((a, b) => b.value - a.value);
  }, [scopedTransactions, categories, settings, isAr]);

  const debtSummary = useMemo(
    () => calculateDebtSummary(contacts, transactions, settings),
    [contacts, transactions, settings]
  );

  const totalDebtPool = debtSummary.owedToYouInBase + debtSummary.youOweInBase;
  const owedRatio =
    totalDebtPool > 0 ? Math.round((debtSummary.owedToYouInBase / totalDebtPool) * 100) : 50;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold sm:text-2xl">{t.analytics.title}</h1>
          <span className="rounded-xl bg-[var(--bg-muted)] px-3 py-1.5 text-xs font-bold">
            {settings.baseCurrency}
          </span>
        </div>

        {/* حماية كاملة للرسوم البيانية والأرقام والنسب في وضع الخصوصية */}
        {hidden ? (
          <section className="kanz-card flex flex-col items-center justify-center rounded-3xl px-6 py-16 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500">
              <EyeOff className="h-7 w-7" />
            </div>
            <h2 className="text-base font-bold">
              {isAr ? "التحليلات مخفية في وضع الخصوصية" : "Analytics hidden in Privacy Mode"}
            </h2>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--text-secondary)]">
              {isAr
                ? "تم إخفاء الرسوم البيانية والمبالغ والنسب لحماية خصوصيتك المالية. يمكنك إظهارها بإيقاف وضع الخصوصية."
                : "Charts, amounts, and ratios are hidden to protect your privacy. Disable Privacy Mode to view them."}
            </p>
            <button
              type="button"
              onClick={() => void togglePrivacyMode()}
              className="mt-5 min-h-[44px] rounded-2xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
            >
              {isAr ? "إظهار التحليلات" : "Show Analytics"}
            </button>
          </section>
        ) : (
          <>
            {/* Date Range Filter for Analytics */}
            <section className="kanz-card rounded-3xl p-4">
              <DateRangeFilter
                dateFrom={dateFrom}
                dateTo={dateTo}
                onChange={({ from, to }) => {
                  setDateFrom(from);
                  setDateTo(to);
                }}
                language={lang}
                compact
              />
            </section>

            {/* Monthly Cashflow Chart */}
            <section className="kanz-card rounded-3xl p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold">{t.analytics.monthlyCashflow}</h2>
                {!hasCustomDateRange && (
                  <div className="inline-flex rounded-xl bg-[var(--bg-muted)] p-1">
                    <button
                      type="button"
                      onClick={() => setRangeMode("active")}
                      className={cn(
                        "min-h-[34px] rounded-lg px-3 py-1 text-xs font-bold transition",
                        rangeMode === "active"
                          ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-2xs"
                          : "text-[var(--text-secondary)]"
                      )}
                    >
                      {isAr ? "الأشهر النشطة" : "Active"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRangeMode("6m")}
                      className={cn(
                        "min-h-[34px] rounded-lg px-3 py-1 text-xs font-bold transition",
                        rangeMode === "6m"
                          ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-2xs"
                          : "text-[var(--text-secondary)]"
                      )}
                    >
                      {isAr ? "آخر 6 أشهر" : "Last 6 Months"}
                    </button>
                  </div>
                )}
              </div>

              <div className="h-68 w-full" style={{ minHeight: 260 }} dir="ltr">
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={cashflowData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis tickFormatter={formatChartAxis} tick={{ fontSize: 11 }} width={52} />
                    <Tooltip
                      formatter={(value: number) =>
                        formatMoney(value, settings.baseCurrency, { language: lang })
                      }
                      contentStyle={{
                        borderRadius: "14px",
                        border: "1px solid var(--border-subtle)",
                        backgroundColor: "var(--bg-card)",
                        color: "var(--text-primary)",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                    <Bar
                      dataKey="income"
                      name={t.analytics.income}
                      fill="#10B981"
                      radius={[8, 8, 0, 0]}
                      maxBarSize={44}
                    />
                    <Bar
                      dataKey="expense"
                      name={t.analytics.expense}
                      fill="#F43F5E"
                      radius={[8, 8, 0, 0]}
                      maxBarSize={44}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {/* Expense Breakdown Donut — أبعاد صريحة تضمن عدم اختفاء المخطط على الهاتف 390px */}
              <section className="kanz-card rounded-3xl p-5">
                <h2 className="mb-4 text-base font-bold">{t.analytics.expensesByCategory}</h2>

                {categoryBreakdown.length === 0 ? (
                  <p className="py-12 text-center text-sm text-[var(--text-secondary)]">
                    {t.common.noData}
                  </p>
                ) : (
                  <div className="flex flex-col items-center gap-5 sm:flex-row">
                    <div
                      className="flex w-full max-w-[210px] shrink-0 items-center justify-center"
                      style={{ height: 210, minHeight: 210 }}
                      dir="ltr"
                    >
                      <PieChart width={210} height={210}>
                        <Pie
                          data={categoryBreakdown}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={52}
                          outerRadius={84}
                          paddingAngle={3}
                        >
                          {categoryBreakdown.map((entry) => (
                            <Cell key={entry.id} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value: number) =>
                            formatMoney(value, settings.baseCurrency, { language: lang })
                          }
                        />
                      </PieChart>
                    </div>

                    <div className="w-full space-y-2.5">
                      {categoryBreakdown.slice(0, 6).map((item) => (
                        <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              aria-hidden="true"
                              className="h-3 w-3 shrink-0 rounded-full"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="truncate font-semibold">{item.name}</span>
                          </div>
                          <span className="tabular-nums shrink-0 font-bold" dir="ltr">
                            {formatMoney(item.value, settings.baseCurrency, { language: lang })}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* Debts Balance Visual */}
              <section className="kanz-card rounded-3xl p-5">
                <h2 className="mb-4 text-base font-bold">{t.analytics.debtsOverview}</h2>

                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-emerald-500/10 p-4">
                      <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        {t.dashboard.owedToYou}
                      </p>
                      <p
                        className="tabular-nums mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400"
                        dir="ltr"
                      >
                        {formatMoney(debtSummary.owedToYouInBase, settings.baseCurrency, {
                          language: lang,
                        })}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-rose-500/10 p-4">
                      <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                        {t.dashboard.youOwe}
                      </p>
                      <p
                        className="tabular-nums mt-1 text-lg font-bold text-rose-600 dark:text-rose-400"
                        dir="ltr"
                      >
                        {formatMoney(debtSummary.youOweInBase, settings.baseCurrency, {
                          language: lang,
                        })}
                      </p>
                    </div>
                  </div>

                  <div>
                    <div className="flex h-3.5 overflow-hidden rounded-full bg-rose-500/25">
                      <div
                        className="bg-emerald-500 transition-all"
                        style={{ width: `${owedRatio}%` }}
                      />
                    </div>
                    <div className="mt-2 flex justify-between text-xs text-[var(--text-secondary)]">
                      <span>
                        {t.dashboard.owedToYou}: {owedRatio}%
                      </span>
                      <span>
                        {t.dashboard.youOwe}: {100 - owedRatio}%
                      </span>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 p-4 text-xs text-[var(--text-secondary)]">
                    <div className="flex justify-between">
                      <span>{t.debts.individuals}</span>
                      <span className="tabular-nums font-bold text-[var(--text-primary)]">
                        {debtSummary.individualsCount}
                      </span>
                    </div>
                    <div className="mt-2 flex justify-between">
                      <span>{t.debts.companies}</span>
                      <span className="tabular-nums font-bold text-[var(--text-primary)]">
                        {debtSummary.companiesCount}
                      </span>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
