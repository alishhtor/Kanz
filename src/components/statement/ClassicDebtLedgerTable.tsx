"use client";

import React, { useMemo, useState } from "react";
import { Calendar, Copy, Lock, Pencil, Trash2, X } from "lucide-react";
import { formatMoney } from "@/lib/finance/ledger-engine";
import {
  getBalanceSummaryCopy,
  getDebtEntryWording,
  getLedgerPerspectiveMeta,
  type LedgerPerspective,
} from "@/lib/finance/debt-wording";
import { BiDiSafeText } from "@/components/ui/CategoryIcon";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { cn, formatEntryCount, formatShortDate } from "@/lib/utils";
import type { ContactKind, CurrencyCode, SharedLedgerEntry, Transaction } from "@/types/kanz";

interface ClassicDebtLedgerTableProps {
  perspective: LedgerPerspective;
  contactKind: ContactKind;
  contactName: string;
  ownerName: string;
  entries: SharedLedgerEntry[];
  balancesByCurrency: Partial<Record<CurrencyCode, number>>;
  language: "ar" | "en";
  hidden?: boolean;
  /** في وضع المالك نمرّر خريطة الحركات الأصلية لتفعيل التعديل والتكرار والحذف والملاحظات الخاصة */
  rawTxMap?: Map<string, Transaction>;
  onEditTx?: (tx: Transaction) => void;
  onDuplicateTx?: (tx: Transaction) => void;
  onDeleteTx?: (id: string) => void;
}

/**
 * جدول كشف حساب الديون الكلاسيكي الحديث (التوزيع التلقائي المتجاوب):
 * - على الهاتف (<768px): 3 أعمدة مضغوطة (التاريخ والبيان | الحركة | الرصيد) بدون أي تمرير أفقي
 * - على الحاسوب والتابلت (>=768px): 5 أعمدة محاسبية كاملة (التاريخ | البيان | عليه | له | الرصيد التراكمي)
 * - ذيل مجاميع ختامي + صياغة ثنائية صريحة بدون إشارات + أو -
 */
