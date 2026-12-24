"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  Building2,
  Languages,
  Lock,
  Moon,
  Printer,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Sun,
  User,
} from "lucide-react";
import {
  decryptJson,
  extractShareKeyFromHash,
  importKeyFromBase64Url,
} from "@/lib/crypto/vault-crypto";
import { formatMoney } from "@/lib/finance/ledger-engine";
import { getTranslations } from "@/lib/i18n/translations";
import {
  fetchSharedLedgerCiphertext,
  subscribeToSharedLedger,
  type StoredSharedRecord,
} from "@/lib/sync/supabase-sync";
import { cn, formatDateTime, formatShortDate } from "@/lib/utils";
import type { AppLanguage, CurrencyCode, SharedLedgerPayload } from "@/types/kanz";

export default function SharedLiveLedgerPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const [lang, setLang] = useState<AppLanguage>("ar");
  const [dark, setDark] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [ledger, setLedger] = useState<SharedLedgerPayload | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>("");

  const t = getTranslations(lang);

  useEffect(() => {
    const html = document.documentElement;
    html.lang = lang;
    html.dir = lang === "ar" ? "rtl" : "ltr";
    if (dark) html.classList.add("dark");
    else html.classList.remove("dark");
  }, [lang, dark]);

  const decryptRecord = useCallback(async (record: StoredSharedRecord | null) => {
    if (!record || !record.is_active) {
      setLedger(null);
      setError(true);
      setLoading(false);
      return;
    }
    try {
      const keyB64 = extractShareKeyFromHash(window.location.hash);
      if (!keyB64) {
        setError(true);
        setLoading(false);
        return;
      }
      const key = await importKeyFromBase64Url(keyB64);
      const decrypted = await decryptJson<SharedLedgerPayload>(
        key,
        record.ciphertext,
        record.iv
      );
      setLedger(decrypted);
      setLastUpdated(record.updated_at || decrypted.generatedAt);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    let active = true;

    async function load() {
      const rec = await fetchSharedLedgerCiphertext(token);
      if (!active) return;
      await decryptRecord(rec);
    }

    void load();

    // اشتراك لحظي بالتحديثات الحية من Supabase Realtime أو التخزين المحلي
    const unsubscribe = subscribeToSharedLedger(token, (updatedRecord) => {
      if (!active) return;
      void decryptRecord(updatedRecord);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [token, decryptRecord]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-14 w-14 animate-pulse items-center justify-center rounded-2xl bg-emerald-600 text-white">
            <Lock className="h-6 w-6" />
          </div>
          <p className="text-sm font-semibold">{t.sharedPage.decrypting}</p>
        </div>
      </div>
    );
  }

  if (error || !ledger) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] p-6">
        <div className="max-w-md rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-7 text-center shadow-lg">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-500">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h1 className="text-lg font-bold">{t.sharedPage.invalidLinkTitle}</h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            {t.sharedPage.invalidLinkDesc}
          </p>
        </div>
      </div>
    );
  }

  const nonZeroBalances = (
    Object.entries(ledger.balancesByCurrency) as [CurrencyCode, number][]
  ).filter(([, v]) => Math.abs(v) > 0.001);

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        {/* Top Controls */}
        <header className="no-print mb-5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-emerald-800 text-amber-300">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold">{t.appName}</div>
              <div className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                {t.sharedPage.readOnlyBadge}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs font-semibold hover:bg-[var(--bg-muted)]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>{t.common.printPdf}</span>
            </button>
            <button
              type="button"
              onClick={() => setLang((l) => (l === "ar" ? "en" : "ar"))}
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-2 text-xs font-semibold"
            >
              <Languages className="h-3.5 w-3.5" />
              <span>{lang === "ar" ? "EN" : "عربي"}</span>
            </button>
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]"
            >
              {dark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Live Status & E2EE Banner */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2.5 text-xs">
          <span className="inline-flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-300">
            <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-500" />
            {t.sharedPage.liveListening}
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
            <Lock className="h-3 w-3" />
            {t.sharedPage.encryptedEndToEnd}
          </span>
        </div>

        {/* Statement Summary Card */}
        <section className="print-card mb-5 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div
                className={cn(
                  "flex h-12 w-12 items-center justify-center rounded-2xl",
                  ledger.contactKind === "company"
                    ? "bg-amber-500/15 text-amber-600"
                    : "bg-emerald-500/15 text-emerald-600"
                )}
              >
                {ledger.contactKind === "company" ? (
                  <Building2 className="h-6 w-6" />
                ) : (
                  <User className="h-6 w-6" />
                )}
              </div>
              <div>
                <p className="text-xs text-[var(--text-secondary)]">{t.sharedPage.statementFor}</p>
                <h1 className="text-xl font-bold">{ledger.contactName}</h1>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  {t.sharedPage.managedBy}: <strong className="text-[var(--text-primary)]">{ledger.ownerName}</strong>
                </p>
              </div>
            </div>

            {lastUpdated && (
              <p className="text-[11px] text-[var(--text-secondary)]">
                {t.sharedPage.lastUpdated}: {formatDateTime(lastUpdated, lang)}
              </p>
            )}
          </div>

          {/* Recipient-Perspective Balances */}
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {nonZeroBalances.length === 0 ? (
              <div className="col-span-full rounded-2xl bg-emerald-500/10 p-4 text-center">
                <p className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                  ✅ {t.sharedPage.fullySettled}
                </p>
              </div>
            ) : (
              nonZeroBalances.map(([curr, val]) => {
                // val > 0 يعني للمالك عند العميل -> أي مستحق على العميل
                // val < 0 يعني على المالك للعميل -> أي رصيد دائن للعميل
                const clientOwes = val > 0;
                return (
                  <div
                    key={curr}
                    className={cn(
                      "rounded-2xl p-4",
                      clientOwes
                        ? "bg-amber-500/12 text-amber-800 dark:text-amber-300"
                        : "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300"
                    )}
                  >
                    <p className="text-xs font-semibold">
                      {clientOwes ? t.sharedPage.youOweOwner : t.sharedPage.ownerOwesYou}
                    </p>
                    <p className="tabular-nums mt-1 text-2xl font-bold" dir="ltr">
                      {formatMoney(Math.abs(val), curr)}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Entries Feed */}
        <section className="print-card rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-xs">
          <h2 className="mb-4 text-base font-bold">{t.debts.statementTitle}</h2>

          {ledger.entries.length === 0 ? (
            <p className="py-10 text-center text-sm text-[var(--text-secondary)]">{t.common.noData}</p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {ledger.entries.map((entry) => {
                const isDebitToClient = entry.type === "debt_given";
                return (
                  <div key={entry.id} className="flex items-start justify-between gap-3 py-3.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            "rounded-lg px-2 py-0.5 text-[10px] font-bold",
                            isDebitToClient
                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                              : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          )}
                        >
                          {isDebitToClient ? t.sharedPage.gaveToYou : t.sharedPage.receivedFromYou}
                        </span>
                        <span className="text-xs text-[var(--text-secondary)]">
                          {formatShortDate(entry.date, lang)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-semibold">{entry.title}</p>
                      {entry.notes && (
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{entry.notes}</p>
                      )}
                      {entry.dueDate && (
                        <p className="mt-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                          {t.common.dueDate}: {formatShortDate(entry.dueDate, lang)}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 text-end">
                      <p
                        dir="ltr"
                        className={cn(
                          "tabular-nums text-sm font-bold",
                          isDebitToClient
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-emerald-600 dark:text-emerald-400"
                        )}
                      >
                        {formatMoney(entry.amount, entry.currency)}
                      </p>
                      <p className="tabular-nums text-[11px] text-[var(--text-secondary)]" dir="ltr">
                        {t.debts.runningBalance}:{" "}
                        {formatMoney(Math.abs(entry.runningBalance), entry.currency)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
