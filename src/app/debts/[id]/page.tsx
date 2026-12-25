"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Cloud,
  Copy,
  ExternalLink,
  Link2,
  Lock,
  MessageCircle,
  PauseCircle,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { AppShell, type QuickAddTriggerOptions } from "@/components/layout/AppShell";
import { useKanz } from "@/context/KanzProvider";
import {
  buildSharedLedgerPayload,
  buildWhatsAppReminderUrl,
  formatMoney,
} from "@/lib/finance/ledger-engine";
import {
  getBalanceSummaryCopy,
  getLedgerPerspectiveMeta,
} from "@/lib/finance/debt-wording";
import { ContactAvatar } from "@/components/ui/CategoryIcon";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { DateRangeFilter } from "@/components/ui/DateRangeFilter";
import { QrCodeDisplay } from "@/components/ui/QrCodeDisplay";
import { PrintableStatement } from "@/components/statement/PrintableStatement";
import { ClassicDebtLedgerTable } from "@/components/statement/ClassicDebtLedgerTable";
import { cn } from "@/lib/utils";
import type { CurrencyCode } from "@/types/kanz";

export default function ContactLedgerPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const {
    contacts,
    transactions,
    settings,
    t,
    cloudUser,
    openAuthModal,
    deleteContact,
    deleteTransaction,
    enableOrRefreshContactShare,
    pauseContactShare,
    getContactShareUrl,
    showToast,
  } = useKanz();

  const openQuickAddRef = useRef<((opts?: QuickAddTriggerOptions) => void) | null>(null);
  const [confirmDeleteContact, setConfirmDeleteContact] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const isAr = settings.language === "ar";
  const lang = settings.language;
  const hidden = settings.privacyMode;

  const contact = useMemo(
    () => contacts.find((c) => c.id === params.id),
    [contacts, params.id]
  );

  const ledger = useMemo(() => {
    if (!contact) return null;
    return buildSharedLedgerPayload(
      { ...contact, shareIncludeNotes: true },
      transactions,
      settings.ownerDisplayName
    );
  }, [contact, transactions, settings.ownerDisplayName]);

  const txMap = useMemo(() => new Map(transactions.map((tx) => [tx.id, tx])), [transactions]);

  const filteredEntries = useMemo(() => {
    if (!ledger) return [];
    return ledger.entries.filter((entry) => {
      if (dateFrom && entry.date < dateFrom) return false;
      if (dateTo && entry.date > dateTo) return false;
      return true;
    });
  }, [ledger, dateFrom, dateTo]);

  if (!contact || !ledger) {
    return (
      <AppShell>
        <div className="py-16 text-center">
          <p className="text-sm text-[var(--text-secondary)]">{t.common.noData}</p>
          <Link
            href="/debts"
            className="mt-4 inline-flex min-h-[44px] items-center rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white"
          >
            {t.common.back}
          </Link>
        </div>
      </AppShell>
    );
  }

  const perspectiveInput = {
    perspective: "owner" as const,
    contactKind: contact.kind,
    contactName: contact.name,
    ownerName: settings.ownerDisplayName,
    language: lang,
  };
  const meta = getLedgerPerspectiveMeta(perspectiveInput);

  const shareUrl = getContactShareUrl(contact);
  const nonZeroBalances = (
    Object.entries(ledger.balancesByCurrency) as [CurrencyCode, number][]
  ).filter(([, v]) => Math.abs(v) > 0.001);
  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  const handleCopyLink = async () => {
    const url = shareUrl || (await enableOrRefreshContactShare(contact.id));
    if (!url) return;
    await navigator.clipboard.writeText(url);
    showToast(t.common.copied);
  };

  const handleWhatsApp = async () => {
    const url = shareUrl || (await enableOrRefreshContactShare(contact.id));
    const wa = buildWhatsAppReminderUrl({
      phone: contact.phone,
      contactName: contact.name,
      ownerName: settings.ownerDisplayName,
      balancesByCurrency: ledger.balancesByCurrency,
      shareUrl: cloudUser ? url || undefined : undefined,
      language: lang,
    });
    window.open(wa, "_blank", "noopener,noreferrer");
  };

  const handleQuickSettle = (curr: CurrencyCode, balance: number) => {
    openQuickAddRef.current?.({
      type: balance > 0 ? "debt_received" : "debt_given",
      contactId: contact.id,
      amount: Math.abs(balance),
      currency: curr,
      title: isAr ? `تسديد كامل الرصيد — ${contact.name}` : `Full settlement — ${contact.name}`,
    });
  };

  return (
    <AppShell onOpenQuickAddRef={openQuickAddRef}>
      {/* A4 Classic 5-Column Print Table */}
      <PrintableStatement
        perspective="owner"
        contactKind={contact.kind}
        ownerName={settings.ownerDisplayName}
        contactName={contact.name}
        contactPhone={contact.phone}
        entries={filteredEntries}
        balancesByCurrency={ledger.balancesByCurrency}
        dateFrom={dateFrom}
        dateTo={dateTo}
        language={lang}
      />

      <div className="no-print space-y-5">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/debts"
            className="kanz-card inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold hover:bg-[var(--bg-muted)]"
          >
            <BackIcon className="h-4 w-4" />
            <span>{t.common.back}</span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="kanz-card inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold hover:bg-[var(--bg-muted)]"
            >
              <Printer className="h-4 w-4" />
              <span>{t.common.printPdf}</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteContact(true)}
              aria-label={`${t.common.delete}: ${contact.name}`}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-600 hover:bg-rose-500/20"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Contact Header & Dual-Perspective Explicit Balance Card */}
        <section className="kanz-card rounded-3xl p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <ContactAvatar name={contact.name} kind={contact.kind} size="lg" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-bold">{meta.pageTitle}</h1>
                  <span className="rounded-lg bg-[var(--bg-muted)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
                    {contact.kind === "company" ? t.debts.company : t.debts.individual}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-secondary)]">
                  {contact.phone && (
                    <span dir="ltr" className="tabular-nums inline-block [unicode-bidi:isolate]">
                      {contact.phone}
                    </span>
                  )}
                  {contact.companyRegNo && (
                    <span dir="ltr" className="inline-block [unicode-bidi:isolate]">
                      • {contact.companyRegNo}
                    </span>
                  )}
                  {contact.address && <span>• {contact.address}</span>}
                </div>
              </div>
            </div>

            <div className="flex w-full flex-wrap justify-end gap-2 sm:w-auto">
              {nonZeroBalances.length === 0 ? (
                <div className="flex items-center gap-2 rounded-2xl bg-emerald-500/12 px-4 py-2.5 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <div>
                    <p className="text-xs font-bold">
                      {getBalanceSummaryCopy(0, contact.defaultCurrency, perspectiveInput).badge}
                    </p>
                    <p className="text-[11px] opacity-80">
                      {getBalanceSummaryCopy(0, contact.defaultCurrency, perspectiveInput).detail}
                    </p>
                  </div>
                </div>
              ) : (
                nonZeroBalances.map(([curr, val]) => {
                  const summary = getBalanceSummaryCopy(val, curr, perspectiveInput, { hidden });
                  return (
                    <div
                      key={curr}
                      className={cn(
                        "w-full rounded-2xl border px-4 py-3 sm:w-auto sm:min-w-[230px]",
                        val > 0
                          ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                          : "border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-300"
                      )}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="rounded-lg bg-white/70 px-2 py-0.5 text-[11px] font-bold dark:bg-black/25">
                          {summary.badge}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleQuickSettle(curr, val)}
                          className="min-h-[28px] rounded-lg bg-white/85 px-2.5 py-0.5 text-[11px] font-bold text-slate-900 shadow-2xs transition hover:bg-white dark:bg-black/35 dark:text-white"
                        >
                          {isAr ? "تسديد كامل" : "Settle"}
                        </button>
                      </div>
                      <p className="tabular-nums mt-1.5 text-xl font-bold" dir="ltr">
                        {formatMoney(Math.abs(val), curr, { hidden, language: lang })}
                      </p>
                      <p className="mt-0.5 text-[11px] opacity-85">{summary.detail}</p>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Primary Debt Action Buttons (Explicit Wording: تسجيل عليه / تسجيل له وسداد) */}
          <div className="mt-5 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() =>
                openQuickAddRef.current?.({ type: "debt_given", contactId: contact.id })
              }
              className="flex min-h-[58px] flex-col items-center justify-center rounded-2xl bg-amber-600 px-3 py-2.5 text-center text-white shadow-md shadow-amber-600/20 transition hover:bg-amber-700 active:scale-[0.98]"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-bold sm:text-sm">
                <ArrowUpRight className="h-4 w-4" />
                {meta.ownerGaveActionTitle}
              </span>
              <span className="mt-0.5 text-[10px] text-amber-100/90">
                {meta.ownerGaveActionSub}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                openQuickAddRef.current?.({ type: "debt_received", contactId: contact.id })
              }
              className="flex min-h-[58px] flex-col items-center justify-center rounded-2xl bg-emerald-600 px-3 py-2.5 text-center text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700 active:scale-[0.98]"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-bold sm:text-sm">
                <ArrowDownLeft className="h-4 w-4" />
                {meta.ownerReceivedActionTitle}
              </span>
              <span className="mt-0.5 text-[10px] text-emerald-100/90">
                {meta.ownerReceivedActionSub}
              </span>
            </button>
          </div>
        </section>

        {/* Live Share Link Card */}
        <section className="kanz-card rounded-3xl border-emerald-500/25 bg-gradient-to-br from-emerald-500/8 to-transparent p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
                <Link2 className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold">{t.debts.liveLinkTitle}</h2>
                  {contact.shareEnabled && (
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold",
                        cloudUser
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                      )}
                    >
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          cloudUser ? "animate-pulse bg-emerald-500" : "bg-amber-500"
                        )}
                      />
                      {cloudUser ? t.common.liveBadge : t.common.localPreviewBadge}
                    </span>
                  )}
                </div>
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)]">
                  {t.debts.liveLinkDesc}
                </p>
              </div>
            </div>

            {!contact.shareEnabled ? (
              <button
                type="button"
                onClick={() => void enableOrRefreshContactShare(contact.id)}
                className="min-h-[44px] rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
              >
                {cloudUser
                  ? t.debts.enableLiveLink
                  : isAr
                    ? "معاينة صفحة العميل محلياً"
                    : "Preview Client Page Locally"}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void pauseContactShare(contact.id)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-500/20"
              >
                <PauseCircle className="h-4 w-4" />
                <span>{t.debts.pauseLiveLink}</span>
              </button>
            )}
          </div>

          {!cloudUser && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs">
              <p className="font-semibold text-amber-900 dark:text-amber-200">
                {isAr
                  ? "لتتمكن من إرسال الرابط الحي لعميلك وفتحه من هاتفه عبر الإنترنت، فعّل الحساب السحابي أولاً."
                  : "Sign in to a cloud account so your client can open this live link from their phone online."}
              </p>
              <button
                type="button"
                onClick={() => openAuthModal("register")}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700"
              >
                <Cloud className="h-4 w-4" />
                <span>{isAr ? "تفعيل الحساب السحابي" : "Enable Cloud Account"}</span>
              </button>
            </div>
          )}

          {contact.shareEnabled && shareUrl && (
            <div className="mt-4 space-y-3">
              <div className="flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2.5">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                <code className="flex-1 truncate text-xs text-[var(--text-secondary)]" dir="ltr">
                  {shareUrl}
                </code>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
                {cloudUser ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleCopyLink()}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <Copy className="h-4 w-4" />
                      <span>{t.common.copyLink}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleWhatsApp()}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#25D366] px-4 py-2 text-xs font-bold text-white hover:brightness-95"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>{t.common.shareWhatsApp}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowQr((v) => !v)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-2 text-xs font-bold hover:bg-[var(--bg-muted)]"
                    >
                      <QrCode className="h-4 w-4 text-emerald-600" />
                      <span>{isAr ? "باركود QR" : "QR Code"}</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      showToast(
                        isAr
                          ? "فعّل الحساب السحابي أولاً لإرسال الرابط الحي لعميلك عبر واتساب"
                          : "Enable your cloud account first to send a live WhatsApp link"
                      );
                      openAuthModal("register");
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/70 px-4 py-2 text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span>{t.common.shareWhatsApp}</span>
                  </button>
                )}

                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-2 text-xs font-bold hover:bg-[var(--bg-muted)]"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>{t.debts.previewLiveLink}</span>
                </a>

                <button
                  type="button"
                  onClick={async () => {
                    await enableOrRefreshContactShare(contact.id, { rotate: true });
                    showToast(
                      isAr
                        ? "تم توليد رابط جديد وإبطال الرابط القديم"
                        : "Rotated link; old link revoked"
                    );
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-2 text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>{t.debts.rotateLink}</span>
                </button>
              </div>

              {showQr && cloudUser && (
                <div className="animate-kanz-fade flex flex-col items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 text-center">
                  <QrCodeDisplay value={shareUrl} size={175} />
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">
                    {isAr
                      ? "اطلب من العميل مسح الرمز بكاميرا هاتفه لفتح كشف الحساب المباشر فوراً"
                      : "Let your client scan this code to open their live statement immediately"}
                  </p>
                </div>
              )}

              <label className="flex min-h-[40px] cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={contact.shareIncludeNotes}
                  onChange={(e) =>
                    void enableOrRefreshContactShare(contact.id, {
                      includeNotes: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded accent-emerald-600"
                />
                <span>{t.debts.includeNotesInLink}</span>
              </label>
            </div>
          )}
        </section>

        {/* Classic Responsive Accounting Ledger Table + Date Range Filter */}
        <section className="kanz-card rounded-3xl p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold">
              {t.debts.statementTitle} ({filteredEntries.length})
            </h2>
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
            perspective="owner"
            contactKind={contact.kind}
            contactName={contact.name}
            ownerName={settings.ownerDisplayName}
            entries={filteredEntries}
            balancesByCurrency={ledger.balancesByCurrency}
            language={lang}
            hidden={hidden}
            rawTxMap={txMap}
            onEditTx={(tx) => openQuickAddRef.current?.({ editTx: tx })}
            onDuplicateTx={(tx) =>
              openQuickAddRef.current?.({
                type: tx.type,
                contactId: tx.contactId,
                walletId: tx.walletId,
                amount: tx.amount,
                currency: tx.currency,
                title: tx.title,
              })
            }
            onDeleteTx={(id) => void deleteTransaction(id)}
          />
        </section>
      </div>

      <ConfirmSheet
        open={confirmDeleteContact}
        title={isAr ? `حذف حساب «${contact.name}»؟` : `Delete "${contact.name}"?`}
        description={
          isAr
            ? "سيتم حذف الحساب وإيقاف أي رابط مشاركة حي مرتبط به فوراً."
            : "This deletes the account and immediately revokes its live share link."
        }
        confirmLabel={t.common.delete}
        cancelLabel={t.common.cancel}
        onCancel={() => setConfirmDeleteContact(false)}
        onConfirm={async () => {
          setConfirmDeleteContact(false);
          await deleteContact(contact.id);
          router.push("/debts");
        }}
      />
    </AppShell>
  );
}
