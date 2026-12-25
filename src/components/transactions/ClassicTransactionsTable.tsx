"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Calendar,
  Copy,
  Lock,
  Pencil,
  Trash2,
  Wallet as WalletIcon,
  X,
} from "lucide-react";
import { convertCurrency, formatMoney } from "@/lib/finance/ledger-engine";
import { BiDiSafeText, CategoryIcon, ContactAvatar } from "@/components/ui/CategoryIcon";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { cn, formatShortDate, todayIsoDate } from "@/lib/utils";
import type {
  Category,
  Contact,
  CurrencyCode,
  KanzSettings,
  Transaction,
  Wallet,
} from "@/types/kanz";
import type { TranslationDict } from "@/lib/i18n/translations";

interface ClassicTransactionsTableProps {
  transactions: Transaction[];
  wallets: Wallet[];
  contacts: Contact[];
  categories: Category[];
  settings: KanzSettings;
  t: TranslationDict;
  /** عرض شريط ملخص (الداخل | الخارج | الصافي) أعلى الجدول (مثلاً في صفحة المحافظ) */
  showSummaryStrip?: boolean;
  onEditTx: (tx: Transaction) => void;
  onDuplicateTx: (tx: Transaction) => void;
  onDeleteTx: (id: string) => void;
}

/**
 * جدول الحركات المالية الكلاسيكي الحديث (موحد للرئيسية والمحافظ):
 * - فواصل أيام ذكية تعرض مجموع اليوم (صافي اليوم بكل عملة)
 * - على الحاسوب (>=768px): جدول كلاسيكي من 5 أعمدة (التاريخ | البيان | الفئة/الطرف | المحفظة | المبلغ)
 * - على الهاتف (<768px): صفوف دفتر نظيفة من عمودين بحدود أفقية دقيقة وارتفاع 58px
 * - النقر على أي صف يفتح نافذة تفاصيل مصغّرة (تعديل / تكرار / حذف)
 */