export function ClassicDebtLedgerTable({
  perspective,
  contactKind,
  contactName,
  ownerName,
  entries,
  balancesByCurrency,
  language,
  hidden = false,
  rawTxMap,
  onEditTx,
  onDuplicateTx,
  onDeleteTx,
}: ClassicDebtLedgerTableProps) {
  const isAr = language === "ar";
  const [selectedEntry, setSelectedEntry] = useState<SharedLedgerEntry | null>(null);

  const perspectiveInput = useMemo(
    () => ({ perspective, contactKind, contactName, ownerName, language }),
    [perspective, contactKind, contactName, ownerName, language]
  );

  const meta = useMemo(() => getLedgerPerspectiveMeta(perspectiveInput), [perspectiveInput]);

  // مجاميع الفترة لكل عملة لذيول الجداول الكلاسيكية
  const summaryRows = useMemo(() => {
    const map = new Map<CurrencyCode, { debit: number; credit: number }>();
    for (const e of entries) {
      const b = map.get(e.currency) || { debit: 0, credit: 0 };
      if (e.type === "debt_given") b.debit = Math.round((b.debit + e.amount) * 100) / 100;
      else b.credit = Math.round((b.credit + e.amount) * 100) / 100;
      map.set(e.currency, b);
    }
    return Array.from(map.entries()).map(([curr, totals]) => {
      const net = balancesByCurrency[curr] ?? Math.round((totals.debit - totals.credit) * 100) / 100;
      return {
        currency: curr,
        debit: totals.debit,
        credit: totals.credit,
        net,
        netCopy: getBalanceSummaryCopy(net, curr, perspectiveInput, { hidden }),
      };
    });
  }, [entries, balancesByCurrency, perspectiveInput, hidden]);

  if (entries.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] py-10 text-center text-sm text-[var(--text-secondary)]">
        {isAr ? "لا توجد حركات ضمن الفترة المحددة" : "No entries in selected period"}
      </div>
    );
  }

  const selectedRawTx = selectedEntry ? rawTxMap?.get(selectedEntry.id) : undefined;
  const selectedWording = selectedEntry
    ? getDebtEntryWording({
        type: selectedEntry.type,
        amount: selectedEntry.amount,
        runningBalance: selectedEntry.runningBalance,
        perspective,
        contactKind,
        ownerName,
        language,
      })
    : null;
  const selectedRbCopy = selectedEntry
    ? getBalanceSummaryCopy(selectedEntry.runningBalance, selectedEntry.currency, perspectiveInput, {
        hidden,
      })
    : null;

  const toneBadgeClass = (tone: "debit" | "credit" | "supplier") => {
    if (tone === "debit") {
      return "bg-amber-500/12 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300";
    }
    if (tone === "supplier") {
      return "bg-sky-500/12 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300";
    }
    return "bg-emerald-500/12 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300";
  };

  const balanceToneTextClass = (tone: "debit" | "credit" | "settled") => {
    if (tone === "settled") return "text-emerald-600 dark:text-emerald-400";
    if (tone === "credit") return "text-emerald-600 dark:text-emerald-400";
    return "text-amber-700 dark:text-amber-400";
  };

  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
        {/* ================= DESKTOP & TABLET (>=768px): 5 أعمدة محاسبية كاملة ================= */}
        <div className="hidden md:block">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-10 border-b border-[var(--border-subtle)] bg-[var(--bg-muted)]/85 text-xs text-[var(--text-secondary)] backdrop-blur-md">
              <tr>
                <th className="w-28 px-3.5 py-3 text-start font-bold">
                  {isAr ? "التاريخ" : "Date"}
                </th>
                <th className="px-3.5 py-3 text-start font-bold">
                  {isAr ? "البيان والتفاصيل" : "Description & Details"}
                </th>
                <th className="w-32 px-3.5 py-3 text-end font-bold text-amber-700 dark:text-amber-300">
                  {meta.debitCol}
                </th>
                <th className="w-32 px-3.5 py-3 text-end font-bold text-emerald-700 dark:text-emerald-300">
                  {meta.creditCol}
                </th>
                <th className="w-40 px-3.5 py-3 text-end font-bold">
                  {isAr ? "الرصيد التراكمي" : "Running Balance"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {entries.map((entry) => {
                const rawTx = rawTxMap?.get(entry.id);
                const wording = getDebtEntryWording({
                  type: entry.type,
                  amount: entry.amount,
                  runningBalance: entry.runningBalance,
                  perspective,
                  contactKind,
                  ownerName,
                  language,
                });
                const rbCopy = getBalanceSummaryCopy(
                  entry.runningBalance,
                  entry.currency,
                  perspectiveInput,
                  { hidden }
                );
                const isDebit = entry.type === "debt_given";
                const noteText = perspective === "owner" ? rawTx?.notes : entry.notes;

                return (
                  <tr
                    key={entry.id}
                    onClick={() => setSelectedEntry(entry)}
                    className="group cursor-pointer transition odd:bg-slate-50/45 hover:bg-emerald-500/[0.04] dark:odd:bg-white/[0.015] dark:hover:bg-white/[0.04]"
                  >
                    <td className="tabular-nums whitespace-nowrap px-3.5 py-3 align-top text-xs font-medium text-[var(--text-secondary)]">
                      {formatShortDate(entry.date, language)}
                    </td>

                    <td className="px-3.5 py-3 align-top">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="line-clamp-2 font-bold text-[var(--text-primary)]">
                              <BiDiSafeText text={entry.title} />
                            </span>
                            <span
                              className={cn(
                                "shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold",
                                toneBadgeClass(wording.tone)
                              )}
                            >
                              {wording.label}
                            </span>
                          </div>
                          {(noteText || entry.dueDate) && (
                            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-secondary)]">
                              {noteText && (
                                <span className="inline-flex items-center gap-1">
                                  {rawTx?.isPrivateNote && (
                                    <Lock className="h-3 w-3 shrink-0 text-amber-500" />
                                  )}
                                  <BiDiSafeText text={noteText} />
                                </span>
                              )}
                              {entry.dueDate && (
                                <span className="font-semibold text-amber-600 dark:text-amber-400">
                                  · {isAr ? "استحقاق" : "Due"} {formatShortDate(entry.dueDate, language)}
                                </span>
                              )}
                            </p>
                          )}
                        </div>

                        {perspective === "owner" && rawTx && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100"
                          >
                            {onEditTx && (
                              <button
                                type="button"
                                onClick={() => onEditTx(rawTx)}
                                aria-label={`${isAr ? "تعديل" : "Edit"}: ${entry.title}`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-[var(--bg-muted)] hover:text-emerald-600 dark:text-slate-300 dark:hover:text-emerald-400"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {onDeleteTx && (
                              <button
                                type="button"
                                onClick={() => onDeleteTx(entry.id)}
                                aria-label={`${isAr ? "حذف" : "Delete"}: ${entry.title}`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-rose-500/15 hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="tabular-nums whitespace-nowrap px-3.5 py-3 text-end align-top font-bold text-amber-700 dark:text-amber-300">
                      {isDebit ? (
                        <bdi dir="ltr" className="inline-block [unicode-bidi:isolate]">
                          {formatMoney(entry.amount, entry.currency, { hidden, language })}
                        </bdi>
                      ) : (
                        <span className="font-normal text-[var(--text-secondary)]/45">—</span>
                      )}
                    </td>

                    <td className="tabular-nums whitespace-nowrap px-3.5 py-3 text-end align-top font-bold text-emerald-600 dark:text-emerald-400">
                      {!isDebit ? (
                        <bdi dir="ltr" className="inline-block [unicode-bidi:isolate]">
                          {formatMoney(entry.amount, entry.currency, { hidden, language })}
                        </bdi>
                      ) : (
                        <span className="font-normal text-[var(--text-secondary)]/45">—</span>
                      )}
                    </td>

                    <td className="tabular-nums whitespace-nowrap px-3.5 py-3 text-end align-top">
                      <div className="font-bold text-[var(--text-primary)]">
                        {Math.abs(entry.runningBalance) < 0.001 ? (
                          <span className="text-emerald-600 dark:text-emerald-400">
                            {rbCopy.shortTag}
                          </span>
                        ) : (
                          <bdi dir="ltr" className="inline-block [unicode-bidi:isolate]">
                            {formatMoney(Math.abs(entry.runningBalance), entry.currency, {
                              hidden,
                              language,
                            })}
                          </bdi>
                        )}
                      </div>
                      {Math.abs(entry.runningBalance) >= 0.001 && (
                        <div
                          className={cn(
                            "text-[11px] font-semibold",
                            balanceToneTextClass(rbCopy.tone)
                          )}
                        >
                          {rbCopy.shortTag}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>

            {/* Classic Accounting Summary Footer */}
            {summaryRows.length > 0 && (
              <tfoot className="border-t-2 border-[var(--border-subtle)] bg-[var(--bg-muted)]/75 text-xs font-bold">
                {summaryRows.map((row, idx) => (
                  <tr key={row.currency}>
                    <td className="px-3.5 py-3 text-[var(--text-secondary)]">
                      {idx === 0 ? (isAr ? "الإجمالي" : "Totals") : row.currency}
                    </td>
                    <td className="px-3.5 py-3 text-[var(--text-secondary)]">
                      {idx === 0 ? formatEntryCount(entries.length, language) : ""}
                    </td>
                    <td className="tabular-nums whitespace-nowrap px-3.5 py-3 text-end text-amber-700 dark:text-amber-300">
                      <bdi dir="ltr" className="inline-block [unicode-bidi:isolate]">
                        {formatMoney(row.debit, row.currency, { hidden, language })}
                      </bdi>
                    </td>
                    <td className="tabular-nums whitespace-nowrap px-3.5 py-3 text-end text-emerald-600 dark:text-emerald-400">
                      <bdi dir="ltr" className="inline-block [unicode-bidi:isolate]">
                        {formatMoney(row.credit, row.currency, { hidden, language })}
                      </bdi>
                    </td>
                    <td className="tabular-nums whitespace-nowrap px-3.5 py-3 text-end">
                      <span className={balanceToneTextClass(row.netCopy.tone)}>
                        {Math.abs(row.net) < 0.001 ? (
                          row.netCopy.shortTag
                        ) : (
                          <>
                            <bdi dir="ltr" className="inline-block [unicode-bidi:isolate]">
                              {formatMoney(Math.abs(row.net), row.currency, { hidden, language })}
                            </bdi>{" "}
                            <span className="text-[11px]">({row.netCopy.shortTag})</span>
                          </>
                        )}
                      </span>
                    </td>
                  </tr>
                ))}
              </tfoot>
            )}
          </table>
        </div>

        {/* ================= MOBILE (<768px): 3 أعمدة مضغوطة بلا تمرير أفقي ================= */}
        <div className="md:hidden">
          <div className="sticky top-0 z-10 grid grid-cols-[minmax(0,1fr)_86px_84px] items-center gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-muted)]/90 px-3 py-2.5 text-[11px] font-bold text-[var(--text-secondary)] backdrop-blur-md">
            <div>{isAr ? "التاريخ والبيان" : "Date & Details"}</div>
            <div className="text-end">{isAr ? "الحركة" : "Entry"}</div>
            <div className="text-end">{isAr ? "الرصيد" : "Balance"}</div>
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {entries.map((entry) => {
              const rawTx = rawTxMap?.get(entry.id);
              const wording = getDebtEntryWording({
                type: entry.type,
                amount: entry.amount,
                runningBalance: entry.runningBalance,
                perspective,
                contactKind,
                ownerName,
                language,
              });
              const rbCopy = getBalanceSummaryCopy(
                entry.runningBalance,
                entry.currency,
                perspectiveInput,
                { hidden }
              );
              const isDebit = entry.type === "debt_given";
              const noteText = perspective === "owner" ? rawTx?.notes : entry.notes;

              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedEntry(entry)}
                  className="grid w-full grid-cols-[minmax(0,1fr)_86px_84px] items-start gap-1.5 px-3 py-3 text-start transition odd:bg-slate-50/45 active:bg-emerald-500/8 dark:odd:bg-white/[0.015]"
                >
                  {/* Col 1: Title + Date/Note */}
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-[13px] font-bold leading-snug text-[var(--text-primary)]">
                      <BiDiSafeText text={entry.title} />
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">
                      <span>{formatShortDate(entry.date, language)}</span>
                      {noteText && (
                        <>
                          {" · "}
                          <BiDiSafeText text={noteText} />
                        </>
                      )}
                    </p>
                  </div>

                  {/* Col 2: Entry Amount + Explicit Label (No +/-) */}
                  <div className="text-end">
                    <p
                      className={cn(
                        "tabular-nums text-[12px] font-bold leading-snug",
                        isDebit
                          ? "text-amber-700 dark:text-amber-300"
                          : "text-emerald-600 dark:text-emerald-400"
                      )}
                    >
                      <bdi dir="ltr" className="inline-block [unicode-bidi:isolate]">
                        {formatMoney(entry.amount, entry.currency, { hidden, language })}
                      </bdi>
                    </p>
                    <p className="mt-0.5 truncate text-[10px] font-semibold text-[var(--text-secondary)]">
                      {wording.label}
                    </p>
                  </div>

                  {/* Col 3: Running Balance + Explicit Tag */}
                  <div className="text-end">
                    <p className="tabular-nums text-[12px] font-bold leading-snug text-[var(--text-primary)]">
                      {Math.abs(entry.runningBalance) < 0.001 ? (
                        <span className="text-emerald-600 dark:text-emerald-400">0</span>
                      ) : (
                        <bdi dir="ltr" className="inline-block [unicode-bidi:isolate]">
                          {formatMoney(Math.abs(entry.runningBalance), entry.currency, {
                            hidden,
                            language,
                          })}
                        </bdi>
                      )}
                    </p>
                    <p
                      className={cn(
                        "mt-0.5 truncate text-[10px] font-bold",
                        balanceToneTextClass(rbCopy.tone)
                      )}
                    >
                      {rbCopy.shortTag}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Mobile Classic Summary Footer */}
          {summaryRows.length > 0 && (
            <div className="space-y-1.5 border-t-2 border-[var(--border-subtle)] bg-[var(--bg-muted)]/75 px-3.5 py-3 text-xs">
              {summaryRows.map((row) => (
                <div key={row.currency} className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                    <span>
                      {isAr ? `إجمالي ${meta.debitCol}:` : `Total ${meta.debitCol}:`}{" "}
                      <strong className="tabular-nums text-amber-700 dark:text-amber-300">
                        <bdi dir="ltr" className="inline-block [unicode-bidi:isolate]">
                          {formatMoney(row.debit, row.currency, { hidden, language })}
                        </bdi>
                      </strong>
                    </span>
                    <span>
                      {isAr ? `إجمالي ${meta.creditCol}:` : `Total ${meta.creditCol}:`}{" "}
                      <strong className="tabular-nums text-emerald-600 dark:text-emerald-400">
                        <bdi dir="ltr" className="inline-block [unicode-bidi:isolate]">
                          {formatMoney(row.credit, row.currency, { hidden, language })}
                        </bdi>
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 font-bold">
                    <span className="text-[var(--text-secondary)]">
                      {isAr ? "صافي الرصيد النهائي:" : "Net Balance:"}
                    </span>
                    <span className={cn("tabular-nums", balanceToneTextClass(row.netCopy.tone))}>
                      {Math.abs(row.net) < 0.001 ? (
                        row.netCopy.badge
                      ) : (
                        <>
                          <bdi dir="ltr" className="inline-block [unicode-bidi:isolate]">
                            {formatMoney(Math.abs(row.net), row.currency, { hidden, language })}
                          </bdi>{" "}
                          <span>({row.netCopy.shortTag})</span>
                        </>
                      )}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Entry Detail Bottom Sheet */}
      <ModalDialog
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        titleLabel={selectedEntry?.title || (isAr ? "تفاصيل الحركة" : "Entry Details")}
        maxWidthClass="max-w-md"
      >
        {selectedEntry && selectedWording && selectedRbCopy && (
          <div className="space-y-4 p-5">
            <div className="mx-auto h-1.5 w-12 rounded-full bg-[var(--border-subtle)] sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <span
                  className={cn(
                    "inline-block rounded-lg px-2.5 py-0.5 text-[11px] font-bold",
                    toneBadgeClass(selectedWording.tone)
                  )}
                >
                  {selectedWording.label}
                </span>
                <h3 className="mt-1.5 text-base font-bold">
                  <BiDiSafeText text={selectedEntry.title} />
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                aria-label={isAr ? "إغلاق" : "Close"}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--bg-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 rounded-2xl bg-[var(--bg-muted)]/60 p-3.5">
              <div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {isAr ? "مبلغ الحركة" : "Entry Amount"}
                </p>
                <p className="tabular-nums mt-0.5 text-lg font-bold">
                  <bdi dir="ltr" className="inline-block [unicode-bidi:isolate]">
                    {formatMoney(selectedEntry.amount, selectedEntry.currency, {
                      hidden,
                      language,
                    })}
                  </bdi>
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {isAr ? "الرصيد بعد الحركة" : "Balance After"}
                </p>
                <p
                  className={cn(
                    "tabular-nums mt-0.5 text-lg font-bold",
                    balanceToneTextClass(selectedRbCopy.tone)
                  )}
                >
                  {Math.abs(selectedEntry.runningBalance) < 0.001 ? (
                    selectedRbCopy.shortTag
                  ) : (
                    <>
                      <bdi dir="ltr" className="inline-block [unicode-bidi:isolate]">
                        {formatMoney(
                          Math.abs(selectedEntry.runningBalance),
                          selectedEntry.currency,
                          { hidden, language }
                        )}
                      </bdi>{" "}
                      <span className="text-xs">({selectedRbCopy.shortTag})</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="space-y-2 text-xs text-[var(--text-secondary)]">
              <div className="flex items-center gap-2">
                <Calendar className="h-3.5 w-3.5" />
                <span>
                  {isAr ? "التاريخ:" : "Date:"} {formatShortDate(selectedEntry.date, language)}
                </span>
              </div>
              {selectedEntry.dueDate && (
                <div className="font-semibold text-amber-600 dark:text-amber-400">
                  {isAr ? "تاريخ الاستحقاق:" : "Due Date:"}{" "}
                  {formatShortDate(selectedEntry.dueDate, language)}
                </div>
              )}
              {(perspective === "owner" ? selectedRawTx?.notes : selectedEntry.notes) && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3 text-xs leading-relaxed text-[var(--text-primary)]">
                  {selectedRawTx?.isPrivateNote && (
                    <span className="mb-1 inline-flex items-center gap-1 text-[10px] font-bold text-amber-600">
                      <Lock className="h-3 w-3" />
                      {isAr ? "ملاحظة خاصة (لا تظهر للعميل)" : "Private note"}
                    </span>
                  )}
                  <p>
                    <BiDiSafeText
                      text={(perspective === "owner" ? selectedRawTx?.notes : selectedEntry.notes) || ""}
                    />
                  </p>
                </div>
              )}
            </div>

            {perspective === "owner" && selectedRawTx && (
              <div className="grid grid-cols-3 gap-2 pt-1">
                {onEditTx && (
                  <button
                    type="button"
                    onClick={() => {
                      const tx = selectedRawTx;
                      setSelectedEntry(null);
                      onEditTx(tx);
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>{isAr ? "تعديل" : "Edit"}</span>
                  </button>
                )}
                {onDuplicateTx && (
                  <button
                    type="button"
                    onClick={() => {
                      const tx = selectedRawTx;
                      setSelectedEntry(null);
                      onDuplicateTx(tx);
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3 text-xs font-bold hover:bg-[var(--bg-muted)]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{isAr ? "تكرار" : "Repeat"}</span>
                  </button>
                )}
                {onDeleteTx && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = selectedEntry.id;
                      setSelectedEntry(null);
                      onDeleteTx(id);
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 text-xs font-bold text-rose-600 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{isAr ? "حذف" : "Delete"}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </ModalDialog>
    </>
  );
}
