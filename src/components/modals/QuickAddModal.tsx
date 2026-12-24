"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Calculator, Lock, X } from "lucide-react";
import { useKanz } from "@/context/KanzProvider";
import {
  ALL_CURRENCY_CODES,
  CURRENCIES,
  type CurrencyCode,
  type TransactionType,
} from "@/types/kanz";
import { convertCurrency, formatMoney } from "@/lib/finance/ledger-engine";
import { cn, evaluateSafeMath, todayIsoDate } from "@/lib/utils";

interface QuickAddModalProps {
  open: boolean;
  initialType?: TransactionType;
  initialContactId?: string;
  onClose: () => void;
}

export function QuickAddModal({
  open,
  initialType = "expense",
  initialContactId,
  onClose,
}: QuickAddModalProps) {
  const { wallets, contacts, categories, settings, t, saveTransaction, showToast } = useKanz();

  const [type, setType] = useState<TransactionType>(initialType);
  const [amountExpr, setAmountExpr] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>(settings.baseCurrency || "IQD");
  const [walletId, setWalletId] = useState<string>("");
  const [toWalletId, setToWalletId] = useState<string>("");
  const [toAmount, setToAmount] = useState<string>("");
  const [contactId, setContactId] = useState<string>(initialContactId || "");
  const [categoryId, setCategoryId] = useState<string>("");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [isPrivateNote, setIsPrivateNote] = useState(false);
  const [date, setDate] = useState(todayIsoDate());
  const [dueDate, setDueDate] = useState("");
  const [saving, setSaving] = useState(false);

  const activeWallets = useMemo(() => wallets.filter((w) => !w.isArchived), [wallets]);

  useEffect(() => {
    if (!open) return;
    setType(initialType);
    setAmountExpr("");
    setTitle("");
    setNotes("");
    setIsPrivateNote(false);
    setDate(todayIsoDate());
    setDueDate("");
    setContactId(initialContactId || contacts[0]?.id || "");

    const defaultWallet = activeWallets[0];
    if (initialType === "debt_given" || initialType === "debt_received") {
      // في الديون: ربط المحفظة اختياري (يمكن تسجيل دين آجل بدون تأثير على الكاش)
      setWalletId("");
      const chosenContact = contacts.find((c) => c.id === initialContactId) || contacts[0];
      setCurrency(chosenContact?.defaultCurrency || settings.baseCurrency || "IQD");
    } else {
      setWalletId(defaultWallet?.id || "");
      setCurrency(defaultWallet?.currency || settings.baseCurrency || "IQD");
    }
    setToWalletId(activeWallets[1]?.id || "");
    setToAmount("");
  }, [open, initialType, initialContactId, activeWallets, contacts, settings.baseCurrency]);

  const filteredCategories = useMemo(() => {
    const catType = type === "income" ? "income" : "expense";
    return categories.filter((c) => c.type === catType);
  }, [categories, type]);

  useEffect(() => {
    if (filteredCategories.length > 0 && !filteredCategories.some((c) => c.id === categoryId)) {
      setCategoryId(filteredCategories[0].id);
    }
  }, [filteredCategories, categoryId]);

  const evaluatedAmount = useMemo(() => evaluateSafeMath(amountExpr), [amountExpr]);

  // حساب المبلغ المحوّل تلقائياً عند التحويل بين محفظتين بعملتين مختلفتين
  useEffect(() => {
    if (type !== "transfer" || !evaluatedAmount) return;
    const fromW = activeWallets.find((w) => w.id === walletId);
    const toW = activeWallets.find((w) => w.id === toWalletId);
    if (!fromW || !toW) return;
    if (fromW.currency === toW.currency) {
      setToAmount(String(evaluatedAmount));
    } else {
      const converted = convertCurrency(
        evaluatedAmount,
        fromW.currency,
        toW.currency,
        settings.usdToIqdRate,
        settings.exchangeRatesToUsd
      );
      setToAmount(String(Math.round(converted * 100) / 100));
    }
  }, [type, evaluatedAmount, walletId, toWalletId, activeWallets, settings.usdToIqdRate, settings.exchangeRatesToUsd]);

  if (!open) return null;

  const isDebt = type === "debt_given" || type === "debt_received";
  const isTransfer = type === "transfer";

  const handleWalletChange = (newWalletId: string) => {
    setWalletId(newWalletId);
    const w = activeWallets.find((item) => item.id === newWalletId);
    if (w) setCurrency(w.currency);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evaluatedAmount || evaluatedAmount <= 0) {
      showToast(settings.language === "ar" ? "يرجى إدخال مبلغ صحيح" : "Please enter a valid amount");
      return;
    }
    if (isDebt && !contactId) {
      showToast(
        settings.language === "ar"
          ? "أضف شخصاً أو شركة في صفحة الديون أولاً"
          : "Add a contact or company in Debts first"
      );
      return;
    }
    if (isTransfer && (!walletId || !toWalletId || walletId === toWalletId)) {
      showToast(
        settings.language === "ar"
          ? "اختر محفظتين مختلفتين للتحويل"
          : "Select two different wallets for transfer"
      );
      return;
    }

    setSaving(true);
    try {
      const toW = activeWallets.find((w) => w.id === toWalletId);
      const selectedCat = categories.find((c) => c.id === categoryId);
      const selectedContact = contacts.find((c) => c.id === contactId);

      const fallbackTitle =
        title.trim() ||
        (isDebt
          ? type === "debt_given"
            ? `${t.debts.gaveBtn} — ${selectedContact?.name || ""}`
            : `${t.debts.receivedBtn} — ${selectedContact?.name || ""}`
          : isTransfer
            ? t.tx.transfer
            : settings.language === "ar"
              ? selectedCat?.nameAr || t.tx[type]
              : selectedCat?.nameEn || t.tx[type]);

      await saveTransaction({
        type,
        amount: evaluatedAmount,
        currency,
        walletId: walletId || undefined,
        toWalletId: isTransfer ? toWalletId : undefined,
        toAmount: isTransfer ? Number(toAmount) || evaluatedAmount : undefined,
        toCurrency: isTransfer ? toW?.currency : undefined,
        contactId: isDebt ? contactId : undefined,
        categoryId: !isDebt && !isTransfer ? categoryId : undefined,
        title: fallbackTitle,
        notes: notes.trim() || undefined,
        isPrivateNote: isDebt ? isPrivateNote : false,
        date,
        dueDate: isDebt && dueDate ? dueDate : undefined,
      });

      showToast(settings.language === "ar" ? "تم حفظ الحركة وتشفيرها بنجاح" : "Transaction saved & encrypted");
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const tabs: Array<{ id: TransactionType; label: string; activeClass: string }> = [
    { id: "expense", label: t.tx.expense, activeClass: "bg-rose-500 text-white" },
    { id: "income", label: t.tx.income, activeClass: "bg-emerald-600 text-white" },
    { id: "debt_given", label: t.debts.gaveBtn, activeClass: "bg-amber-600 text-white" },
    { id: "debt_received", label: t.debts.receivedBtn, activeClass: "bg-teal-600 text-white" },
    { id: "transfer", label: t.tx.transfer, activeClass: "bg-indigo-600 text-white" },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">{t.tx.quickAddTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Transaction Type Pills */}
        <div className="mb-4 flex flex-wrap gap-1.5">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setType(tab.id)}
              className={cn(
                "rounded-xl px-3 py-1.5 text-xs font-semibold transition",
                type === tab.id
                  ? tab.activeClass
                  : "bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Amount & Currency with Math Calculator */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-2">
              <label className="mb-1 flex items-center justify-between text-xs font-medium text-[var(--text-secondary)]">
                <span>{t.common.amount}</span>
                <span className="inline-flex items-center gap-1 text-[10px]">
                  <Calculator className="h-3 w-3" />
                  + - × ÷
                </span>
              </label>
              <input
                type="text"
                inputMode="decimal"
                dir="ltr"
                value={amountExpr}
                onChange={(e) => setAmountExpr(e.target.value)}
                placeholder="25000"
                className="tabular-nums w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-3 text-lg font-bold outline-none focus:border-emerald-500"
                required
              />
              {evaluatedAmount !== null && amountExpr.match(/[+\-*/×÷]/) && (
                <p className="mt-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  = {formatMoney(evaluatedAmount, currency)}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                {t.common.currency}
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3 py-3 text-sm font-semibold outline-none focus:border-emerald-500"
              >
                {ALL_CURRENCY_CODES.map((code) => (
                  <option key={code} value={code}>
                    {CURRENCIES[code].flag} {code}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Contact selector for Debt */}
          {isDebt && (
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                {t.tx.contact}
              </label>
              <select
                value={contactId}
                onChange={(e) => setContactId(e.target.value)}
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                required
              >
                <option value="">
                  {settings.language === "ar" ? "-- اختر فرداً أو شركة --" : "-- Select contact --"}
                </option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.kind === "company" ? "🏢 " : "👤 "}
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Wallet Selection */}
          <div className={cn("grid gap-2.5", isTransfer ? "grid-cols-2" : "grid-cols-1")}>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                {isTransfer ? t.tx.fromWallet : isDebt ? t.debts.linkToWallet : t.tx.wallet}
              </label>
              <select
                value={walletId}
                onChange={(e) => handleWalletChange(e.target.value)}
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                required={!isDebt}
              >
                {isDebt && <option value="">{t.debts.noWalletLink}</option>}
                {activeWallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.currency})
                  </option>
                ))}
              </select>
            </div>

            {isTransfer && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  {t.tx.toWallet}
                </label>
                <select
                  value={toWalletId}
                  onChange={(e) => setToWalletId(e.target.value)}
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                  required
                >
                  {activeWallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.currency})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {isTransfer && (
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                {t.tx.receivedAmount}
              </label>
              <input
                type="number"
                step="any"
                dir="ltr"
                value={toAmount}
                onChange={(e) => setToAmount(e.target.value)}
                className="tabular-nums w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-emerald-500"
              />
            </div>
          )}

          {/* Category for Expense / Income */}
          {!isDebt && !isTransfer && (
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                {t.tx.category}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {filteredCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={cn(
                      "rounded-xl border px-3 py-1.5 text-xs font-medium transition",
                      categoryId === cat.id
                        ? "border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                        : "border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 text-[var(--text-secondary)]"
                    )}
                  >
                    {settings.language === "ar" ? cat.nameAr : cat.nameEn}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Title & Dates */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                {t.common.title}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  isDebt
                    ? settings.language === "ar"
                      ? "مثال: دفعة بضاعة / سلفة"
                      : "e.g. Invoice payment"
                    : settings.language === "ar"
                      ? "مثال: فاتورة كهرباء / مبيعات"
                      : "e.g. Groceries / Sales"
                }
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                {t.common.date}
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {isDebt && (
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                {t.common.dueDate} ({t.common.optional})
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              {t.common.notes} ({t.common.optional})
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
            />
            {isDebt && (
              <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={isPrivateNote}
                  onChange={(e) => setIsPrivateNote(e.target.checked)}
                  className="rounded accent-emerald-600"
                />
                <Lock className="h-3.5 w-3.5" />
                <span>{t.common.privateNote}</span>
              </label>
            )}
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-2xl border border-[var(--border-subtle)] py-3 text-sm font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--bg-muted)]"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-[2] rounded-2xl bg-emerald-600 py-3 text-sm font-semibold text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? "..." : t.common.save}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