export function ClassicTransactionsTable({
  transactions,
  wallets,
  contacts,
  categories,
  settings,
  t,
  showSummaryStrip = false,
  onEditTx,
  onDuplicateTx,
  onDeleteTx,
}: ClassicTransactionsTableProps) {
  const isAr = settings.language === "ar";
  const lang = settings.language;
  const hidden = settings.privacyMode;
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

  const walletMap = useMemo(() => new Map(wallets.map((w) => [w.id, w])), [wallets]);
  const contactMap = useMemo(() => new Map(contacts.map((c) => [c.id, c])), [contacts]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  // ملخص (الداخل | الخارج | الصافي) بالعملة الأساسية للفلتر الحالي
  const periodSummary = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    for (const tx of transactions) {
      if (tx.type === "transfer") continue;
      const inBase = convertCurrency(
        tx.amount,
        tx.currency,
        settings.baseCurrency,
        settings.usdToIqdRate,
        settings.exchangeRatesToUsd
      );
      if (tx.type === "income" || tx.type === "debt_received") inflow += inBase;
      else if (tx.type === "expense" || tx.type === "debt_given") outflow += inBase;
    }
    return {
      inflow: Math.round(inflow * 100) / 100,
      outflow: Math.round(outflow * 100) / 100,
      net: Math.round((inflow - outflow) * 100) / 100,
    };
  }, [transactions, settings]);

  // تجميع حسب اليوم مع حساب صافي كل يوم لكل عملة
  const dayGroups = useMemo(() => {
    const today = todayIsoDate();
    const yDate = new Date();
    yDate.setDate(yDate.getDate() - 1);
    const yesterday = yDate.toISOString().slice(0, 10);

    const groups = new Map<
      string,
      {
        dateKey: string;
        label: string;
        netByCurrency: Partial<Record<CurrencyCode, number>>;
        items: Transaction[];
      }
    >();

    for (const tx of transactions) {
      const key = tx.date;
      if (!groups.has(key)) {
        const prettyDate = formatShortDate(key, lang);
        const label =
          key === today
            ? isAr
              ? `اليوم — ${prettyDate}`
              : `Today — ${prettyDate}`
            : key === yesterday
              ? isAr
                ? `أمس — ${prettyDate}`
                : `Yesterday — ${prettyDate}`
              : prettyDate;
        groups.set(key, { dateKey: key, label, netByCurrency: {}, items: [] });
      }
      const g = groups.get(key)!;
      g.items.push(tx);

      if (tx.type !== "transfer") {
        const sign = tx.type === "income" || tx.type === "debt_received" ? 1 : -1;
        g.netByCurrency[tx.currency] =
          Math.round(((g.netByCurrency[tx.currency] || 0) + sign * tx.amount) * 100) / 100;
      }
    }

    return Array.from(groups.values());
  }, [transactions, isAr, lang]);

  const formatAmountDisplay = (tx: Transaction) => {
    const isPositive = tx.type === "income" || tx.type === "debt_received";
    const isTransfer = tx.type === "transfer";
    if (hidden) return "••••••";
    if (isTransfer) return formatMoney(tx.amount, tx.currency, { language: lang });
    if (tx.type === "debt_given" || tx.type === "debt_received") {
      // في حركات الديون بدون + / - مضلّلة
      return formatMoney(tx.amount, tx.currency, { language: lang });
    }
    return `${isPositive ? "+" : "-"}${formatMoney(tx.amount, tx.currency, { language: lang })}`;
  };

  const getAmountToneClass = (tx: Transaction) => {
    if (tx.type === "transfer") return "text-indigo-500";
    if (tx.type === "debt_given") return "text-amber-700 dark:text-amber-400";
    if (tx.type === "income" || tx.type === "debt_received") {
      return "text-emerald-600 dark:text-emerald-400";
    }
    return "text-rose-600 dark:text-rose-400";
  };

  const getPartyOrCategoryLabel = (tx: Transaction) => {
    const contact = tx.contactId ? contactMap.get(tx.contactId) : undefined;
    const category = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
    if (contact) return contact.name;
    if (category) return isAr ? category.nameAr : category.nameEn;
    return t.tx[tx.type];
  };

  const getWalletLabel = (tx: Transaction) => {
    const w = tx.walletId ? walletMap.get(tx.walletId) : undefined;
    if (tx.type === "transfer") {
      const toW = tx.toWalletId ? walletMap.get(tx.toWalletId) : undefined;
      return `${w?.name || ""} → ${toW?.name || ""}`;
    }
    return w?.name || (isAr ? "قيد آجل" : "Ledger only");
  };

  const renderDayNet = (netByCurrency: Partial<Record<CurrencyCode, number>>) => {
    const entries = (Object.entries(netByCurrency) as [CurrencyCode, number][]).filter(
      ([, v]) => Math.abs(v) > 0.001
    );
    if (entries.length === 0) return null;
    if (hidden) return <span className="tabular-nums text-[11px]">••••••</span>;
    return (
      <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
        {entries.map(([curr, val]) => (
          <bdi
            key={curr}
            dir="ltr"
            className={cn(
              "tabular-nums inline-block [unicode-bidi:isolate]",
              val >= 0
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            )}
          >
            {formatMoney(val, curr, { signed: true, language: lang })}
          </bdi>
        ))}
      </div>
    );
  };

  return (
    <>
      <div className="space-y-3">
        {/* Optional Summary Strip above /wallets ledger */}
        {showSummaryStrip && (
          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/55 p-3 text-center">
            <div>
              <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                {isAr ? "الداخل" : "Inflow"}
              </p>
              <p
                dir="ltr"
                className="tabular-nums mt-0.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 sm:text-sm"
              >
                {formatMoney(periodSummary.inflow, settings.baseCurrency, {
                  hidden,
                  language: lang,
                })}
              </p>
            </div>
            <div className="border-x border-[var(--border-subtle)]">
              <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                {isAr ? "الخارج" : "Outflow"}
              </p>
              <p
                dir="ltr"
                className="tabular-nums mt-0.5 text-xs font-bold text-rose-600 dark:text-rose-400 sm:text-sm"
              >
                {formatMoney(periodSummary.outflow, settings.baseCurrency, {
                  hidden,
                  language: lang,
                })}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                {isAr ? "الصافي" : "Net"}
              </p>
              <p
                dir="ltr"
                className={cn(
                  "tabular-nums mt-0.5 text-xs font-bold sm:text-sm",
                  periodSummary.net >= 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                )}
              >
                {formatMoney(periodSummary.net, settings.baseCurrency, {
                  hidden,
                  signed: true,
                  language: lang,
                })}
              </p>
            </div>
          </div>
        )}

        {/* Unified Classic Ledger Frame */}
        <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
          {/* ================= DESKTOP (>=768px): 5 أعمدة كلاسيكية ================= */}
          <div className="hidden md:block">
            <table className="w-full border-collapse text-sm">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-muted)]/85 text-xs text-[var(--text-secondary)]">
                <tr>
                  <th className="w-28 px-3.5 py-3 text-start font-bold">
                    {isAr ? "التاريخ" : "Date"}
                  </th>
                  <th className="px-3.5 py-3 text-start font-bold">
                    {isAr ? "البيان" : "Description"}
                  </th>
                  <th className="w-40 px-3.5 py-3 text-start font-bold">
                    {isAr ? "الفئة / الطرف" : "Category / Party"}
                  </th>
                  <th className="w-36 px-3.5 py-3 text-start font-bold">
                    {isAr ? "المحفظة" : "Wallet"}
                  </th>
                  <th className="w-36 px-3.5 py-3 text-end font-bold">
                    {isAr ? "المبلغ" : "Amount"}
                  </th>
                </tr>
              </thead>
              <tbody>
                {dayGroups.map((group) => (
                  <React.Fragment key={group.dateKey}>
                    {/* Day Separator Row with Daily Net */}
                    <tr className="border-y border-[var(--border-subtle)] bg-[var(--bg-muted)]/45">
                      <td colSpan={5} className="px-3.5 py-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                            {group.label}
                          </span>
                          {renderDayNet(group.netByCurrency)}
                        </div>
                      </td>
                    </tr>

                    {group.items.map((tx) => {
                      const contact = tx.contactId ? contactMap.get(tx.contactId) : undefined;
                      const category = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
                      const isPositive = tx.type === "income" || tx.type === "debt_received";
                      const isTransfer = tx.type === "transfer";

                      return (
                        <tr
                          key={tx.id}
                          onClick={() => setSelectedTx(tx)}
                          className="group cursor-pointer border-b border-[var(--border-subtle)] transition last:border-b-0 odd:bg-slate-50/40 hover:bg-emerald-500/[0.04] dark:odd:bg-white/[0.015] dark:hover:bg-white/[0.04]"
                        >
                          <td className="tabular-nums whitespace-nowrap px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
                            {formatShortDate(tx.date, lang)}
                          </td>

                          <td className="px-3.5 py-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2.5">
                                {contact ? (
                                  <ContactAvatar name={contact.name} kind={contact.kind} size="sm" />
                                ) : (
                                  <span
                                    aria-hidden="true"
                                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white"
                                    style={{
                                      backgroundColor: isTransfer
                                        ? "#4F46E5"
                                        : category?.color || (isPositive ? "#059669" : "#E11D48"),
                                    }}
                                  >
                                    {isTransfer ? (
                                      <ArrowLeftRight className="h-3.5 w-3.5" />
                                    ) : (
                                      <CategoryIcon name={category?.icon} className="h-3.5 w-3.5" />
                                    )}
                                  </span>
                                )}
                                <div className="min-w-0">
                                  <p className="line-clamp-2 text-sm font-bold leading-snug">
                                    <BiDiSafeText text={tx.title} />
                                  </p>
                                  {tx.notes && (
                                    <p className="truncate text-[11px] text-[var(--text-secondary)]">
                                      <BiDiSafeText text={tx.notes} />
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100"
                              >
                                <button
                                  type="button"
                                  onClick={() => onEditTx(tx)}
                                  aria-label={`${t.common.edit}: ${tx.title}`}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-[var(--bg-muted)] hover:text-emerald-600 dark:text-slate-300 dark:hover:text-emerald-400"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteTx(tx.id)}
                                  aria-label={`${t.common.delete}: ${tx.title}`}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-rose-500/15 hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </td>

                          <td className="px-3.5 py-2.5 text-xs font-semibold text-[var(--text-secondary)]">
                            {getPartyOrCategoryLabel(tx)}
                          </td>

                          <td className="px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
                            {getWalletLabel(tx)}
                          </td>

                          <td className="whitespace-nowrap px-3.5 py-2.5 text-end">
                            <bdi
                              dir="ltr"
                              className={cn(
                                "tabular-nums inline-block text-sm font-bold [unicode-bidi:isolate]",
                                getAmountToneClass(tx)
                              )}
                            >
                              {formatAmountDisplay(tx)}
                            </bdi>
                            <p className="text-[10px] font-semibold text-[var(--text-secondary)]">
                              {t.tx[tx.type]}
                            </p>
                          </td>
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>

          {/* ================= MOBILE (<768px): جدول دفتر من عمودين بحدود دقيقة ================= */}
          <div className="md:hidden">
            {dayGroups.map((group) => (
              <div key={group.dateKey}>
                <div className="flex items-center justify-between gap-2 border-y border-[var(--border-subtle)] bg-[var(--bg-muted)]/55 px-3.5 py-2 first:border-t-0">
                  <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                    {group.label}
                  </span>
                  {renderDayNet(group.netByCurrency)}
                </div>

                <div className="divide-y divide-[var(--border-subtle)]">
                  {group.items.map((tx) => {
                    const contact = tx.contactId ? contactMap.get(tx.contactId) : undefined;
                    const category = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
                    const isPositive = tx.type === "income" || tx.type === "debt_received";
                    const isTransfer = tx.type === "transfer";

                    return (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => setSelectedTx(tx)}
                        className="flex min-h-[58px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-start transition odd:bg-slate-50/40 active:bg-emerald-500/8 dark:odd:bg-white/[0.015]"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          {contact ? (
                            <ContactAvatar name={contact.name} kind={contact.kind} size="sm" />
                          ) : (
                            <span
                              aria-hidden="true"
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white"
                              style={{
                                backgroundColor: isTransfer
                                  ? "#4F46E5"
                                  : category?.color || (isPositive ? "#059669" : "#E11D48"),
                              }}
                            >
                              {isTransfer ? (
                                <ArrowLeftRight className="h-3.5 w-3.5" />
                              ) : (
                                <CategoryIcon name={category?.icon} className="h-3.5 w-3.5" />
                              )}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="line-clamp-2 text-[13px] font-bold leading-snug text-[var(--text-primary)]">
                              <BiDiSafeText text={tx.title} />
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">
                              {getWalletLabel(tx)} · {getPartyOrCategoryLabel(tx)}
                            </p>
                          </div>
                        </div>

                        <div className="shrink-0 text-end">
                          <bdi
                            dir="ltr"
                            className={cn(
                              "tabular-nums block text-[13px] font-bold [unicode-bidi:isolate]",
                              getAmountToneClass(tx)
                            )}
                          >
                            {formatAmountDisplay(tx)}
                          </bdi>
                          <span className="text-[10px] font-semibold text-[var(--text-secondary)]">
                            {t.tx[tx.type]}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Transaction Detail Bottom Sheet (تعديل / تكرار / حذف) */}
      <ModalDialog
        open={Boolean(selectedTx)}
        onClose={() => setSelectedTx(null)}
        titleLabel={selectedTx?.title || (isAr ? "تفاصيل الحركة" : "Transaction Details")}
        maxWidthClass="max-w-md"
      >
        {selectedTx && (
          <div className="space-y-4 p-5">
            <div className="mx-auto h-1.5 w-12 rounded-full bg-[var(--border-subtle)] sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-block rounded-lg bg-[var(--bg-muted)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
                  {t.tx[selectedTx.type]}
                </span>
                <h3 className="mt-1.5 text-base font-bold">
                  <BiDiSafeText text={selectedTx.title} />
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                aria-label={t.common.close}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--bg-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-[var(--bg-muted)]/60 p-4 text-center">
              <bdi
                dir="ltr"
                className={cn(
                  "tabular-nums text-2xl font-bold [unicode-bidi:isolate]",
                  getAmountToneClass(selectedTx)
                )}
              >
                {formatAmountDisplay(selectedTx)}
              </bdi>
            </div>

            <div className="space-y-2 text-xs text-[var(--text-secondary)]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" />
                  {t.common.date}
                </span>
                <strong className="text-[var(--text-primary)]">
                  {formatShortDate(selectedTx.date, lang)}
                </strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5">
                  <WalletIcon className="h-3.5 w-3.5" />
                  {t.tx.wallet}
                </span>
                <strong className="text-[var(--text-primary)]">{getWalletLabel(selectedTx)}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span>{isAr ? "الفئة / الطرف" : "Category / Party"}</span>
                <strong className="text-[var(--text-primary)]">
                  {getPartyOrCategoryLabel(selectedTx)}
                </strong>
              </div>
              {selectedTx.dueDate && (
                <div className="flex items-center justify-between text-amber-600 dark:text-amber-400">
                  <span>{t.common.dueDate}</span>
                  <strong>{formatShortDate(selectedTx.dueDate, lang)}</strong>
                </div>
              )}
              {selectedTx.notes && (
                <div className="mt-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-3 text-xs leading-relaxed text-[var(--text-primary)]">
                  {selectedTx.isPrivateNote && (
                    <span className="mb-1 inline-flex items-center gap-1 text-[10px] font-bold text-amber-600">
                      <Lock className="h-3 w-3" />
                      {t.common.privateNote}
                    </span>
                  )}
                  <p>
                    <BiDiSafeText text={selectedTx.notes} />
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const tx = selectedTx;
                  setSelectedTx(null);
                  onEditTx(tx);
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>{t.common.edit}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const tx = selectedTx;
                  setSelectedTx(null);
                  onDuplicateTx(tx);
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3 text-xs font-bold hover:bg-[var(--bg-muted)]"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{isAr ? "تكرار" : "Repeat"}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = selectedTx.id;
                  setSelectedTx(null);
                  onDeleteTx(id);
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 text-xs font-bold text-rose-600 hover:bg-rose-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{t.common.delete}</span>
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </>
  );
}
