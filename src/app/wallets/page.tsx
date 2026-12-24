"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Banknote,
  Building,
  CreditCard,
  Pencil,
  Plus,
  Search,
  Trash2,
  Vault,
  Wallet as WalletIcon,
  X,
} from "lucide-react";
import { AppShell, type QuickAddTriggerOptions } from "@/components/layout/AppShell";
import { useKanz } from "@/context/KanzProvider";
import {
  calculateMonthlyBudgetProgress,
  calculateWalletBalance,
  formatMoney,
} from "@/lib/finance/ledger-engine";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { BiDiSafeText, CategoryIcon, CurrencyBadge } from "@/components/ui/CategoryIcon";
import { DateRangeFilter } from "@/components/ui/DateRangeFilter";
import { ModalDialog } from "@/components/ui/ModalDialog";
import {
  ALL_CURRENCY_CODES,
  CURRENCIES,
  type CurrencyCode,
  type WalletType,
} from "@/types/kanz";
import { cn, formatShortDate } from "@/lib/utils";

const WALLET_COLORS = [
  { hex: "#059669", labelAr: "أخضر زمردي", labelEn: "Emerald" },
  { hex: "#D97706", labelAr: "ذهبي", labelEn: "Gold" },
  { hex: "#2563EB", labelAr: "أزرق", labelEn: "Blue" },
  { hex: "#7C3AED", labelAr: "بنفسجي", labelEn: "Purple" },
  { hex: "#E11D48", labelAr: "مرجاني", labelEn: "Coral" },
  { hex: "#0F766E", labelAr: "فيروزي", labelEn: "Teal" },
];

