"use client";

import React from "react";
import { formatMoney } from "@/lib/finance/ledger-engine";
import { formatShortDate } from "@/lib/utils";
import type { CurrencyCode, SharedLedgerEntry } from "@/types/kanz";

interface PrintableStatementProps {
  perspective: "owner" | "client";
  ownerName: string;
  contactName: string;
  contactPhone?: string;
  entries: SharedLedgerEntry[];
  balancesByCurrency: Partial<Record<CurrencyCode, number>>;
  dateFrom?: string;
  dateTo?: string;
  language: "ar" | "en";
}

/**
 * كشف حساب مخصص للطباعة على ورقة A4:
 * - جدول مضغوط وواضح يتسع لأكبر عدد ممكن من الحركات في ورقة واحدة (35–45 حركة لكل ورقة)
 * - يوضح تاريخ الكشف (من — إلى) والرصيد الصافي بوضوح تام حسب المنظور (المالك أو الزبون)
 * - بدون أي تفاصيل زائدة أو عناصر تفاعلية
 */
export function PrintableStatement({
  perspective,
  ownerName,
  contactName,
  contactPhone,
  entries,
  balancesByCurrency,
  dateFrom,
  dateTo,
  language,
}: PrintableStatementProps) {
  const isAr = language === "ar";
  const chronological = [...entries].reverse(); // الأقدم إلى الأحدث ككشف محاسبي رسمي
  const firstDate = dateFrom || chronological[0]?.date || "";
  const lastDate = dateTo || chronological[chronological.length - 1]?.date || "";
  const printedOn = formatShortDate(new Date().toISOString().slice(0, 10), language);

  const nonZero = (Object.entries(balancesByCurrency) as [CurrencyCode, number][]).filter(
    ([, v]) => Math.abs(v) > 0.001
  );

  // تسمية الأعمدة حسب المنظور
  const debitCol =
    perspective === "client"
      ? isAr
        ? "عليك (سحب/فاتورة)"
        : "Charged (You Owe)"
      : isAr
        ? "أعطيت (له/دين)"
        : "Gave (Debit)";
  const creditCol =
    perspective === "client"
      ? isAr
        ? "لك (دفعة/سداد)"
        : "Paid (Credit)"
      : isAr
        ? "استلمت (سداد)"
        : "Received (Credit)";

  const formatBalanceStatus = (val: number, curr: CurrencyCode) => {
    if (Math.abs(val) < 0.001) return isAr ? "مسدّد (0)" : "Settled (0)";
    const formatted = formatMoney(Math.abs(val), curr, { language });
    if (perspective === "client") {
      return val > 0
        ? isAr
          ? `عليك ${formatted}`
          : `You owe ${formatted}`
        : isAr
          ? `لك ${formatted}`
          : `Credit ${formatted}`;
    }
    return val > 0
      ? isAr
        ? `لك ${formatted}`
        : `Owed ${formatted}`
      : isAr
        ? `عليك ${formatted}`
        : `Payable ${formatted}`;
  };

  return (
    <div className="print-only hidden bg-white text-slate-900" dir={isAr ? "rtl" : "ltr"}>
      {/* Compact A4 Header */}
      <div className="mb-3 flex items-start justify-between border-b-2 border-emerald-700 pb-2">
        <div>
          <h1 className="text-base font-bold text-slate-900">
            {isAr ? `كشف حساب — ${contactName}` : `Account Statement — ${contactName}`}
          </h1>
          <p className="mt-0.5 text-[11px] text-slate-600">
            {isAr ? "صادر عن:" : "Issued by:"} <strong>{ownerName}</strong>
            {contactPhone ? (
              <>
                {" • "}
                <bdi dir="ltr">{contactPhone}</bdi>
              </>
            ) : null}
          </p>
        </div>
        <div className="text-end text-[10px] text-slate-600">
          <p>
            <strong>{isAr ? "الفترة:" : "Period:"}</strong>{" "}
            {firstDate ? formatShortDate(firstDate, language) : "—"} →{" "}
            {lastDate ? formatShortDate(lastDate, language) : "—"}
          </p>
          <p>
            {isAr ? "تاريخ الطباعة:" : "Printed:"} {printedOn}
          </p>
        </div>
      </div>

      {/* Compact Net Balance Strip */}
      <div className="mb-3 flex flex-wrap items-center gap-3 rounded border border-slate-300 bg-slate-50 px-3 py-1.5 text-[11px]">
        <strong className="text-slate-700">
          {isAr ? "الرصيد الصافي الحالي:" : "Current Net Balance:"}
        </strong>
        {nonZero.length === 0 ? (
          <span className="font-bold text-emerald-700">
            {isAr ? "الحساب مسدّد بالكامل (0)" : "Fully Settled (0)"}
          </span>
        ) : (
          nonZero.map(([curr, val]) => (
            <span key={curr} className="font-bold text-slate-900">
              <bdi dir="ltr">{formatBalanceStatus(val, curr)}</bdi>
            </span>
          ))
        )}
      </div>

      {/* Dense A4 Accounting Table */}
      <table className="w-full border-collapse text-[10px]">
        <thead>
          <tr className="bg-slate-100 text-slate-800">
            <th className="w-7 border border-slate-300 px-1.5 py-1 text-center font-bold">#</th>
            <th className="w-24 border border-slate-300 px-1.5 py-1 text-start font-bold">
              {isAr ? "التاريخ" : "Date"}
            </th>
            <th className="border border-slate-300 px-1.5 py-1 text-start font-bold">
              {isAr ? "البيان" : "Description"}
            </th>
            <th className="w-24 border border-slate-300 px-1.5 py-1 text-end font-bold">
              {debitCol}
            </th>
            <th className="w-24 border border-slate-300 px-1.5 py-1 text-end font-bold">
              {creditCol}
            </th>
            <th className="w-28 border border-slate-300 px-1.5 py-1 text-end font-bold">
              {isAr ? "الرصيد" : "Balance"}
            </th>
          </tr>
        </thead>
        <tbody>
          {chronological.length === 0 ? (
            <tr>
              <td colSpan={6} className="border border-slate-300 py-4 text-center text-slate-500">
                {isAr ? "لا توجد حركات ضمن الفترة المحددة" : "No entries in selected period"}
              </td>
            </tr>
          ) : (
            chronological.map((entry, idx) => (
              <tr key={entry.id} className={idx % 2 === 1 ? "bg-slate-50/70" : ""}>
                <td className="tabular-nums border border-slate-300 px-1.5 py-1 text-center text-slate-500">
                  {idx + 1}
                </td>
                <td className="tabular-nums whitespace-nowrap border border-slate-300 px-1.5 py-1">
                  {entry.date}
                </td>
                <td className="border border-slate-300 px-1.5 py-1">
                  <span className="font-semibold">{entry.title}</span>
                  {entry.notes ? <span className="text-slate-500"> — {entry.notes}</span> : null}
                </td>
                <td className="tabular-nums whitespace-nowrap border border-slate-300 px-1.5 py-1 text-end font-semibold text-amber-800">
                  {entry.type === "debt_given" ? (
                    <bdi dir="ltr">{formatMoney(entry.amount, entry.currency, { language })}</bdi>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="tabular-nums whitespace-nowrap border border-slate-300 px-1.5 py-1 text-end font-semibold text-emerald-800">
                  {entry.type === "debt_received" ? (
                    <bdi dir="ltr">{formatMoney(entry.amount, entry.currency, { language })}</bdi>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="tabular-nums whitespace-nowrap border border-slate-300 px-1.5 py-1 text-end font-bold">
                  <bdi dir="ltr">{formatBalanceStatus(entry.runningBalance, entry.currency)}</bdi>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
