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
import {
  getBalanceSummaryCopy,
  getLedgerPerspectiveMeta,
} from "@/lib/finance/debt-wording";
import { getTranslations } from "@/lib/i18n/translations";
import { ContactAvatar } from "@/components/ui/CategoryIcon";
import { DateRangeFilter } from "@/components/ui/DateRangeFilter";
import { KanzLogo } from "@/components/ui/KanzLogo";
import { PrintableStatement } from "@/components/statement/PrintableStatement";
import { ClassicDebtLedgerTable } from "@/components/statement/ClassicDebtLedgerTable";
import {
  fetchSharedLedgerCiphertext,
  subscribeToSharedLedger,
  type StoredSharedRecord,
} from "@/lib/sync/supabase-sync";
import { cn, formatDateTime } from "@/lib/utils";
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
      ? getLedgerPerspectiveMeta({
          perspective: "client",
          contactKind: ledger.contactKind,
          contactName: ledger.contactName,
          ownerName: ledger.ownerName,
          language: lang,
        }).pageTitle
      : t.appTitle;
    if (dark) html.classList.add("dark");
    else html.classList.remove("dark");
  }, [lang, dark, t.appTitle, ledger]);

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

  const perspectiveInput = {
    perspective: "client" as const,
    contactKind: ledger.contactKind,
    contactName: ledger.contactName,
    ownerName: ledger.ownerName,
    language: lang,
  };
  const meta = getLedgerPerspectiveMeta(perspectiveInput);

  const nonZeroBalances = (
    Object.entries(ledger.balancesByCurrency) as [CurrencyCode, number][]
  ).filter(([, v]) => Math.abs(v) > 0.001);

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
      {/* A4 Classic 5-Column Print Table */}
      <PrintableStatement
        perspective="client"
        contactKind={ledger.contactKind}
        ownerName={ledger.ownerName}
        contactName={ledger.contactName}
        contactPhone={ledger.phone}
        entries={filteredEntries}
        balancesByCurrency={ledger.balancesByCurrency}
        dateFrom={dateFrom}
        dateTo={dateTo}
        language={lang}
      />

      {/* Clean Minimal Client View */}
      <div className="no-print animate-kanz-fade mx-auto max-w-4xl px-4 py-5 sm:px-6">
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

        {/* Explicit Dual-Perspective Client Summary Card (فرد مقابل شركة) */}
        <section className="kanz-card mb-5 rounded-[1.75rem] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <ContactAvatar name={ledger.contactName} kind={ledger.contactKind} size="md" />
              <div>
                <h1 className="text-base font-bold sm:text-xl">{meta.pageTitle}</h1>
                {lastUpdated && (
                  <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    {isAr ? "آخر تحديث:" : "Updated:"} {formatDateTime(lastUpdated, lang)}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {nonZeroBalances.length === 0 ? (
              <div className="col-span-full flex items-center gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <div>
                  <p className="text-sm font-bold">
                    {getBalanceSummaryCopy(0, "IQD", perspectiveInput).badge}
                  </p>
                  <p className="text-xs opacity-85">
                    {getBalanceSummaryCopy(0, "IQD", perspectiveInput).detail}
                  </p>
                </div>
              </div>
            ) : (
              nonZeroBalances.map(([curr, val]) => {
                const summary = getBalanceSummaryCopy(val, curr, perspectiveInput);
                const clientOwes = val > 0;
                return (
                  <div
                    key={curr}
                    className={cn(
                      "rounded-2xl border p-4",
                      clientOwes
                        ? "border-amber-500/30 bg-amber-500/10"
                        : "border-emerald-500/30 bg-emerald-500/10"
                    )}
                  >
                    <span
                      className={cn(
                        "inline-block rounded-lg px-2.5 py-0.5 text-xs font-bold",
                        clientOwes
                          ? "bg-amber-500/20 text-amber-900 dark:text-amber-300"
                          : "bg-emerald-500/20 text-emerald-800 dark:text-emerald-300"
                      )}
                    >
                      {summary.badge}
                    </span>
                    <p
                      dir="ltr"
                      className={cn(
                        "tabular-nums mt-2 text-2xl font-bold",
                        clientOwes
                          ? "text-amber-700 dark:text-amber-300"
                          : "text-emerald-600 dark:text-emerald-400"
                      )}
                    >
                      {formatMoney(Math.abs(val), curr, { language: lang })}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {summary.detail}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Classic Responsive Accounting Table + Date Range Filter */}
        <section className="kanz-card rounded-3xl p-4 sm:p-5">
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

          <ClassicDebtLedgerTable
            perspective="client"
            contactKind={ledger.contactKind}
            contactName={ledger.contactName}
            ownerName={ledger.ownerName}
            entries={filteredEntries}
            balancesByCurrency={ledger.balancesByCurrency}
            language={lang}
          />
        </section>
      </div>
    </div>
  );
}
