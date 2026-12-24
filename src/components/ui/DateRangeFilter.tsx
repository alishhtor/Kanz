"use client";

import React from "react";
import { Calendar, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface DateRangeFilterProps {
  dateFrom: string;
  dateTo: string;
  onChange: (next: { from: string; to: string }) => void;
  language: "ar" | "en";
  compact?: boolean;
}

export function DateRangeFilter({
  dateFrom,
  dateTo,
  onChange,
  language,
  compact = false,
}: DateRangeFilterProps) {
  const isAr = language === "ar";
  const hasFilter = Boolean(dateFrom || dateTo);

  const applyPreset = (preset: "all" | "7d" | "this_month" | "last_month") => {
    if (preset === "all") {
      onChange({ from: "", to: "" });
      return;
    }
    const now = new Date();
    const toIso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

    if (preset === "7d") {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      onChange({ from: toIso(start), to: toIso(now) });
      return;
    }
    if (preset === "this_month") {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      onChange({ from: toIso(start), to: toIso(now) });
      return;
    }
    if (preset === "last_month") {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      onChange({ from: toIso(start), to: toIso(end) });
    }
  };

  return (
    <div className={cn("space-y-2", compact ? "" : "rounded-2xl bg-[var(--bg-muted)]/45 p-3")}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-[135px] flex-1 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5">
          <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
          <label className="shrink-0 text-[11px] font-bold text-[var(--text-secondary)]">
            {isAr ? "من" : "From"}
          </label>
          <input
            type="date"
            aria-label={isAr ? "من تاريخ" : "From date"}
            value={dateFrom}
            onChange={(e) => onChange({ from: e.target.value, to: dateTo })}
            className="min-h-[32px] w-full min-w-0 bg-transparent text-xs font-semibold outline-none"
          />
        </div>

        <div className="flex min-w-[135px] flex-1 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5">
          <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
          <label className="shrink-0 text-[11px] font-bold text-[var(--text-secondary)]">
            {isAr ? "إلى" : "To"}
          </label>
          <input
            type="date"
            aria-label={isAr ? "إلى تاريخ" : "To date"}
            value={dateTo}
            onChange={(e) => onChange({ from: dateFrom, to: e.target.value })}
            className="min-h-[32px] w-full min-w-0 bg-transparent text-xs font-semibold outline-none"
          />
        </div>

        {hasFilter && (
          <button
            type="button"
            onClick={() => applyPreset("all")}
            aria-label={isAr ? "مسح فلتر التاريخ" : "Clear date filter"}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-600 hover:bg-rose-500/20"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: "all", label: isAr ? "كل الأوقات" : "All time" },
            { id: "7d", label: isAr ? "آخر 7 أيام" : "Last 7 days" },
            { id: "this_month", label: isAr ? "هذا الشهر" : "This month" },
            { id: "last_month", label: isAr ? "الشهر الماضي" : "Last month" },
          ] as const
        ).map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => applyPreset(p.id)}
            className="min-h-[32px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)] transition hover:border-emerald-500/40 hover:text-emerald-600 dark:hover:text-emerald-400"
          >
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}
