"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  HandCoins,
  Search,
  Settings,
  TrendingDown,
  TrendingUp,
  Wallet as WalletIcon,
  X,
} from "lucide-react";
import { useKanz } from "@/context/KanzProvider";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { ContactAvatar } from "@/components/ui/CategoryIcon";
import { calculateWalletBalance, formatMoney } from "@/lib/finance/ledger-engine";
import type { QuickAddTriggerOptions } from "@/components/layout/AppShell";

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  onQuickAdd: (opts: QuickAddTriggerOptions) => void;
}

export function CommandPaletteModal({ open, onClose, onQuickAdd }: CommandPaletteModalProps) {
  const router = useRouter();
  const { wallets, contacts, transactions, settings, t } = useKanz();
  const isAr = settings.language === "ar";
  const lang = settings.language;
  const hidden = settings.privacyMode;

  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  const q = query.trim().toLowerCase();

  const matchedContacts = useMemo(() => {
    if (!q) return contacts.slice(0, 4);
    return contacts
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.phone || "").toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [contacts, q]);

  const matchedWallets = useMemo(() => {
    const active = wallets.filter((w) => !w.isArchived);
    if (!q) return active.slice(0, 3);
    return active.filter((w) => w.name.toLowerCase().includes(q)).slice(0, 4);
  }, [wallets, q]);

  const matchedTxs = useMemo(() => {
    if (!q) return [];
    return transactions
      .filter(
        (tx) =>
          tx.title.toLowerCase().includes(q) ||
          (tx.notes || "").toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [transactions, q]);

  const quickActions = [
    {
      label: isAr ? "تسجيل مصروف جديد" : "New Expense",
      icon: TrendingDown,
      color: "text-rose-500",
      run: () => {
        onClose();
        onQuickAdd({ type: "expense" });
      },
    },
    {
      label: isAr ? "تسجيل دخل جديد" : "New Income",
      icon: TrendingUp,
      color: "text-emerald-500",
      run: () => {
        onClose();
        onQuickAdd({ type: "income" });
      },
    },
    {
      label: isAr ? "تسجيل دين أو سداد" : "New Debt / Payment",
      icon: HandCoins,
      color: "text-amber-500",
      run: () => {
        onClose();
        onQuickAdd({ type: "debt_given" });
      },
    },
    {
      label: isAr ? "تحويل بين المحافظ" : "Wallet Transfer",
      icon: ArrowLeftRight,
      color: "text-indigo-500",
      run: () => {
        onClose();
        onQuickAdd({ type: "transfer" });
      },
    },
    {
      label: t.nav.settings,
      icon: Settings,
      color: "text-[var(--text-secondary)]",
      run: () => {
        onClose();
        router.push("/settings");
      },
    },
  ];

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleLabel={isAr ? "البحث السريع والأوامر" : "Quick Search & Commands"}
      maxWidthClass="max-w-lg"
    >
      <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
        <Search className="h-4.5 w-4.5 shrink-0 text-emerald-500" />
        <input
          ref={inputRef}
          type="text"
          aria-label={isAr ? "ابحث في الحسابات، المحافظ، أو الحركات..." : "Search contacts, wallets, or transactions..."}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            isAr
              ? "ابحث في الحسابات، المحافظ، أو الحركات..."
              : "Search accounts, wallets, or transactions..."
          }
          className="min-h-[40px] flex-1 bg-transparent text-sm outline-none"
        />
        <button
          type="button"
          onClick={onClose}
          aria-label={t.common.close}
          className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--bg-muted)] text-[var(--text-secondary)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="kanz-scroll max-h-[65dvh] space-y-4 overflow-y-auto p-4">
        {/* Quick Actions */}
        {!q && (
          <div>
            <p className="mb-2 px-1 text-[11px] font-bold text-[var(--text-secondary)]">
              {t.dashboard.quickActions}
            </p>
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {quickActions.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.label}
                    type="button"
                    onClick={act.run}
                    className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 py-2 text-start text-xs font-bold transition hover:bg-[var(--bg-muted)]"
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${act.color}`} />
                    <span>{act.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Contacts */}
        {matchedContacts.length > 0 && (
          <div>
            <p className="mb-2 px-1 text-[11px] font-bold text-[var(--text-secondary)]">
              {t.nav.debts}
            </p>
            <div className="space-y-1">
              {matchedContacts.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    router.push(`/debts/${c.id}`);
                  }}
                  className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3 py-2 text-start transition hover:bg-[var(--bg-muted)]"
                >
                  <ContactAvatar name={c.name} kind={c.kind} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold">{c.name}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {c.kind === "company" ? t.debts.company : t.debts.individual}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Wallets */}
        {matchedWallets.length > 0 && (
          <div>
            <p className="mb-2 px-1 text-[11px] font-bold text-[var(--text-secondary)]">
              {t.nav.wallets}
            </p>
            <div className="space-y-1">
              {matchedWallets.map((w) => {
                const bal = calculateWalletBalance(w, transactions);
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      router.push("/wallets");
                    }}
                    className="flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-start transition hover:bg-[var(--bg-muted)]"
                  >
                    <span className="flex items-center gap-2.5 text-xs font-bold">
                      <WalletIcon className="h-4 w-4 text-emerald-500" />
                      <span>{w.name}</span>
                    </span>
                    <span dir="ltr" className="tabular-nums text-xs font-bold">
                      {formatMoney(bal, w.currency, { hidden, language: lang })}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Transactions */}
        {matchedTxs.length > 0 && (
          <div>
            <p className="mb-2 px-1 text-[11px] font-bold text-[var(--text-secondary)]">
              {t.wallets.transactionsLog}
            </p>
            <div className="space-y-1">
              {matchedTxs.map((tx) => (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onQuickAdd({ editTx: tx });
                  }}
                  className="flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-start transition hover:bg-[var(--bg-muted)]"
                >
                  <span className="truncate text-xs font-bold">{tx.title}</span>
                  <span dir="ltr" className="tabular-nums shrink-0 text-xs font-bold text-emerald-600">
                    {formatMoney(tx.amount, tx.currency, { hidden, language: lang })}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {q &&
          matchedContacts.length === 0 &&
          matchedWallets.length === 0 &&
          matchedTxs.length === 0 && (
            <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
              {t.common.noData}
            </p>
          )}
      </div>
    </ModalDialog>
  );
}
