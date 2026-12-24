"use client";

import React, { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/layout/AppShell";
import { useKanz } from "@/context/KanzProvider";
import {
  calculateDebtSummary,
  convertCurrency,
  formatMoney,
} from "@/lib/finance/ledger-engine";

export default function AnalyticsPage() {
  const { contacts, transactions, categories, settings, t } = useKanz();
  const hidden = settings.privacyMode;

  const lastSixMonthsData = useMemo(() => {
    const months: Array<{ key: string; label: string; income: number; expense: number }> = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = new Intl.DateTimeFormat(settings.language === "ar" ? "ar-IQ-u-nu-latn" : "en-US", {
        month: "short",
      }).format(d);
      months.push({ key, label, income: 0, expense: 0 });
    }

    for (const tx of transactions) {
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
  }, [transactions, settings]);

  const categoryBreakdown = useMemo(() => {
    const catMap = new Map(categories.map((c) => [c.id, c]));
    const totals = new Map<string, number>();

    for (const tx of transactions) {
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
          name: settings.language === "ar" ? cat?.nameAr || "أخرى" : cat?.nameEn || "Other",
          value: Math.round(value * 100) / 100,
          color: cat?.color || "#64748B",
        };
      })
      .sort((a, b) => b.value - a.value);
  }, [transactions, categories, settings]);

  const debtSummary = useMemo(
    () => calculateDebtSummary(contacts, transactions, settings),
    [contacts, transactions, settings]
  );

  const totalDebtPool = debtSummary.owedToYouInBase + debtSummary.youOweInBase;
  const owedRatio = totalDebtPool > 0 ? Math.round((debtSummary.owedToYouInBase / totalDebtPool) * 100) : 50;

  return (
    <AppShell>
      <div className="space-y-6">
        <h1 className="text-xl font-bold sm:text-2xl">{t.analytics.title}</h1>

        {/* Monthly Cashflow Chart */}
        <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold">{t.analytics.monthlyCashflow}</h2>
            <span className="rounded-lg bg-[var(--bg-muted)] px-2.5 py-1 text-xs font-semibold">
              {settings.baseCurrency}
            </span>
          </div>

          <div className="h-64 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={lastSixMonthsData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} width={55} />
                <Tooltip
                  formatter={(value: number) =>
                    formatMoney(value, settings.baseCurrency, { hidden })
                  }
                  contentStyle={{
                    borderRadius: "14px",
                    border: "1px solid var(--border-subtle)",
                    backgroundColor: "var(--bg-card)",
                  }}
                />
                <Bar dataKey="income" name={t.analytics.income} fill="#10B981" radius={[8, 8, 0, 0]} />
                <Bar dataKey="expense" name={t.analytics.expense} fill="#F43F5E" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Expense Breakdown Donut */}
          <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-xs">
            <h2 className="mb-4 text-base font-bold">{t.analytics.expensesByCategory}</h2>

            {categoryBreakdown.length === 0 ? (
              <p className="py-12 text-center text-sm text-[var(--text-secondary)]">
                {t.common.noData}
              </p>
            ) : (
              <div className="flex flex-col items-center gap-4 sm:flex-row">
                <div className="h-52 w-52 shrink-0" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categoryBreakdown}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={3}
                      >
                        {categoryBreakdown.map((entry) => (
                          <Cell key={entry.id} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value: number) =>
                          formatMoney(value, settings.baseCurrency, { hidden })
                        }
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="w-full space-y-2">
                  {categoryBreakdown.slice(0, 6).map((item) => (
                    <div key={item.id} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="font-medium">{item.name}</span>
                      </div>
                      <span className="tabular-nums font-bold" dir="ltr">
                        {formatMoney(item.value, settings.baseCurrency, { hidden })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Debts Balance Visual */}
          <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-xs">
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
                    {formatMoney(debtSummary.owedToYouInBase, settings.baseCurrency, { hidden })}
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
                    {formatMoney(debtSummary.youOweInBase, settings.baseCurrency, { hidden })}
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
      </div>
    </AppShell>
  );
}
