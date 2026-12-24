"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Building2, Calculator, Lock, Plus, User, X } from "lucide-react";
import { useKanz } from "@/context/KanzProvider";
import {
  ALL_CURRENCY_CODES,
  CURRENCIES,
  type ContactKind,
  type CurrencyCode,
  type TransactionType,
} from "@/types/kanz";
import { convertCurrency, formatMoney } from "@/lib/finance/ledger-engine";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { cn, evaluateSafeMath, todayIsoDate } from "@/lib/utils";
import type { QuickAddTriggerOptions } from "@/components/layout/AppShell";

interface QuickAddModalProps {
  open: boolean;
  options?: QuickAddTriggerOptions;
  onClose: () => void;
}

const PRESETS_IQD = [5_000, 10_000, 25_000, 50_000, 100_000];
const PRESETS_USD = [10, 25, 50, 100, 500];

export function QuickAddModal({ open, options, onClose }: QuickAddModalProps) {
  const {
    wallets,
    contacts,
    categories,
    settings,
    t,
    saveTransaction,
    saveContact,
    showToast,
  } = useKanz();

  const isAr = settings.language === "ar";
  const editTx = options?.editTx;

  const [type, setType] = useState<TransactionType>("expense");
  const [amountExpr, setAmountExpr] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>("IQD");
  const [walletId, setWalletId] = useState<string>("");
  const [toWalletId, setToWalletId] = useState<string>("");
  const [toAmount, setToAmount] = useState<string>("");
  const [contactId, setContactId] = useState<string>("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [isPrivateNote, setIsPrivateNote] = useState(false);
  const [date, setDate] = useState(todayIsoDate());
  const [dueDate, setDueDate] = useState("");
  const [saving, setSaving] = useState(false);

  // إضافة جهة اتصال جديدة بشكل فوري داخل النافذة بدون مغادرتها
  const [inlineContactOpen, setInlineContactOpen] = useState(false);
  const [newContactName, setNewContactName] = useState("");
  const [newContactKind, setNewContactKind] = useState<ContactKind>("individual");

  const activeWallets = useMemo(() => wallets.filter((w) => !w.isArchived), [wallets]);

  useEffect(() => {
    if (!open) return;
    setInlineContactOpen(false);
    setNewContactName("");

    if (editTx) {
      setType(editTx.type);
      setAmountExpr(String(editTx.amount));
      setCurrency(editTx.currency);
      setWalletId(editTx.walletId || "");
      setToWalletId(editTx.toWalletId || "");
      setToAmount(editTx.toAmount ? String(editTx.toAmount) : "");
      setContactId(editTx.contactId || "");
      setCategoryId(editTx.categoryId || "");
      setTitle(editTx.title);
      setNotes(editTx.notes || "");
      setIsPrivateNote(Boolean(editTx.isPrivateNote));
      setDate(editTx.date);
      setDueDate(editTx.dueDate || "");
      return;
    }

    const initialType = options?.type || "expense";
    setType(initialType);
    setAmountExpr(options?.amount ? String(options.amount) : "");
    setTitle(options?.title || "");
    setNotes("");
    setIsPrivateNote(false);
    setDate(todayIsoDate());
    setDueDate("");
    setContactId(options?.contactId || contacts[0]?.id || "");

    const defaultWallet = activeWallets[0];
    if (initialType === "debt_given" || initialType === "debt_received") {
      setWalletId("");
      const chosenContact = contacts.find((c) => c.id === options?.contactId) || contacts[0];
      setCurrency(options?.currency || chosenContact?.defaultCurrency || settings.baseCurrency || "IQD");
    } else {
      setWalletId(defaultWallet?.id || "");
      setCurrency(options?.currency || defaultWallet?.currency || settings.baseCurrency || "IQD");
    }
    setToWalletId(activeWallets[1]?.id || "");
    setToAmount("");
  }, [open, editTx, options, activeWallets, contacts, settings.baseCurrency]);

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
  }, [
    type,
    evaluatedAmount,
    walletId,
    toWalletId,
    activeWallets,
    settings.usdToIqdRate,
    settings.exchangeRatesToUsd,
  ]);

  if (!open) return null;

  const isDebt = type === "debt_given" || type === "debt_received";
  const isTransfer = type === "transfer";
  const presets = currency === "USD" ? PRESETS_USD : PRESETS_IQD;

  const handleWalletChange = (newWalletId: string) => {
    setWalletId(newWalletId);
    const w = activeWallets.find((item) => item.id === newWalletId);
    if (w) setCurrency(w.currency);
  };

  const handleQuickCreateContact = async () => {
    if (!newContactName.trim()) return;
    const created = await saveContact({
      name: newContactName.trim(),
      kind: newContactKind,
      defaultCurrency: currency,
    });
    setContactId(created.id);
    setNewContactName("");
    setInlineContactOpen(false);
    showToast(isAr ? `تمت إضافة ${created.name}` : `Added ${created.name}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evaluatedAmount || evaluatedAmount <= 0) {
      showToast(isAr ? "يرجى إدخال مبلغ صحيح" : "Please enter a valid amount");
      return;
    }
    if (isDebt && !contactId) {
      showToast(
        isAr ? "اختر شخصاً أو شركة (أو أضف واحداً من الزر +)" : "Select or add a person/company"
      );
      return;
    }
    if (isTransfer && (!walletId || !toWalletId || walletId === toWalletId)) {
      showToast(isAr ? "اختر محفظتين مختلفتين للتحويل" : "Select two different wallets");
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
            : isAr
              ? selectedCat?.nameAr || t.tx[type]
              : selectedCat?.nameEn || t.tx[type]);

      await saveTransaction({
        id: editTx?.id,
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

      showToast(
        editTx
          ? isAr
            ? "تم تحديث الحركة بنجاح"
            : "Transaction updated"
          : isAr
            ? "تم حفظ الحركة وتشفيرها بنجاح"
            : "Transaction saved & encrypted"
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const tabs: Array<{ id: TransactionType; label: string; activeClass: string }> = [
    { id: "expense", label: t.tx.expense, activeClass: "bg-rose-500 text-white shadow-sm shadow-rose-500/30" },
    { id: "income", label: t.tx.income, activeClass: "bg-emerald-600 text-white shadow-sm shadow-emerald-600/30" },
    { id: "debt_given", label: t.debts.gaveBtn, activeClass: "bg-amber-600 text-white shadow-sm shadow-amber-600/30" },
    { id: "debt_received", label: t.debts.receivedBtn, activeClass: "bg-teal-600 text-white shadow-sm shadow-teal-600/30" },
    { id: "transfer", label: t.tx.transfer, activeClass: "bg-indigo-600 text-white shadow-sm shadow-indigo-600/30" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-kanz-sheet kanz-card max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[2rem] p-5 sm:rounded-[2rem]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag Handle (Mobile) */}
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-[var(--border-subtle)] sm:hidden" />

        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold">
            {editTx ? (isAr ? "تعديل الحركة المالية" : "Edit Transaction") : t.tx.quickAddTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Transaction Type Pills */}
        <div className="no-scrollbar mb-4 flex gap-1.5 overflow-x-auto pb-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setType(tab.id)}
              className={cn(
                "shrink-0 rounded-2xl px-3.5 py-2 text-xs font-bold transition active:scale-95",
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
          {/* Oversized Live Amount Card */}
          <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/55 p-4">
            <div className="mb-2 flex items-center justify-between">
              <label
                htmlFor="kanz-amount-input"
                className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]"
              >
                <Calculator className="h-3.5 w-3.5 text-emerald-500" />
                <span>{t.common.amount} (+ - × ÷)</span>
              </label>

              <select
                id="kanz-currency-select"
                aria-label={t.common.currency}
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-bold outline-none"
              >
                {ALL_CURRENCY_CODES.map((code) => (
                  <option key={code} value={code}>
                    {CURRENCIES[code].flag} {code}
                  </option>
                ))}
              </select>
            </div>

            <input
              id="kanz-amount-input"
              type="text"
              inputMode="decimal"
              dir="ltr"
              value={amountExpr}
              onChange={(e) => setAmountExpr(e.target.value)}
              placeholder="0"
              className="tabular-nums w-full bg-transparent text-center text-3xl font-bold tracking-tight outline-none placeholder:opacity-30"
              required
            />

            {evaluatedAmount !== null && evaluatedAmount > 0 && (
              <p className="tabular-nums mt-1 text-center text-xs font-bold text-emerald-600 dark:text-emerald-400" dir="ltr">
                = {formatMoney(evaluatedAmount, currency)}
              </p>
            )}

            {/* Quick Tap Amount Presets */}
            <div className="no-scrollbar mt-3 flex justify-center gap-1.5 overflow-x-auto">
              {presets.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setAmountExpr(String(val))}
                  className="tabular-nums shrink-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-secondary)] transition hover:border-emerald-500 hover:text-emerald-600"
                  dir="ltr"
                >
                  {val.toLocaleString("en-US")}
                </button>
              ))}
            </div>
          </div>

          {/* Contact selector for Debt + Inline Quick Add */}
          {isDebt && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="kanz-contact-select" className="text-xs font-semibold text-[var(--text-secondary)]">
                  {t.tx.contact}
                </label>
                <button
                  type="button"
                  onClick={() => setInlineContactOpen((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{isAr ? "إضافة سريع" : "Quick Add"}</span>
                </button>
              </div>

              {inlineContactOpen ? (
                <div className="space-y-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-3">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setNewContactKind("individual")}
                      className={cn(
                        "flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold",
                        newContactKind === "individual"
                          ? "bg-emerald-600 text-white"
                          : "bg-[var(--bg-card)] text-[var(--text-secondary)]"
                      )}
                    >
                      <User className="h-3.5 w-3.5" />
                      {t.debts.individual}
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewContactKind("company")}
                      className={cn(
                        "flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold",
                        newContactKind === "company"
                          ? "bg-amber-600 text-white"
                          : "bg-[var(--bg-card)] text-[var(--text-secondary)]"
                      )}
                    >
                      <Building2 className="h-3.5 w-3.5" />
                      {t.debts.company}
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newContactName}
                      onChange={(e) => setNewContactName(e.target.value)}
                      placeholder={t.debts.namePlaceholder}
                      className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => void handleQuickCreateContact()}
                      className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white"
                    >
                      {t.common.add}
                    </button>
                  </div>
                </div>
              ) : (
                <select
                  id="kanz-contact-select"
                  value={contactId}
                  onChange={(e) => setContactId(e.target.value)}
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-3 text-sm font-medium outline-none focus:border-emerald-500"
                  required
                >
                  <option value="">
                    {isAr ? "-- اختر فرداً أو شركة --" : "-- Select contact --"}
                  </option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.kind === "company" ? "🏢 " : "👤 "}
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* Category Visual Icon Grid */}
          {!isDebt && !isTransfer && (
            <div>
              <label className="mb-2 block text-xs font-semibold text-[var(--text-secondary)]">
                {t.tx.category}
              </label>
              <div className="grid grid-cols-4 gap-2">
                {filteredCategories.map((cat) => {
                  const selected = categoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryId(cat.id)}
                      className={cn(
                        "flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center transition active:scale-95",
                        selected
                          ? "border-emerald-500 bg-emerald-500/10"
                          : "border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 hover:bg-[var(--bg-muted)]"
                      )}
                    >
                      <span
                        className="flex h-8 w-8 items-center justify-center rounded-xl text-white"
                        style={{ backgroundColor: cat.color }}
                      >
                        <CategoryIcon name={cat.icon} className="h-4 w-4" />
                      </span>
                      <span className="line-clamp-1 text-[10px] font-bold">
                        {isAr ? cat.nameAr : cat.nameEn}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Wallet Selection */}
          <div className={cn("grid gap-2.5", isTransfer ? "grid-cols-2" : "grid-cols-1")}>
            <div>
              <label htmlFor="kanz-wallet-select" className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                {isTransfer ? t.tx.fromWallet : isDebt ? t.debts.linkToWallet : t.tx.wallet}
              </label>
              <select
                id="kanz-wallet-select"
                value={walletId}
                onChange={(e) => handleWalletChange(e.target.value)}
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm font-medium outline-none focus:border-emerald-500"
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
                <label htmlFor="kanz-to-wallet-select" className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {t.tx.toWallet}
                </label>
                <select
                  id="kanz-to-wallet-select"
                  value={toWalletId}
                  onChange={(e) => setToWalletId(e.target.value)}
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm font-medium outline-none focus:border-emerald-500"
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
              <label htmlFor="kanz-to-amount" className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                {t.tx.receivedAmount}
              </label>
              <input
                id="kanz-to-amount"
                type="number"
                step="any"
                dir="ltr"
                value={toAmount}
                onChange={(e) => setToAmount(e.target.value)}
                className="tabular-nums w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm font-bold outline-none focus:border-emerald-500"
              />
            </div>
          )}

          {/* Title & Date */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label htmlFor="kanz-title-input" className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                {t.common.title}
              </label>
              <input
                id="kanz-title-input"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  isDebt
                    ? isAr
                      ? "مثال: فاتورة بضاعة / سلفة"
                      : "e.g. Invoice payment"
                    : isAr
                      ? "مثال: سوبرماركت / راتب"
                      : "e.g. Groceries / Salary"
                }
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label htmlFor="kanz-date-input" className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                {t.common.date}
              </label>
              <input
                id="kanz-date-input"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {isDebt && (
            <div>
              <label htmlFor="kanz-due-input" className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                {t.common.dueDate} ({t.common.optional})
              </label>
              <input
                id="kanz-due-input"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
              />
            </div>
          )}

          <div>
            <label htmlFor="kanz-notes-input" className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
              {t.common.notes} ({t.common.optional})
            </label>
            <textarea
              id="kanz-notes-input"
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

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-2xl border border-[var(--border-subtle)] py-3.5 text-xs font-bold text-[var(--text-secondary)] transition hover:bg-[var(--bg-muted)]"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-[2] rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50"
            >
              {saving ? "..." : t.common.save}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
