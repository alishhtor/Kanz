"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {
  CheckCircle2,
  Languages,
  Moon,
  Printer,
  Search,
  ShieldAlert,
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
import { DateRangeFilter } from "@/components/ui/DateRangeFilter";
import { KanzLogo } from "@/components/ui/KanzLogo";
import { PrintableStatement } from "@/components/statement/PrintableStatement";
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
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const t = getTranslations(lang);
  const isAr = lang === "ar";

  useEffect(() => {
    const html = document.documentElement;
    html.lang = lang;
    html.dir = lang === "ar" ? "rtl" : "ltr";
    document.title = ledger
      ? `${isAr ? "كشف حساب" : "Statement"} — ${ledger.contactName}`
      : t.appTitle;
    if (dark) html.classList.add("dark");
    else html.classList.remove("dark");
  }, [lang, dark, t.appTitle, ledger, isAr]);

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
      if (dateFrom && entry.date < dateFrom) return false;
      if (dateTo && entry.date > dateTo) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          entry.title.toLowerCase().includes(q) ||
          (entry.notes || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [ledger, currencyFilter, dateFrom, dateTo, search]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="animate-pulse">
            <KanzLogo size={60} className="shadow-xl" />
          </div>
          <p className="text-sm font-bold text-[var(--text-secondary)]">
            {isAr ? "جارٍ تحميل كشف الحساب..." : "Loading statement..."}
          </p>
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
      {/* A4 Compact Print Table (يظهر فقط عند الطباعة) */}
      <PrintableStatement
        perspective="client"
        ownerName={ledger.ownerName}
        contactName={ledger.contactName}
        entries={filteredEntries}
        balancesByCurrency={ledger.balancesByCurrency}
        dateFrom={dateFrom}
        dateTo={dateTo}
        language={lang}
      />

      {/* Clean Minimal Client View */}
      <div className="no-print animate-kanz-fade mx-auto max-w-3xl px-4 py-5 sm:px-6">
        {/* Minimal Top Bar */}
        <header className="mb-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <KanzLogo size={38} className="shadow-xs" />
            <div>
              <div className="text-sm font-bold leading-tight">{ledger.ownerName}</div>
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                <span>{isAr ? "كشف حساب محدّث" : "Live Statement"}</span>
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
              <span>{isAr ? "طباعة" : "Print"}</span>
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

        {/* Focused Client Balance Summary — واضح تماماً للزبون: عليك أم لك */}
        <section className="kanz-card mb-5 rounded-[1.75rem] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <ContactAvatar name={ledger.contactName} kind={ledger.contactKind} size="md" />
              <div>
                <h1 className="text-lg font-bold sm:text-xl">{ledger.contactName}</h1>
                {lastUpdated && (
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {isAr ? "آخر تحديث:" : "Updated:"} {formatDateTime(lastUpdated, lang)}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {nonZeroBalances.length === 0 ? (
              <div className="col-span-full flex items-center justify-center gap-2 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-5 w-5" />
                <p className="text-sm font-bold">
                  {isAr ? "حسابك مسدّد بالكامل (0)" : "Your account is fully settled (0)"}
                </p>
              </div>
            ) : (
              nonZeroBalances.map(([curr, val]) => {
                // val > 0 في كشف المالك يعني للمالك عند الزبون => بالنسبة للزبون: «عليك (مطلوب منك)»
                // val < 0 في كشف المالك يعني على المالك للزبون => بالنسبة للزبون: «لك (رصيدك الدائن)»
                const clientOwes = val > 0;
                return (
                  <div
                    key={curr}
                    className={cn(
                      "rounded-2xl border p-4",
                      clientOwes
                        ? "border-rose-500/30 bg-rose-500/10"
                        : "border-emerald-500/30 bg-emerald-500/10"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          "rounded-lg px-2.5 py-0.5 text-xs font-bold",
                          clientOwes
                            ? "bg-rose-500/20 text-rose-700 dark:text-rose-300"
                            : "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                        )}
                      >
                        {clientOwes
                          ? isAr
                            ? "عليك (مطلوب منك)"
                            : "You Owe"
                          : isAr
                            ? "لك (رصيدك الدائن)"
                            : "Owed to You"}
                      </span>
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        {clientOwes
                          ? isAr
                            ? `لصالح ${ledger.ownerName}`
                            : `to ${ledger.ownerName}`
                          : isAr
                            ? `عند ${ledger.ownerName}`
                            : `from ${ledger.ownerName}`}
                      </span>
                    </div>
                    <p
                      dir="ltr"
                      className={cn(
                        "tabular-nums mt-2.5 text-2xl font-bold",
                        clientOwes
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      )}
                    >
                      {formatMoney(Math.abs(val), curr, { language: lang })}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Entries List + Date Range Filter */}
        <section className="kanz-card rounded-3xl p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold">
              {isAr ? "الحركات" : "Transactions"} ({filteredEntries.length})
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              {availableCurrencies.length > 1 && (
                <div className="flex rounded-xl bg-[var(--bg-muted)] p-1">
                  <button
                    type="button"
                    onClick={() => setCurrencyFilter("all")}
                    className={cn(
                      "min-h-[34px] rounded-lg px-3 py-1 text-xs font-bold",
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
                        "min-h-[34px] rounded-lg px-3 py-1 text-xs font-bold",
                        currencyFilter === c && "bg-[var(--bg-card)] shadow-2xs"
                      )}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              )}

              <div className="relative w-44 sm:w-48">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input
                  type="text"
                  aria-label={t.common.search}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t.common.search}
                  className="min-h-[40px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 py-1.5 pe-3 ps-9 text-xs outline-none focus:border-emerald-500"
                />
              </div>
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

          {filteredEntries.length === 0 ? (
            <p className="py-10 text-center text-sm text-[var(--text-secondary)]">
              {t.common.noData}
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {filteredEntries.map((entry) => {
                // debt_given = المالك أعطى/سجل على الزبون => عليك
                // debt_received = الزبون دفع/سدد => لك
                const isOnClient = entry.type === "debt_given";
                const rb = entry.runningBalance;
                const rbLabel =
                  Math.abs(rb) < 0.001
                    ? isAr
                      ? "مسدّد"
                      : "Settled"
                    : rb > 0
                      ? isAr
                        ? "عليك"
                        : "You owe"
                      : isAr
                        ? "لك"
                        : "Credit";

                return (
                  <div key={entry.id} className="flex items-start justify-between gap-3 py-3.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "rounded-lg px-2 py-0.5 text-[11px] font-bold",
                            isOnClient
                              ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                              : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          )}
                        >
                          {isOnClient
                            ? isAr
                              ? "عليك"
                              : "Charged"
                            : isAr
                              ? "لك (دفعة)"
                              : "Paid"}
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
                    </div>

                    <div className="shrink-0 text-end">
                      <p className="text-sm font-bold">
                        <bdi
                          dir="ltr"
                          className={cn(
                            "tabular-nums inline-block [unicode-bidi:isolate]",
                            isOnClient
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-emerald-600 dark:text-emerald-400"
                          )}
                        >
                          {formatMoney(entry.amount, entry.currency, { language: lang })}
                        </bdi>
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                        {isAr ? "الرصيد:" : "Bal:"}{" "}
                        <strong
                          className={cn(
                            Math.abs(rb) < 0.001
                              ? "text-emerald-600 dark:text-emerald-400"
                              : rb > 0
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-emerald-600 dark:text-emerald-400"
                          )}
                        >
                          {rbLabel}
                        </strong>{" "}
                        {Math.abs(rb) >= 0.001 && (
                          <bdi dir="ltr" className="tabular-nums inline-block [unicode-bidi:isolate]">
                            {formatMoney(Math.abs(rb), entry.currency, { language: lang })}
                          </bdi>
                        )}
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
