"use client";

import React, { useRef, useState } from "react";
import {
  CheckCircle2,
  Cloud,
  Download,
  Eye,
  KeyRound,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useKanz } from "@/context/KanzProvider";
import { CloudAuthModal } from "@/components/auth/CloudAuthModal";
import { ALL_CURRENCY_CODES, CURRENCIES, type CurrencyCode } from "@/types/kanz";
import { formatDateTime } from "@/lib/utils";

export default function SettingsPage() {
  const {
    settings,
    t,
    cloudUser,
    syncStatus,
    updateSettings,
    toggleLanguage,
    toggleTheme,
    togglePrivacyMode,
    setPinLock,
    syncCloudNow,
    logoutCloud,
    exportEncryptedBackupFile,
    importEncryptedBackupFile,
    loadDemoData,
    clearDemoData,
    showToast,
  } = useKanz();

  const isAr = settings.language === "ar";
  const [ownerName, setOwnerName] = useState(settings.ownerDisplayName);
  const [usdRate, setUsdRate] = useState(String(settings.usdToIqdRate));
  const [newPin, setNewPin] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("register");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const rateNum = Number(usdRate);
    await updateSettings({
      ownerDisplayName: ownerName.trim() || "حسابي في كنز",
      usdToIqdRate: rateNum > 0 ? rateNum : 1500,
    });
    showToast(isAr ? "تم حفظ الإعدادات بنجاح" : "Settings saved");
  };

  const handleSetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(newPin)) {
      showToast(
        isAr
          ? "أدخل رمز PIN مكوّن من 4 إلى 6 أرقام فقط"
          : "Enter a 4 to 6 digit numeric PIN"
      );
      return;
    }
    await setPinLock(newPin);
    setNewPin("");
    showToast(isAr ? "تم تفعيل قفل التطبيق برمز PIN" : "PIN lock enabled");
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <h1 className="text-xl font-bold sm:text-2xl">{t.settings.title}</h1>

        {/* Zero-Knowledge Encryption Notice */}
        <div className="flex items-start gap-3 rounded-3xl border border-emerald-500/25 bg-emerald-500/8 p-4">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <p className="text-xs leading-relaxed text-emerald-900 dark:text-emerald-200">
            {t.settings.e2eeNotice}
          </p>
        </div>

        {/* Zero-Config Encrypted Cloud Account & Backup */}
        <section className="kanz-card rounded-3xl p-5">
          <div className="mb-4 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">
                {isAr ? "الحساب السحابي والمزامنة المشفّرة" : "Encrypted Cloud Account & Backup"}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {isAr
                  ? "يعمل مباشرةً بدون أي إعدادات — يحفظ بياناتك مشفّرة ويفعّل الروابط الحية لعملائك"
                  : "Works out of the box — auto-syncs encrypted backups & activates live client links"}
              </p>
            </div>
          </div>

          {cloudUser ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/8 p-4">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                  <div>
                    <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      {t.settings.connectedAs}
                    </p>
                    <p className="text-sm font-bold">{cloudUser.email}</p>
                    {settings.lastCloudSyncAt && (
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                        {isAr ? "آخر مزامنة مشفّرة:" : "Last encrypted sync:"}{" "}
                        {formatDateTime(settings.lastCloudSyncAt, settings.language)}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void logoutCloud()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-500/20"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{t.settings.signOut}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => void syncCloudNow()}
                disabled={syncStatus === "syncing"}
                className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${syncStatus === "syncing" ? "animate-spin" : ""}`} />
                <span>
                  {syncStatus === "syncing"
                    ? isAr
                      ? "جارٍ المزامنة..."
                      : "Syncing..."
                    : isAr
                      ? "مزامنة النسخة الاحتياطية السحابية الآن"
                      : "Sync Encrypted Cloud Backup Now"}
                </span>
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("register");
                  setAuthOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-xs font-bold text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-700"
              >
                <Cloud className="h-4 w-4" />
                <span>{isAr ? "إنشاء حساب سحابي مجاني" : "Create Free Cloud Account"}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  setAuthOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-5 py-3 text-xs font-bold transition hover:bg-[var(--bg-muted)]"
              >
                <LogIn className="h-4 w-4" />
                <span>{isAr ? "لدي حساب — تسجيل الدخول" : "Sign In to Existing Account"}</span>
              </button>
            </div>
          )}

          {/* Local Encrypted .kanz File Export & Import (Works with Drive / iCloud / Telegram) */}
          <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
            <p className="mb-2.5 text-xs font-semibold text-[var(--text-secondary)]">
              {isAr
                ? "نسخة احتياطية مشفّرة محمولة (.kanz — يمكنك حفظها في Google Drive أو iCloud أو تيليجرام)"
                : "Portable encrypted backup file (.kanz — save anywhere: Drive, iCloud, or locally)"}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void exportEncryptedBackupFile()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 px-3.5 py-2 text-xs font-bold hover:bg-[var(--bg-muted)]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t.settings.exportEncryptedFile}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 px-3.5 py-2 text-xs font-bold hover:bg-[var(--bg-muted)]"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{t.settings.importEncryptedFile}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".kanz,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void importEncryptedBackupFile(file);
                  e.target.value = "";
                }}
              />
            </div>
          </div>
        </section>

        {/* Identity & Currency */}
        <section className="kanz-card rounded-3xl p-5">
          <h2 className="mb-4 text-base font-bold">{t.settings.profileSection}</h2>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label htmlFor="owner-name" className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                {t.settings.ownerName}
              </label>
              <input
                id="owner-name"
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="base-curr" className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {t.settings.baseCurrency}
                </label>
                <select
                  id="base-curr"
                  value={settings.baseCurrency}
                  onChange={(e) => void updateSettings({ baseCurrency: e.target.value as CurrencyCode })}
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm outline-none"
                >
                  {ALL_CURRENCY_CODES.map((c) => (
                    <option key={c} value={c}>
                      {CURRENCIES[c].flag} {c} —{" "}
                      {isAr ? CURRENCIES[c].nameAr : CURRENCIES[c].nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="usd-rate" className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {t.settings.usdRate}
                </label>
                <input
                  id="usd-rate"
                  type="number"
                  step="any"
                  dir="ltr"
                  value={usdRate}
                  onChange={(e) => setUsdRate(e.target.value)}
                  className="tabular-nums w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm font-bold outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <button
              type="submit"
              className="rounded-2xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
            >
              {t.common.save}
            </button>
          </form>
        </section>

        {/* Appearance & Language */}
        <section className="kanz-card rounded-3xl p-5">
          <h2 className="mb-4 text-base font-bold">{t.settings.appearanceSection}</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => void toggleLanguage()}
              className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 px-4 py-3 text-sm font-bold hover:bg-[var(--bg-muted)]"
            >
              <span>{t.settings.language}</span>
              <span className="rounded-xl bg-emerald-600/12 px-2.5 py-1 text-xs text-emerald-700 dark:text-emerald-300">
                {isAr ? "العربية (RTL)" : "English (LTR)"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void toggleTheme()}
              className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 px-4 py-3 text-sm font-bold hover:bg-[var(--bg-muted)]"
            >
              <span>{t.settings.theme}</span>
              <span className="rounded-xl bg-emerald-600/12 px-2.5 py-1 text-xs text-emerald-700 dark:text-emerald-300">
                {settings.theme === "dark" ? t.settings.dark : t.settings.light}
              </span>
            </button>
          </div>
        </section>

        {/* Security & PIN Lock */}
        <section className="kanz-card rounded-3xl p-5">
          <div className="mb-4 flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-emerald-600" />
            <h2 className="text-base font-bold">{t.settings.securitySection}</h2>
          </div>

          <div className="space-y-4">
            <button
              type="button"
              onClick={() => void togglePrivacyMode()}
              className="flex w-full items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 px-4 py-3 text-sm font-bold hover:bg-[var(--bg-muted)]"
            >
              <span className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-amber-500" />
                {t.settings.privacyMask}
              </span>
              <span className="text-xs font-bold text-emerald-600">
                {settings.privacyMode ? "ON" : "OFF"}
              </span>
            </button>

            {settings.pinEnabled ? (
              <div className="flex items-center justify-between rounded-2xl border border-emerald-500/25 bg-emerald-500/8 p-3.5">
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  {t.settings.pinLock} — OK
                </span>
                <button
                  type="button"
                  onClick={() => void setPinLock(null)}
                  className="rounded-xl bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-500/25"
                >
                  {t.settings.disablePin}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSetPin} className="flex flex-wrap gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  dir="ltr"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
                  placeholder={t.settings.setPin}
                  className="tabular-nums flex-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  className="rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  {t.common.save}
                </button>
              </form>
            )}
          </div>
        </section>

        {/* Demo Data Helper */}
        <section className="kanz-card rounded-3xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-5 w-5 text-amber-500" />
              <div>
                <h2 className="text-sm font-bold">
                  {isAr ? "وضع الاستكشاف والبيانات التجريبية" : "Demo Data Explorer"}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {isAr
                    ? "جرّب جميع شاشات كنز والرسوم البيانية ببيانات واقعية أو صفّر الخزنة"
                    : "Preview Kanz charts & ledgers with realistic sample data or reset to clean vault"}
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void loadDemoData()}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2 text-xs font-bold hover:bg-[var(--bg-muted)]"
              >
                {isAr ? "تحميل بيانات تجريبية" : "Load Demo"}
              </button>
              <button
                type="button"
                onClick={() => void clearDemoData()}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{isAr ? "تصفير الخزنة" : "Reset Vault"}</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      <CloudAuthModal
        open={authOpen}
        initialMode={authMode}
        onClose={() => setAuthOpen(false)}
      />
    </AppShell>
  );
}