export default function WalletsPage() {
  const {
    wallets,
    transactions,
    categories,
    budgets,
    settings,
    t,
    saveWallet,
    deleteWallet,
    saveBudget,
    deleteBudget,
    deleteTransaction,
    showToast,
  } = useKanz();

  const openQuickAddRef = useRef<((opts?: QuickAddTriggerOptions) => void) | null>(null);
  const isAr = settings.language === "ar";
  const lang = settings.language;
  const hidden = settings.privacyMode;

  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [wName, setWName] = useState("");
  const [wType, setWType] = useState<WalletType>("cash");
  const [wCurrency, setWCurrency] = useState<CurrencyCode>("IQD");
  const [wInitial, setWInitial] = useState("0");
  const [wColor, setWColor] = useState(WALLET_COLORS[0].hex);
  const [deletingWalletId, setDeletingWalletId] = useState<string | null>(null);

  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [bCategory, setBCategory] = useState("cat_food");
  const [bCurrency, setBCurrency] = useState<CurrencyCode>("IQD");
  const [bLimit, setBLimit] = useState("");

  const [search, setSearch] = useState("");
  const [filterWalletId, setFilterWalletId] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const currentMonth = new Date().toISOString().slice(0, 7);
  const budgetProgress = useMemo(
    () => calculateMonthlyBudgetProgress(budgets, transactions, currentMonth),
    [budgets, transactions, currentMonth]
  );

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const walletMap = useMemo(() => new Map(wallets.map((w) => [w.id, w])), [wallets]);

  const filteredTxs = useMemo(() => {
    return transactions.filter((tx) => {
      if (
        filterWalletId !== "all" &&
        tx.walletId !== filterWalletId &&
        tx.toWalletId !== filterWalletId
      ) {
        return false;
      }
      if (dateFrom && tx.date < dateFrom) return false;
      if (dateTo && tx.date > dateTo) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          tx.title.toLowerCase().includes(q) ||
          (tx.notes || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [transactions, filterWalletId, dateFrom, dateTo, search]);

  const handleCreateWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wName.trim()) return;
    await saveWallet({
      name: wName.trim(),
      type: wType,
      currency: wCurrency,
      initialBalance: Number(wInitial) || 0,
      color: wColor,
      icon: wType,
    });
    setWName("");
    setWInitial("0");
    setWalletModalOpen(false);
    showToast(isAr ? "تم إنشاء المحفظة بنجاح" : "Wallet created");
  };

  const handleCreateBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const lim = Number(bLimit);
    if (!lim || lim <= 0) return;
    await saveBudget({
      categoryId: bCategory,
      currency: bCurrency,
      monthlyLimit: lim,
    });
    setBLimit("");
    setBudgetModalOpen(false);
    showToast(isAr ? "تم حفظ الميزانية" : "Budget saved");
  };

  const getWalletIcon = (type: WalletType) => {
    switch (type) {
      case "bank":
        return Building;
      case "digital":
        return CreditCard;
      case "vault":
        return Vault;
      default:
        return Banknote;
    }
  };

  return (
    <AppShell onOpenQuickAddRef={openQuickAddRef}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold sm:text-2xl">{t.wallets.title}</h1>
          <button
            type="button"
            onClick={() => setWalletModalOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            <span>{t.wallets.newWallet}</span>
          </button>
        </div>

        {/* Wallets Grid */}
        <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {wallets.map((w) => {
            const Icon = getWalletIcon(w.type);
            const balance = calculateWalletBalance(w, transactions);
            return (
              <div
                key={w.id}
                className="kanz-card relative overflow-hidden rounded-3xl p-5 transition hover:-translate-y-0.5 hover:border-emerald-500/40"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -end-8 -top-8 h-28 w-28 rounded-full opacity-18 blur-2xl"
                  style={{ backgroundColor: w.color }}
                />
                <div className="flex items-start justify-between gap-2">
                  <div
                    aria-hidden="true"
                    className="flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-sm"
                    style={{ backgroundColor: w.color }}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CurrencyBadge code={w.currency} />
                    {wallets.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setDeletingWalletId(w.id)}
                        className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-rose-500/10 hover:text-rose-500"
                        aria-label={`${t.common.delete}: ${w.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                <h3 className="mt-4 text-sm font-bold">{w.name}</h3>
                <p className="text-xs text-[var(--text-secondary)]">{t.wallets.types[w.type]}</p>

                <p className="tabular-nums mt-3 text-2xl font-bold tracking-tight" dir="ltr">
                  {formatMoney(balance, w.currency, { hidden, language: lang })}
                </p>
              </div>
            );
          })}
        </section>

        {/* Monthly Budgets */}
        <section className="kanz-card rounded-3xl p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-base font-bold">{t.wallets.budgetsTitle}</h2>
            <button
              type="button"
              onClick={() => setBudgetModalOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-bold hover:bg-[var(--bg-muted)]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t.wallets.addBudget}</span>
            </button>
          </div>

          {budgetProgress.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">{t.common.noData}</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {budgetProgress.map(({ budget, spent, percent, isWarning, isExceeded }) => {
                const cat = categoryMap.get(budget.categoryId);
                return (
                  <div
                    key={budget.id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="flex h-8 w-8 items-center justify-center rounded-xl text-white"
                          style={{ backgroundColor: cat?.color || "#059669" }}
                        >
                          <CategoryIcon name={cat?.icon} className="h-4 w-4" />
                        </span>
                        <span className="text-sm font-bold">
                          {isAr ? cat?.nameAr : cat?.nameEn}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            "tabular-nums rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                            isExceeded
                              ? "bg-rose-500/15 text-rose-600"
                              : isWarning
                                ? "bg-amber-500/15 text-amber-600"
                                : "bg-emerald-500/15 text-emerald-600"
                          )}
                        >
                          {hidden ? "••%" : `${percent}%`}
                        </span>
                        <button
                          type="button"
                          onClick={() => void deleteBudget(budget.id)}
                          aria-label={`${t.common.delete}: ${isAr ? cat?.nameAr : cat?.nameEn}`}
                          className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-rose-500/10 hover:text-rose-500"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[var(--border-subtle)]">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all",
                          isExceeded ? "bg-rose-500" : isWarning ? "bg-amber-500" : "bg-emerald-500"
                        )}
                        style={{ width: hidden ? "0%" : `${Math.min(100, percent)}%` }}
                      />
                    </div>

                    <div className="mt-2 flex justify-between text-xs text-[var(--text-secondary)]">
                      <span dir="ltr" className="tabular-nums">
                        {formatMoney(spent, budget.currency, { hidden, language: lang })} /{" "}
                        {formatMoney(budget.monthlyLimit, budget.currency, { hidden, language: lang })}
                      </span>
                      {!hidden && isExceeded && (
                        <span className="font-bold text-rose-500">{t.wallets.exceeded}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Transactions Log + Date Range Filter */}
        <section className="kanz-card rounded-3xl p-5">
          <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-bold">
              {t.wallets.transactionsLog} ({filteredTxs.length})
            </h2>
            <div className="flex flex-wrap gap-2">
              <div className="relative flex-1 sm:w-52">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input
                  type="text"
                  aria-label={t.common.search}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t.common.search}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 py-2 pe-3 ps-9 text-xs outline-none focus:border-emerald-500"
                />
              </div>
              <select
                aria-label={t.wallets.filterByWallet}
                value={filterWalletId}
                onChange={(e) => setFilterWalletId(e.target.value)}
                className="min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3 py-2 text-xs font-semibold outline-none"
              >
                <option value="all">{t.wallets.filterByWallet}</option>
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mb-4">
            <DateRangeFilter
              dateFrom={dateFrom}
              dateTo={dateTo}
              onChange={({ from, to }) => {
                setDateFrom(from);
                setDateTo(to);
              }}
              language={lang}
            />
          </div>

          {filteredTxs.length === 0 ? (
            <div className="py-10 text-center text-sm text-[var(--text-secondary)]">
              <WalletIcon className="mx-auto mb-2 h-8 w-8 opacity-40" />
              {t.common.noData}
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {filteredTxs.map((tx) => {
                const wallet = tx.walletId ? walletMap.get(tx.walletId) : undefined;
                const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
                const isPositive = tx.type === "income" || tx.type === "debt_received";
                return (
                  <div key={tx.id} className="group flex items-center justify-between gap-2 py-2.5">
                    <button
                      type="button"
                      onClick={() => openQuickAddRef.current?.({ editTx: tx })}
                      aria-label={`${tx.title} — ${t.tx[tx.type]}`}
                      className="flex min-h-[46px] min-w-0 flex-1 items-center gap-3 text-start"
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                        style={{
                          backgroundColor: cat?.color || (isPositive ? "#059669" : "#E11D48"),
                        }}
                      >
                        <CategoryIcon name={cat?.icon} className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold">
                          <BiDiSafeText text={tx.title} />
                        </p>
                        <p className="truncate text-xs text-[var(--text-secondary)]">
                          {formatShortDate(tx.date, lang)} • {t.tx[tx.type]}
                          {wallet ? ` • ${wallet.name}` : ""}
                        </p>
                      </div>
                    </button>
                    <div className="flex shrink-0 items-center gap-1">
                      <span
                        dir="ltr"
                        className={cn(
                          "tabular-nums inline-block text-sm font-bold [unicode-bidi:isolate]",
                          tx.type === "transfer"
                            ? "text-indigo-500"
                            : isPositive
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                        )}
                      >
                        {hidden
                          ? "••••••"
                          : `${tx.type === "transfer" ? "" : isPositive ? "+" : "-"}${formatMoney(tx.amount, tx.currency, { language: lang })}`}
                      </span>
                      <div className="hidden items-center gap-0.5 transition lg:flex lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={() => openQuickAddRef.current?.({ editTx: tx })}
                          aria-label={`${t.common.edit}: ${tx.title}`}
                          className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 hover:bg-[var(--bg-muted)] hover:text-emerald-600 dark:text-slate-300 dark:hover:text-emerald-400"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteTransaction(tx.id)}
                          aria-label={`${t.common.delete}: ${tx.title}`}
                          className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 hover:bg-rose-500/15 hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Add Wallet Modal (z-60 via ModalDialog — لا يختفي خلف الشريط السفلي أبداً) */}
      <ModalDialog
        open={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
        titleLabel={t.wallets.newWallet}
      >
        <div className="kanz-scroll overflow-y-auto p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold">{t.wallets.newWallet}</h2>
            <button
              type="button"
              onClick={() => setWalletModalOpen(false)}
              aria-label={t.common.close}
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-muted)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <form onSubmit={handleCreateWallet} className="space-y-3.5">
            <div>
              <label htmlFor="w-name" className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                {t.wallets.walletName}
              </label>
              <input
                id="w-name"
                type="text"
                required
                value={wName}
                onChange={(e) => setWName(e.target.value)}
                placeholder={isAr ? "مثال: زين كاش / مصرف الرافدين" : "e.g. Bank Card"}
                className="min-h-[44px] w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="w-type" className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {t.wallets.walletType}
                </label>
                <select
                  id="w-type"
                  value={wType}
                  onChange={(e) => setWType(e.target.value as WalletType)}
                  className="min-h-[44px] w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3 py-2.5 text-sm outline-none"
                >
                  <option value="cash">{t.wallets.types.cash}</option>
                  <option value="bank">{t.wallets.types.bank}</option>
                  <option value="digital">{t.wallets.types.digital}</option>
                  <option value="vault">{t.wallets.types.vault}</option>
                </select>
              </div>

              <div>
                <label htmlFor="w-curr" className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {t.common.currency}
                </label>
                <select
                  id="w-curr"
                  value={wCurrency}
                  onChange={(e) => setWCurrency(e.target.value as CurrencyCode)}
                  className="min-h-[44px] w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3 py-2.5 text-sm outline-none"
                >
                  {ALL_CURRENCY_CODES.map((c) => (
                    <option key={c} value={c}>
                      {c} — {isAr ? CURRENCIES[c].nameAr : CURRENCIES[c].nameEn}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="w-init" className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                {t.wallets.initialBalance}
              </label>
              <input
                id="w-init"
                type="number"
                step="any"
                dir="ltr"
                value={wInitial}
                onChange={(e) => setWInitial(e.target.value)}
                className="tabular-nums min-h-[44px] w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm font-bold outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-2.5 py-1" role="radiogroup" aria-label={isAr ? "لون المحفظة" : "Wallet color"}>
              {WALLET_COLORS.map((col) => (
                <button
                  key={col.hex}
                  type="button"
                  role="radio"
                  aria-checked={wColor === col.hex}
                  aria-label={isAr ? col.labelAr : col.labelEn}
                  onClick={() => setWColor(col.hex)}
                  className={cn(
                    "h-10 w-10 rounded-full transition",
                    wColor === col.hex && "ring-2 ring-emerald-500 ring-offset-2 ring-offset-[var(--bg-card)]"
                  )}
                  style={{ backgroundColor: col.hex }}
                />
              ))}
            </div>

            <button
              type="submit"
              className="min-h-[48px] w-full rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white hover:bg-emerald-700"
            >
              {t.common.save}
            </button>
          </form>
        </div>
      </ModalDialog>

      {/* Add Budget Modal */}
      <ModalDialog
        open={budgetModalOpen}
        onClose={() => setBudgetModalOpen(false)}
        titleLabel={t.wallets.addBudget}
      >
        <div className="kanz-scroll overflow-y-auto p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold">{t.wallets.addBudget}</h2>
            <button
              type="button"
              onClick={() => setBudgetModalOpen(false)}
              aria-label={t.common.close}
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-muted)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <form onSubmit={handleCreateBudget} className="space-y-3.5">
            <div>
              <label htmlFor="b-cat" className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                {t.tx.category}
              </label>
              <select
                id="b-cat"
                value={bCategory}
                onChange={(e) => setBCategory(e.target.value)}
                className="min-h-[44px] w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3 py-2.5 text-sm outline-none"
              >
                {categories
                  .filter((c) => c.type === "expense")
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {isAr ? c.nameAr : c.nameEn}
                    </option>
                  ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="b-limit" className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {t.wallets.monthlyLimit}
                </label>
                <input
                  id="b-limit"
                  type="number"
                  required
                  dir="ltr"
                  value={bLimit}
                  onChange={(e) => setBLimit(e.target.value)}
                  placeholder="250000"
                  className="tabular-nums min-h-[44px] w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3 py-2.5 text-sm font-bold outline-none"
                />
              </div>
              <div>
                <label htmlFor="b-curr" className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {t.common.currency}
                </label>
                <select
                  id="b-curr"
                  value={bCurrency}
                  onChange={(e) => setBCurrency(e.target.value as CurrencyCode)}
                  className="min-h-[44px] w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3 py-2.5 text-sm outline-none"
                >
                  {ALL_CURRENCY_CODES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button
              type="submit"
              className="min-h-[48px] w-full rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white hover:bg-emerald-700"
            >
              {t.common.save}
            </button>
          </form>
        </div>
      </ModalDialog>

      <ConfirmSheet
        open={Boolean(deletingWalletId)}
        title={isAr ? "حذف هذه المحفظة؟" : "Delete this wallet?"}
        description={
          isAr
            ? "لن تُحذف الحركات التاريخية لكنها لن تعود مرتبطة بهذه المحفظة."
            : "Past transactions will remain in history, unlinked from this wallet."
        }
        confirmLabel={t.common.delete}
        cancelLabel={t.common.cancel}
        onCancel={() => setDeletingWalletId(null)}
        onConfirm={async () => {
          if (deletingWalletId) {
            await deleteWallet(deletingWalletId);
          }
          setDeletingWalletId(null);
        }}
      />
    </AppShell>
  );
}
