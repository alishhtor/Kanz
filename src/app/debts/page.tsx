"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Link2,
  Plus,
  Search,
  User,
  Users,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useKanz } from "@/context/KanzProvider";
import {
  calculateContactBalances,
  calculateDebtSummary,
  formatMoney,
} from "@/lib/finance/ledger-engine";
import {
  ALL_CURRENCY_CODES,
  CURRENCIES,
  type ContactKind,
  type CurrencyCode,
} from "@/types/kanz";
import { cn } from "@/lib/utils";

export default function DebtsPage() {
  const { contacts, transactions, settings, t, saveContact, showToast } = useKanz();

  const [kindTab, setKindTab] = useState<"all" | ContactKind>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "owed_to_you" | "you_owe" | "settled">("all");
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<ContactKind>("individual");
  const [phone, setPhone] = useState("");
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>("IQD");
  const [companyRegNo, setCompanyRegNo] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");

  const debtSummary = useMemo(
    () => calculateDebtSummary(contacts, transactions, settings),
    [contacts, transactions, settings]
  );

  const enrichedContacts = useMemo(() => {
    return contacts
      .map((c) => {
        const balances = calculateContactBalances(c.id, transactions);
        const nonZero = (Object.entries(balances) as [CurrencyCode, number][]).filter(
          ([, v]) => Math.abs(v) > 0.001
        );
        const txCount = transactions.filter(
          (tx) => tx.contactId === c.id && (tx.type === "debt_given" || tx.type === "debt_received")
        ).length;
        const hasPositive = nonZero.some(([, v]) => v > 0);
        const hasNegative = nonZero.some(([, v]) => v < 0);
        return { contact: c, balances, nonZero, txCount, hasPositive, hasNegative };
      })
      .filter((item) => {
        if (kindTab !== "all" && item.contact.kind !== kindTab) return false;
        if (statusFilter === "owed_to_you" && !item.hasPositive) return false;
        if (statusFilter === "you_owe" && !item.hasNegative) return false;
        if (statusFilter === "settled" && item.nonZero.length > 0) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            item.contact.name.toLowerCase().includes(q) ||
            (item.contact.phone || "").toLowerCase().includes(q) ||
            (item.contact.companyRegNo || "").toLowerCase().includes(q)
          );
        }
        return true;
      });
  }, [contacts, transactions, kindTab, statusFilter, search]);

  const handleCreateContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await saveContact({
      name: name.trim(),
      kind,
      phone: phone.trim() || undefined,
      defaultCurrency,
      companyRegNo: kind === "company" ? companyRegNo.trim() || undefined : undefined,
      address: address.trim() || undefined,
      notes: notes.trim() || undefined,
    });
    setName("");
    setPhone("");
    setCompanyRegNo("");
    setAddress("");
    setNotes("");
    setModalOpen(false);
    showToast(settings.language === "ar" ? "تمت إضافة الحساب بنجاح" : "Account created");
  };

  const hidden = settings.privacyMode;
  const ArrowIcon = settings.language === "ar" ? ChevronLeft : ChevronRight;

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold sm:text-2xl">{t.debts.title}</h1>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            <span>{t.debts.newContact}</span>
          </button>
        </div>

        {/* Summary Split Banner */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-3xl border border-emerald-500/20 bg-emerald-500/8 p-4">
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {t.dashboard.owedToYou}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {Object.keys(debtSummary.owedToYouByCurrency).length === 0 ? (
                <span className="tabular-nums text-lg font-bold text-emerald-600 dark:text-emerald-400" dir="ltr">
                  {formatMoney(0, settings.baseCurrency, { hidden })}
                </span>
              ) : (
                (Object.entries(debtSummary.owedToYouByCurrency) as [CurrencyCode, number][]).map(
                  ([curr, val]) => (
                    <span
                      key={curr}
                      dir="ltr"
                      className="tabular-nums rounded-xl bg-[var(--bg-card)] px-3 py-1.5 text-sm font-bold text-emerald-600 shadow-2xs dark:text-emerald-400"
                    >
                      {formatMoney(val, curr, { hidden })}
                    </span>
                  )
                )
              )}
            </div>
          </div>

          <div className="rounded-3xl border border-rose-500/20 bg-rose-500/8 p-4">
            <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
              {t.dashboard.youOwe}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {Object.keys(debtSummary.youOweByCurrency).length === 0 ? (
                <span className="tabular-nums text-lg font-bold text-rose-600 dark:text-rose-400" dir="ltr">
                  {formatMoney(0, settings.baseCurrency, { hidden })}
                </span>
              ) : (
                (Object.entries(debtSummary.youOweByCurrency) as [CurrencyCode, number][]).map(
                  ([curr, val]) => (
                    <span
                      key={curr}
                      dir="ltr"
                      className="tabular-nums rounded-xl bg-[var(--bg-card)] px-3 py-1.5 text-sm font-bold text-rose-600 shadow-2xs dark:text-rose-400"
                    >
                      {formatMoney(val, curr, { hidden })}
                    </span>
                  )
                )
              )}
            </div>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col gap-3 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Kind Tabs: All | Individuals | Companies */}
            <div className="flex rounded-2xl bg-[var(--bg-muted)] p-1">
              {(
                [
                  { id: "all", label: t.common.all },
                  { id: "individual", label: t.debts.individuals },
                  { id: "company", label: t.debts.companies },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setKindTab(tab.id)}
                  className={cn(
                    "rounded-xl px-3.5 py-1.5 text-xs font-semibold transition",
                    kindTab === tab.id
                      ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-xs"
                      : "text-[var(--text-secondary)]"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.common.search}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 py-2 pe-3 ps-9 text-xs outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "all", label: t.common.all },
                { id: "owed_to_you", label: t.debts.owedToYouLabel },
                { id: "you_owe", label: t.debts.youOweLabel },
                { id: "settled", label: t.common.settled },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={cn(
                  "rounded-xl px-3 py-1 text-xs font-medium transition",
                  statusFilter === f.id
                    ? "bg-emerald-600 text-white"
                    : "bg-[var(--bg-muted)] text-[var(--text-secondary)]"
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Contacts List */}
        {enrichedContacts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)] py-14 text-center">
            <Users className="mb-3 h-10 w-10 text-emerald-500/50" />
            <p className="text-sm font-semibold">{t.common.noData}</p>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="mt-4 rounded-2xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              + {t.debts.newContact}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {enrichedContacts.map(({ contact, nonZero, txCount }) => (
              <Link
                key={contact.id}
                href={`/debts/${contact.id}`}
                className="group flex items-center justify-between gap-3 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 shadow-xs transition hover:border-emerald-500/45"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div
                    className={cn(
                      "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl",
                      contact.kind === "company"
                        ? "bg-amber-500/12 text-amber-600 dark:text-amber-400"
                        : "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                    )}
                  >
                    {contact.kind === "company" ? (
                      <Building2 className="h-5.5 w-5.5" />
                    ) : (
                      <User className="h-5.5 w-5.5" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-sm font-bold">{contact.name}</h3>
                      {contact.shareEnabled && (
                        <span
                          title={t.debts.liveLinkTitle}
                          className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400"
                        >
                          <Link2 className="h-2.5 w-2.5" />
                          {t.common.liveBadge}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      {contact.kind === "company" ? t.debts.company : t.debts.individual} •{" "}
                      {txCount} {t.debts.transactionCount}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <div className="text-end">
                    {nonZero.length === 0 ? (
                      <span className="rounded-xl bg-[var(--bg-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)]">
                        {t.common.settled}
                      </span>
                    ) : (
                      <div className="space-y-1">
                        {nonZero.map(([curr, val]) => (
                          <div key={curr}>
                            <p
                              dir="ltr"
                              className={cn(
                                "tabular-nums text-sm font-bold",
                                val > 0
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-rose-600 dark:text-rose-400"
                              )}
                            >
                              {formatMoney(Math.abs(val), curr, { hidden })}
                            </p>
                            <p className="text-[10px] text-[var(--text-secondary)]">
                              {val > 0 ? t.debts.owedToYouLabel : t.debts.youOweLabel}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <ArrowIcon className="h-4 w-4 text-[var(--text-secondary)] transition group-hover:text-emerald-600" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Create Contact Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl sm:rounded-3xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">{t.debts.newContact}</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl bg-[var(--bg-muted)] p-2"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateContact} className="space-y-3.5">
              {/* Individual vs Company */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setKind("individual")}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-2xl border py-3 text-xs font-bold transition",
                    kind === "individual"
                      ? "border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                      : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
                  )}
                >
                  <User className="h-4 w-4" />
                  <span>{t.debts.individual}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setKind("company")}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-2xl border py-3 text-xs font-bold transition",
                    kind === "company"
                      ? "border-amber-500 bg-amber-500/12 text-amber-700 dark:text-amber-300"
                      : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
                  )}
                >
                  <Building2 className="h-4 w-4" />
                  <span>{t.debts.company}</span>
                </button>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  {t.debts.namePlaceholder}
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    kind === "company"
                      ? settings.language === "ar"
                        ? "مثال: شركة النور للتجارة"
                        : "e.g. Al-Noor Trading Co."
                      : settings.language === "ar"
                        ? "مثال: أحمد علي"
                        : "e.g. Ahmed Ali"
                  }
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    {t.debts.phone}
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+9647701234567"
                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    {t.debts.defaultCurrency}
                  </label>
                  <select
                    value={defaultCurrency}
                    onChange={(e) => setDefaultCurrency(e.target.value as CurrencyCode)}
                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3 py-2.5 text-sm outline-none"
                  >
                    {ALL_CURRENCY_CODES.map((c) => (
                      <option key={c} value={c}>
                        {CURRENCIES[c].flag} {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {kind === "company" && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    {t.debts.companyRegNo} ({t.common.optional})
                  </label>
                  <input
                    type="text"
                    value={companyRegNo}
                    onChange={(e) => setCompanyRegNo(e.target.value)}
                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm outline-none"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  {t.debts.address} ({t.common.optional})
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  {t.common.notes} ({t.common.optional})
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2 text-sm outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-2xl bg-emerald-600 py-3 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                {t.common.save}
              </button>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
