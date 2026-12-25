"use client";

import React from "react";
import { formatMoney } from "@/lib/finance/ledger-engine";
import {
  getBalanceSummaryCopy,
  getDebtEntryWording,
  getLedgerPerspectiveMeta,
  type LedgerPerspective,
} from "@/lib/finance/debt-wording";
import { formatEntryCount, formatShortDate } from "@/lib/utils";
import type { ContactKind, CurrencyCode, SharedLedgerEntry } from "@/types/kanz";

interface PrintableStatementProps {
  perspective: LedgerPerspective;
  contactKind: ContactKind;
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
 * وصل طباعة A4 كلاسيكي مضغوط (5 أعمدة محاسبية كاملة):
 * - يطبّق صياغة «الخطاب الثنائي الصريح» (عليه/له للمالك، عليك/لك أو على الشركة/للشركة للعميل)
 * - خالٍ تماماً من إشارات + و -
 * - يتضمن ترويسة الفترة (من — إلى) وذيل مجاميع ختامي ويتسع لـ 35–45 حركة في الورقة الواحدة
 */
export function PrintableStatement({
  perspective,
  contactKind,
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
  const chronological = [...entries].reverse();
  const firstDate = dateFrom || chronological[0]?.date || "";
  const lastDate = dateTo || chronological[chronological.length - 1]?.date || "";
  const printedOn = formatShortDate(new Date().toISOString().slice(0, 10), language);

  const perspectiveInput = {
    perspective,
    contactKind,
    contactName,
    ownerName,
    language,
  };
  const meta = getLedgerPerspectiveMeta(perspectiveInput);

  const nonZero = (Object.entries(balancesByCurrency) as [CurrencyCode, number][]).filter(
    ([, v]) => Math.abs(v) > 0.001
  );

  // مجاميع «عليه» و«له» لكل عملة داخل الفترة المحددة للذيل الختامي
  const totalsByCurrency = new Map<CurrencyCode, { debit: number; credit: number }>();
  for (const e of chronological) {
    const bucket = totalsByCurrency.get(e.currency) || { debit: 0, credit: 0 };
    if (e.type === "debt_given") {
      bucket.debit = Math.round((bucket.debit + e.amount) * 100) / 100;
    } else {
      bucket.credit = Math.round((bucket.credit + e.amount) * 100) / 100;
    }
    totalsByCurrency.set(e.currency, bucket);
  }
  const currencyTotalsList = Array.from(totalsByCurrency.entries());

  return (
    <div className="print-only hidden bg-white text-slate-900" dir={isAr ? "rtl" : "ltr"}>
      {/* Compact A4 Header */}
      <div className="mb-3 flex items-start justify-between border-b-2 border-emerald-700 pb-2">
        <div>
          <h1 className="text-base font-bold text-slate-900">{meta.pageTitle}</h1>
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
            {firstDate ? formatShortDate(firstDate, language) : "—"} ←{" "}
            {lastDate ? formatShortDate(lastDate, language) : "—"}
          </p>
          <p>
            {isAr ? "تاريخ الطباعة:" : "Printed:"} {printedOn}
          </p>
        </div>
      </div>

      {/* Explicit Net Balance Strip */}
      <div className="mb-3 flex flex-wrap items-center gap-3 rounded border border-slate-300 bg-slate-50 px-3 py-1.5 text-[11px]">
        <strong className="text-slate-700">
          {isAr ? "الرصيد الصافي النهائي:" : "Net Balance:"}
        </strong>
        {nonZero.length === 0 ? (
          <span className="font-bold text-emerald-700">
            {getBalanceSummaryCopy(0, "IQD", perspectiveInput).badge}
          </span>
        ) : (
          nonZero.map(([curr, val]) => {
            const copy = getBalanceSummaryCopy(val, curr, perspectiveInput);
            return (
              <span key={curr} className="font-bold text-slate-900">
                {copy.detail}
              </span>
            );
          })
        )}
      </div>

      {/* Classic 5-Column Accounting Table */}
      <table className="w-full border-collapse text-[10px]">
        <thead>
          <tr className="bg-slate-100 text-slate-800">
            <th className="w-24 border border-slate-300 px-1.5 py-1 text-start font-bold">
              {isAr ? "التاريخ" : "Date"}
            </th>
            <th className="border border-slate-300 px-1.5 py-1 text-start font-bold">
              {isAr ? "البيان والتفاصيل" : "Description"}
            </th>
            <th className="w-24 border border-slate-300 px-1.5 py-1 text-end font-bold">
              {meta.debitCol}
            </th>
            <th className="w-24 border border-slate-300 px-1.5 py-1 text-end font-bold">
              {meta.creditCol}
            </th>
            <th className="w-32 border border-slate-300 px-1.5 py-1 text-end font-bold">
              {isAr ? "الرصيد التراكمي" : "Running Balance"}
            </th>
          </tr>
        </thead>
        <tbody>
          {chronological.length === 0 ? (
            <tr>
              <td colSpan={5} className="border border-slate-300 py-4 text-center text-slate-500">
                {isAr ? "لا توجد حركات ضمن الفترة المحددة" : "No entries in selected period"}
              </td>
            </tr>
          ) : (
            chronological.map((entry, idx) => {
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
                perspectiveInput
              );
              return (
                <tr key={entry.id} className={idx % 2 === 1 ? "bg-slate-50/70" : ""}>
                  <td className="tabular-nums whitespace-nowrap border border-slate-300 px-1.5 py-1">
                    {entry.date}
                  </td>
                  <td className="border border-slate-300 px-1.5 py-1">
                    <span className="font-semibold">{entry.title}</span>
                    <span className="text-[9px] text-slate-500"> · {wording.label}</span>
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
                    {Math.abs(entry.runningBalance) < 0.001 ? (
                      <span className="text-emerald-700">{rbCopy.shortTag}</span>
                    ) : (
                      <>
                        <bdi dir="ltr">
                          {formatMoney(Math.abs(entry.runningBalance), entry.currency, {
                            language,
                          })}
                        </bdi>{" "}
                        <span className="text-[9px] font-semibold text-slate-600">
                          ({rbCopy.shortTag})
                        </span>
                      </>
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
        {currencyTotalsList.length > 0 && (
          <tfoot>
            {currencyTotalsList.map(([curr, totals], idx) => {
              const netVal = balancesByCurrency[curr] ?? Math.round((totals.debit - totals.credit) * 100) / 100;
              const netCopy = getBalanceSummaryCopy(netVal, curr, perspectiveInput);
              return (
                <tr key={curr} className="bg-slate-100 font-bold text-slate-900">
                  <td className="border border-slate-300 px-1.5 py-1.5">
                    {idx === 0 ? (isAr ? "الإجمالي" : "Totals") : curr}
                  </td>
                  <td className="border border-slate-300 px-1.5 py-1.5">
                    {idx === 0 ? formatEntryCount(chronological.length, language) : ""}
                  </td>
                  <td className="tabular-nums whitespace-nowrap border border-slate-300 px-1.5 py-1.5 text-end text-amber-900">
                    <bdi dir="ltr">{formatMoney(totals.debit, curr, { language })}</bdi>
                  </td>
                  <td className="tabular-nums whitespace-nowrap border border-slate-300 px-1.5 py-1.5 text-end text-emerald-900">
                    <bdi dir="ltr">{formatMoney(totals.credit, curr, { language })}</bdi>
                  </td>
                  <td className="tabular-nums whitespace-nowrap border border-slate-300 px-1.5 py-1.5 text-end">
                    <bdi dir="ltr">
                      {formatMoney(Math.abs(netVal), curr, { language })}
                    </bdi>{" "}
                    <span className="text-[9px]">({netCopy.shortTag})</span>
                  </td>
                </tr>
              );
            })}
          </tfoot>
        )}
      </table>
    </div>
  );
}
