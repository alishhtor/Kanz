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
  Copy,
  ExternalLink,
  Link2,
  Lock,
  MessageCircle,
  PauseCircle,
  Pencil,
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
import { ContactAvatar } from "@/components/ui/CategoryIcon";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { QrCodeDisplay } from "@/components/ui/QrCodeDisplay";
import { cn, formatShortDate } from "@/lib/utils";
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

  const isAr = settings.language === "ar";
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

  if (!contact || !ledger) {
    return (
      <AppShell>
        <div className="py-16 text-center">
          <p className="text-sm text-[var(--text-secondary)]">{t.common.noData}</p>
          <Link
            href="/debts"
            className="mt-4 inline-block rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white"
          >
            {t.common.back}
          </Link>
        </div>
      </AppShell>
    );
  }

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
      shareUrl: url || undefined,
      language: settings.language,
    });
    window.open(wa, "_blank", "noopener,noreferrer");
  };

  const handleQuickSettle = (curr: CurrencyCode, balance: number) => {
    // balance > 0: لك عنده -> لتسديده نسجل "استلمت" بنفس المبلغ
    // balance < 0: عليك له -> لتسديده نسجل "أعطيت" بنفس المبلغ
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
      <div className="space-y-5">
        {/* Top Action Bar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/debts"
            className="kanz-card inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold hover:bg-[var(--bg-muted)]"
          >
            <BackIcon className="h-4 w-4" />
            <span>{t.common.back}</span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="kanz-card inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold hover:bg-[var(--bg-muted)]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>{t.common.printPdf}</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteContact(true)}
              className="inline-flex items-center gap-1 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Contact Header & Balance Card */}
        <section className="print-card kanz-card rounded-3xl p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <ContactAvatar name={contact.name} kind={contact.kind} size="lg" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-bold">{contact.name}</h1>
                  <span className="rounded-lg bg-[var(--bg-muted)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
                    {contact.kind === "company" ? t.debts.company : t.debts.individual}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {[contact.phone, contact.companyRegNo, contact.address].filter(Boolean).join(" • ") ||
                    t.debts.statementTitle}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              {nonZeroBalances.length === 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-2xl bg-emerald-500/12 px-4 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  {t.debts.settledLabel}
                </span>
              ) : (
                nonZeroBalances.map(([curr, val]) => (
                  <div
                    key={curr}
                    className={cn(
                      "rounded-2xl px-4 py-2.5",
                      val > 0
                        ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                        : "bg-rose-500/12 text-rose-700 dark:text-rose-300"
                    )}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-[11px] font-bold">
                        {val > 0 ? t.debts.owedToYouLabel : t.debts.youOweLabel}
                      </p>
                      <button
                        type="button"
                        onClick={() => handleQuickSettle(curr, val)}
                        className="no-print rounded-lg bg-white/70 px-2 py-0.5 text-[10px] font-bold text-slate-900 shadow-2xs transition hover:bg-white dark:bg-black/30 dark:text-white"
                      >
                        {isAr ? "تسديد كامل" : "Settle"}
                      </button>
                    </div>
                    <p
                      className={cn("tabular-nums mt-0.5 text-lg font-bold", hidden && "privacy-blur")}
                      dir="ltr"
                    >
                      {formatMoney(Math.abs(val), curr)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Primary Debt Action Buttons */}
          <div className="no-print mt-5 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => openQuickAddRef.current?.({ type: "debt_given", contactId: contact.id })}
              className="flex items-center justify-center gap-2 rounded-2xl bg-amber-600 px-4 py-3.5 text-xs font-bold text-white shadow-md shadow-amber-600/20 transition hover:bg-amber-700 active:scale-[0.98] sm:text-sm"
            >
              <ArrowUpRight className="h-4 w-4" />
              <span>{t.debts.gaveBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => openQuickAddRef.current?.({ type: "debt_received", contactId: contact.id })}
              className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3.5 text-xs font-bold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700 active:scale-[0.98] sm:text-sm"
            >
              <ArrowDownLeft className="h-4 w-4" />
              <span>{t.debts.receivedBtn}</span>
            </button>
          </div>
        </section>

        {/* Encrypted Live Share Link + QR Code Card */}
        <section className="no-print kanz-card rounded-3xl border-emerald-500/25 bg-gradient-to-br from-emerald-500/8 to-transparent p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
                <Link2 className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold">{t.debts.liveLinkTitle}</h2>
                  {contact.shareEnabled && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                      {t.common.liveBadge}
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
                className="rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
              >
                {t.debts.enableLiveLink}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void pauseContactShare(contact.id)}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-500/20"
              >
                <PauseCircle className="h-4 w-4" />
                <span>{t.debts.pauseLiveLink}</span>
              </button>
            )}
          </div>

          {contact.shareEnabled && shareUrl && (
            <div className="mt-4 space-y-3">
              <div className="flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2.5">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                <code className="flex-1 truncate text-xs text-[var(--text-secondary)]" dir="ltr">
                  {shareUrl}
                </code>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>{t.common.copyLink}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleWhatsApp()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-3.5 py-2 text-xs font-bold text-white hover:brightness-95"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>{t.common.shareWhatsApp}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowQr((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-bold hover:bg-[var(--bg-muted)]"
                >
                  <QrCode className="h-3.5 w-3.5 text-emerald-600" />
                  <span>{isAr ? "باركود QR للمسح المباشر" : "Show QR Code"}</span>
                </button>

                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-bold hover:bg-[var(--bg-muted)]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{t.debts.previewLiveLink}</span>
                </a>

                <button
                  type="button"
                  onClick={async () => {
                    await enableOrRefreshContactShare(contact.id, { rotate: true });
                    showToast(
                      isAr
                        ? "تم توليد رابط ومفتاح تشفير جديدين وإبطال القديم"
                        : "Rotated link & key; old link revoked"
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{t.debts.rotateLink}</span>
                </button>
              </div>

              {showQr && (
                <div className="animate-kanz-fade flex flex-col items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 text-center">
                  <QrCodeDisplay value={shareUrl} size={175} />
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">
                    {isAr
                      ? "اطلب من العميل مسح الرمز بكاميرا هاتفه لفتح كشف الحساب الحي والمشفّر فوراً"
                      : "Let your client scan this code to open their live encrypted statement immediately"}
                  </p>
                </div>
              )}

              <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={contact.shareIncludeNotes}
                  onChange={(e) =>
                    void enableOrRefreshContactShare(contact.id, {
                      includeNotes: e.target.checked,
                    })
                  }
                  className="rounded accent-emerald-600"
                />
                <span>{t.debts.includeNotesInLink}</span>
              </label>

              {!cloudUser && (
                <p className="rounded-xl bg-amber-500/12 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                  {isAr
                    ? "ملاحظة: أنت حالياً بوضع الخزنة المحلية — لتفعيل فتح الرابط من هواتف عملائك عبر الإنترنت، سجّل الدخول من زر «تسجيل الدخول» أعلى الصفحة (مجاناً خلال 10 ثوانٍ)."
                    : "Tip: Sign in to your free encrypted cloud account (top bar) so clients can open this live link from any phone worldwide."}
                </p>
              )}
            </div>
          )}
        </section>

        {/* Ledger Entries Statement */}
        <section className="print-card kanz-card rounded-3xl p-5">
          <h2 className="mb-4 text-base font-bold">{t.debts.statementTitle}</h2>

          {ledger.entries.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--text-secondary)]">{t.common.noData}</p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {ledger.entries.map((entry) => {
                const rawTx = txMap.get(entry.id);
                const isGave = entry.type === "debt_given";
                return (
                  <div key={entry.id} className="flex items-start justify-between gap-3 py-3.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            "rounded-lg px-2 py-0.5 text-[10px] font-bold",
                            isGave
                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                              : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          )}
                        >
                          {isGave ? t.debts.gaveBtn : t.debts.receivedBtn}
                        </span>
                        <span className="text-xs text-[var(--text-secondary)]">
                          {formatShortDate(entry.date, settings.language)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-bold">{entry.title}</p>
                      {rawTx?.notes && (
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                          {rawTx.isPrivateNote && <Lock className="h-3 w-3 text-amber-500" />}
                          <span>{rawTx.notes}</span>
                        </p>
                      )}
                      {entry.dueDate && (
                        <p className="mt-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                          {t.common.dueDate}: {formatShortDate(entry.dueDate, settings.language)}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <div className="text-end">
                        <p
                          dir="ltr"
                          className={cn(
                            "tabular-nums text-sm font-bold",
                            isGave
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-emerald-600 dark:text-emerald-400",
                            hidden && "privacy-blur"
                          )}
                        >
                          {isGave ? "+" : "-"}
                          {formatMoney(entry.amount, entry.currency)}
                        </p>
                        <p
                          className={cn(
                            "tabular-nums text-[11px] text-[var(--text-secondary)]",
                            hidden && "privacy-blur"
                          )}
                          dir="ltr"
                        >
                          {t.debts.runningBalance}:{" "}
                          {formatMoney(entry.runningBalance, entry.currency, { signed: true })}
                        </p>
                      </div>
                      {rawTx && (
                        <button
                          type="button"
                          onClick={() => openQuickAddRef.current?.({ editTx: rawTx })}
                          className="no-print rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-emerald-600"
                          aria-label={t.common.edit}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void deleteTransaction(entry.id)}
                        className="no-print rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-rose-500/10 hover:text-rose-500"
                        aria-label={t.common.delete}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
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
