"use client";

import React, { useRef, useState } from "react";
import {
  Cloud,
  CloudDownload,
  CloudUpload,
  Download,
  Eye,
  KeyRound,
  LogIn,
  LogOut,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useKanz } from "@/context/KanzProvider";
import { ALL_CURRENCY_CODES, CURRENCIES, type CurrencyCode } from "@/types/kanz";
import { formatDateTime } from "@/lib/utils";

export default function SettingsPage() {
  const {
    settings,
    t,
    cloudConfigured,
    cloudUser,
    googleDriveToken,
    updateSettings,
    toggleLanguage,
    toggleTheme,
    togglePrivacyMode,
    setPinLock,
    loginWithGoogle,
    logoutGoogle,
    backupToGoogleDriveNow,
    restoreFromGoogleDriveNow,
    exportEncryptedBackupFile,
    importEncryptedBackupFile,
    showToast,
  } = useKanz();

  const [ownerName, setOwnerName] = useState(settings.ownerDisplayName);
  const [usdRate, setUsdRate] = useState(String(settings.usdToIqdRate));
  const [newPin, setNewPin] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const rateNum = Number(usdRate);
    await updateSettings({
      ownerDisplayName: ownerName.trim() || "حسابي في كنز",
      usdToIqdRate: rateNum > 0 ? rateNum : 1500,
    });
    showToast(settings.language === "ar" ? "تم حفظ الإعدادات بنجاح" : "Settings saved");
  };

  const handleSetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(newPin)) {
      showToast(
        settings.language === "ar"
          ? "أدخل رمز PIN مكوّن من 4 إلى 6 أرقام فقط"
          : "Enter a 4 to 6 digit numeric PIN"
      );
      return;
    }
    await setPinLock(newPin);
    setNewPin("");
    showToast(settings.language === "ar" ? "تم تفعيل قفل التطبيق برمز PIN" : "PIN lock enabled");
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

        {/* Google Sign-In & Google Drive Encrypted Backup */}
        <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2.5">
            <Cloud className="h-5 w-5 text-emerald-600" />
            <h2 className="text-base font-bold">{t.settings.cloudSection}</h2>
          </div>

          {!cloudConfigured ? (
            <div className="rounded-2xl border border-amber-500/25 bg-amber-500/8 p-4">
              <p className="text-sm font-bold text-amber-800 dark:text-amber-300">
                {t.settings.localModeTitle}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                {t.settings.localModeDesc}
              </p>
            </div>
          ) : cloudUser ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--bg-muted)]/60 p-3.5">
                <div>
                  <p className="text-xs text-[var(--text-secondary)]">{t.settings.connectedAs}</p>
                  <p className="text-sm font-bold">{cloudUser.email}</p>
                  {settings.lastDriveBackupAt && (
                    <p className="mt-0.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                      {t.settings.lastDriveBackup}:{" "}
                      {formatDateTime(settings.lastDriveBackupAt, settings.language)}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void logoutGoogle()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-500/20"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{t.settings.signOut}</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void backupToGoogleDriveNow()}
                  disabled={!googleDriveToken}
                  className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CloudUpload className="h-4 w-4" />
                  <span>{t.settings.backupDriveNow}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void restoreFromGoogleDriveNow()}
                  disabled={!googleDriveToken}
                  className="inline-flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] px-4 py-2.5 text-xs font-semibold hover:bg-[var(--bg-muted)] disabled:opacity-50"
                >
                  <CloudDownload className="h-4 w-4" />
                  <span>{t.settings.restoreDriveNow}</span>
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void loginWithGoogle()}
              className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-700"
            >
              <LogIn className="h-4 w-4" />
              <span>{t.settings.signInGoogle}</span>
            </button>
          )}

          {/* Local Encrypted .kanz File Export & Import */}
          <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-4">
            <button
              type="button"
              onClick={() => void exportEncryptedBackupFile()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 px-3.5 py-2 text-xs font-semibold hover:bg-[var(--bg-muted)]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t.settings.exportEncryptedFile}</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 px-3.5 py-2 text-xs font-semibold hover:bg-[var(--bg-muted)]"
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
        </section>

        {/* Identity & Currency */}
        <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-xs">
          <h2 className="mb-4 text-base font-bold">{t.settings.profileSection}</h2>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                {t.settings.ownerName}
              </label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  {t.settings.baseCurrency}
                </label>
                <select
                  value={settings.baseCurrency}
                  onChange={(e) => void updateSettings({ baseCurrency: e.target.value as CurrencyCode })}
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm outline-none"
                >
                  {ALL_CURRENCY_CODES.map((c) => (
                    <option key={c} value={c}>
                      {CURRENCIES[c].flag} {c} —{" "}
                      {settings.language === "ar" ? CURRENCIES[c].nameAr : CURRENCIES[c].nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  {t.settings.usdRate}
                </label>
                <input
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
              className="rounded-2xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              {t.common.save}
            </button>
          </form>
        </section>

        {/* Appearance & Language */}
        <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-xs">
          <h2 className="mb-4 text-base font-bold">{t.settings.appearanceSection}</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => void toggleLanguage()}
              className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 px-4 py-3 text-sm font-semibold hover:bg-[var(--bg-muted)]"
            >
              <span>{t.settings.language}</span>
              <span className="rounded-xl bg-emerald-600/12 px-2.5 py-1 text-xs text-emerald-700 dark:text-emerald-300">
                {settings.language === "ar" ? "العربية (RTL)" : "English (LTR)"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void toggleTheme()}
              className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 px-4 py-3 text-sm font-semibold hover:bg-[var(--bg-muted)]"
            >
              <span>{t.settings.theme}</span>
              <span className="rounded-xl bg-emerald-600/12 px-2.5 py-1 text-xs text-emerald-700 dark:text-emerald-300">
                {settings.theme === "dark" ? t.settings.dark : t.settings.light}
              </span>
            </button>
          </div>
        </section>

        {/* Security & PIN Lock */}
        <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-emerald-600" />
            <h2 className="text-base font-bold">{t.settings.securitySection}</h2>
          </div>

          <div className="space-y-4">
            <button
              type="button"
              onClick={() => void togglePrivacyMode()}
              className="flex w-full items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 px-4 py-3 text-sm font-semibold hover:bg-[var(--bg-muted)]"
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
                  className="rounded-xl bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-500/25"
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
                  className="rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  {t.common.save}
                </button>
              </form>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
