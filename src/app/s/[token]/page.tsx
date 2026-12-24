"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {
  CheckCircle2,
  Languages,
  Lock,
  Moon,
  Printer,
  Radio,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sun,
} from "lucide-react";
import {
  decryptJson,
  extractShareKeyFromHash,
  importKeyFromBase64Url,
} from "@/lib/crypto/vault-crypto";
import { formatMoney } from "@/lib/finance/ledger-engine";
import { getTranslations } from "@/lib/i18n/translations";
import { BiDiSafeText, ContactAvatar } from "@/components/ui/CategoryIcon";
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
  const [dark, setDark] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [ledger, setLedger] = useState<SharedLedgerPayload | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>("");
  const [search, setSearch] = useState("");
  const [currencyFilter, setCurrencyFilter] = useState<string>("all");

  const t = getTranslations(lang);
  const isAr = lang === "ar";

  useEffect(() => {
    const html = document.documentElement;
    html.lang = lang;
    html.dir = lang === "ar" ? "rtl" : "ltr";
    document.title = t.appTitle;
    if (dark) html.classList.add("dark");
    else html.classList.remove("dark");
  }, [lang, dark, t.appTitle]);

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

    const unsubscribe = subscribeToSharedLedger(token, (updatedRecord) => {
      if (!active) return;
      void decryptRecord(updatedRecord);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [token, decryptRecord]);

  const availableCurrencies = useMemo(() => {
    if (!ledger) return [];
    return Array.from(new Set(ledger.entries.map((e) => e.currency)));
  }, [ledger]);

  const filteredEntries = useMemo(() => {
    if (!ledger) return [];
    return ledger.entries.filter((entry) => {
      if (currencyFilter !== "all" && entry.currency !== currencyFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          entry.title.toLowerCase().includes(q) ||
          (entry.notes || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [ledger, currencyFilter, search]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="kanz-hero-vault flex h-15 w-15 animate-pulse items-center justify-center rounded-2xl text-amber-300 shadow-lg">
            <Lock className="h-7 w-7" />
          </div>
          <p className="text-sm font-bold">{t.sharedPage.decrypting}</p>
        </div>
      </div>
    );
  }

  if (error || !ledger) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] p-6">
        <div className="kanz-card max-w-md rounded-3xl p-7 text-center">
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
      <div className="animate-kanz-fade mx-auto max-w-3xl px-4 py-6 sm:px-6">
        <header className="no-print mb-5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="kanz-hero-vault flex h-10 w-10 items-center justify-center rounded-xl text-amber-300 shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold">{t.appName}</div>
              <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                {t.sharedPage.readOnlyBadge}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => window.print()}
              className="kanz-card inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold hover:bg-[var(--bg-muted)]"
            >
              <Printer className="h-4 w-4" />
              <span>{t.common.printPdf}</span>
            </button>
            <button
              type="button"
              onClick={() => setLang((l) => (l === "ar" ? "en" : "ar"))}
              aria-label={isAr ? "Switch to English" : "التبديل للعربية"}
              className="kanz-card inline-flex min-h-[44px] items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold"
            >
              <Languages className="h-4 w-4" />
              <span>{isAr ? "EN" : "عربي"}</span>
            </button>
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label={t.settings.theme}
              className="kanz-card flex h-11 w-11 items-center justify-center rounded-xl"
            >
              {dark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Official Statement Hero Card */}
        <section className="print-card kanz-hero-vault mb-5 overflow-hidden rounded-[2rem] p-6 text-white shadow-xl">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-[11px] font-bold text-emerald-100 backdrop-blur-md">
              <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-300" />
              {t.sharedPage.liveListening}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-black/25 px-3 py-1 text-[11px] font-bold text-amber-200">
              <Lock className="h-3 w-3" />
              {t.sharedPage.encryptedEndToEnd}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <ContactAvatar name={ledger.contactName} kind={ledger.contactKind} size="lg" />
              <div>
                <p className="text-xs text-emerald-100/75">{t.sharedPage.statementFor}</p>
                <h1 className="text-xl font-bold sm:text-2xl">{ledger.contactName}</h1>
                <p className="mt-0.5 text-xs text-emerald-100/80">
                  {t.sharedPage.managedBy}:{" "}
                  <strong className="text-white">{ledger.ownerName}</strong>
                </p>
              </div>
            </div>

            {lastUpdated && (
              <p className="text-[11px] text-emerald-100/75">
                {t.sharedPage.lastUpdated}: {formatDateTime(lastUpdated, lang)}
              </p>
            )}
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {nonZeroBalances.length === 0 ? (
              <div className="col-span-full flex items-center justify-center gap-2 rounded-2xl bg-white/12 p-4 text-center backdrop-blur-md">
                <CheckCircle2 className="h-5 w-5 text-emerald-300" />
                <p className="text-sm font-bold">{t.sharedPage.fullySettled}</p>
              </div>
            ) : (
              nonZeroBalances.map(([curr, val]) => {
                const clientOwes = val > 0;
                return (
                  <div
                    key={curr}
                    className="rounded-2xl bg-white/12 p-4 ring-1 ring-white/15 backdrop-blur-md"
                  >
                    <p className="text-xs font-semibold text-emerald-100/85">
                      {clientOwes ? t.sharedPage.youOweOwner : t.sharedPage.ownerOwesYou}
                    </p>
                    <p className="tabular-nums mt-1 text-2xl font-bold" dir="ltr">
                      {formatMoney(Math.abs(val), curr, { language: lang })}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Entries Feed */}
        <section className="print-card kanz-card rounded-3xl p-5">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-bold">
              {t.debts.statementTitle} ({filteredEntries.length})
            </h2>

            <div className="no-print flex flex-wrap items-center gap-2">
              {availableCurrencies.length > 1 && (
                <div className="flex rounded-xl bg-[var(--bg-muted)] p-1">
                  <button
                    type="button"
                    onClick={() => setCurrencyFilter("all")}
                    className={cn(
                      "min-h-[36px] rounded-lg px-3 py-1 text-xs font-bold",
                      currencyFilter === "all" && "bg-[var(--bg-card)] shadow-2xs"
                    )}
                  >
                    {t.common.all}
                  </button>
                  {availableCurrencies.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCurrencyFilter(c)}
                      className={cn(
                        "min-h-[36px] rounded-lg px-3 py-1 text-xs font-bold",
                        currencyFilter === c && "bg-[var(--bg-card)] shadow-2xs"
                      )}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              )}

              <div className="relative flex-1 sm:w-48">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input
                  type="text"
                  aria-label={t.common.search}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t.common.search}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 py-1.5 pe-3 ps-9 text-xs outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          </div>

          {filteredEntries.length === 0 ? (
            <p className="py-10 text-center text-sm text-[var(--text-secondary)]">
              {t.common.noData}
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {filteredEntries.map((entry) => {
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
                          {isDebitToClient
                            ? t.sharedPage.gaveToYou
                            : t.sharedPage.receivedFromYou}
                        </span>
                        <span className="text-xs text-[var(--text-secondary)]">
                          {formatShortDate(entry.date, lang)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-bold">
                        <BiDiSafeText text={entry.title} />
                      </p>
                      {entry.notes && (
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                          <BiDiSafeText text={entry.notes} />
                        </p>
                      )}
                      {entry.dueDate && (
                        <p className="mt-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                          {t.common.dueDate}: {formatShortDate(entry.dueDate, lang)}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 text-end">
                      <p className="text-sm font-bold">
                        <bdi
                          dir="ltr"
                          className={cn(
                            "tabular-nums inline-block [unicode-bidi:isolate]",
                            isDebitToClient
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-emerald-600 dark:text-emerald-400"
                          )}
                        >
                          {formatMoney(entry.amount, entry.currency, { language: lang })}
                        </bdi>
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {t.debts.runningBalance}:{" "}
                        <bdi dir="ltr" className="tabular-nums inline-block [unicode-bidi:isolate]">
                          {formatMoney(Math.abs(entry.runningBalance), entry.currency, {
                            language: lang,
                          })}
                        </bdi>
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
