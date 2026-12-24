"use client";

import React, { useRef, useState } from "react";
import {
  CheckCircle2,
  Cloud,
  Download,
  Eye,
  Fingerprint,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useKanz } from "@/context/KanzProvider";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { ALL_CURRENCY_CODES, CURRENCIES, type AppTheme, type AutoLockMinutes, type CurrencyCode } from "@/types/kanz";
import { cn, formatDateTime, getPasswordStrength } from "@/lib/utils";

export default function SettingsPage() {
  const {
    settings,
    t,
    cloudUser,
    syncStatus,
    biometricSupported,
    openAuthModal,
    updateSettings,
    togglePrivacyMode,
    enablePinLock,
    disablePinLock,
    enableBiometricUnlock,
    disableBiometricUnlock,
    syncCloudNow,
    logoutCloud,
    exportEncryptedBackupFile,
    importEncryptedBackupFile,
    loadDemoData,
    resetVaultConfirmed,
    showToast,
  } = useKanz();

  const isAr = settings.language === "ar";
  const [ownerName, setOwnerName] = useState(settings.ownerDisplayName);
  const [usdRate, setUsdRate] = useState(String(settings.usdToIqdRate));

  // PIN states
  const [newPin, setNewPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [disablePinModalOpen, setDisablePinModalOpen] = useState(false);
  const [currentPinInput, setCurrentPinInput] = useState("");
  const [disablePinError, setDisablePinError] = useState<string | null>(null);

  // Password-protected .kanz backup states
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportPass, setExportPass] = useState("");
  const [exportPassConfirm, setExportPassConfirm] = useState("");
  const [exportErr, setExportErr] = useState<string | null>(null);

  const [pendingImportFile, setPendingImportFile] = useState<File | null>(null);
  const [importPass, setImportPass] = useState("");
  const [importErr, setImportErr] = useState<string | null>(null);

  // Password-verified vault reset states
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetSecretInput, setResetSecretInput] = useState("");
  const [resetErr, setResetErr] = useState<string | null>(null);
  const [resetLoading, setResetLoading] = useState(false);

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

  const handleEnablePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    const res = await enablePinLock(newPin);
    if (!res.ok) {
      setPinError(res.error || t.settings.wrongPin);
      return;
    }
    setNewPin("");
    showToast(isAr ? "تم تفعيل قفل التطبيق برمز PIN بنجاح" : "PIN lock enabled");
  };

  const handleConfirmDisablePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setDisablePinError(null);
    const res = await disablePinLock(currentPinInput);
    if (!res.ok) {
      setDisablePinError(res.error || t.settings.wrongPin);
      setCurrentPinInput("");
      return;
    }
    setCurrentPinInput("");
    setDisablePinModalOpen(false);
    showToast(isAr ? "تم إلغاء قفل التطبيق" : "PIN lock disabled");
  };

  const handleExportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setExportErr(null);
    if (exportPass.length < 10) {
      setExportErr(
        isAr
          ? "أدخل كلمة مرور قوية من 10 أحرف على الأقل"
          : "Enter a strong password of at least 10 characters"
      );
      return;
    }
    if (exportPass !== exportPassConfirm) {
      setExportErr(isAr ? "كلمتا المرور غير متطابقتين" : "Passwords do not match");
      return;
    }
    const res = await exportEncryptedBackupFile(exportPass);
    if (!res.ok) {
      setExportErr(res.error || "Export failed");
      return;
    }
    setExportPass("");
    setExportPassConfirm("");
    setExportModalOpen(false);
  };

  const exportStrength = getPasswordStrength(exportPass);
  const strengthLabels = isAr
    ? ["", "ضعيفة", "متوسطة", "جيدة", "قوية جداً"]
    : ["", "Weak", "Fair", "Good", "Strong"];
  const strengthColors = ["", "bg-rose-500", "bg-amber-500", "bg-emerald-500", "bg-emerald-600"];

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingImportFile) return;
    setImportErr(null);
    const res = await importEncryptedBackupFile(pendingImportFile, importPass);
    if (!res.ok) {
      setImportErr(res.error || "Import failed");
      return;
    }
    setPendingImportFile(null);
    setImportPass("");
  };

  const handleConfirmVaultReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetErr(null);

    if (!cloudUser && !settings.pinEnabled) {
      const expected = isAr ? "تصفير" : "RESET";
      if (resetSecretInput.trim().toUpperCase() !== expected.toUpperCase()) {
        setResetErr(
          isAr ? `اكتب كلمة «${expected}» للتأكيد` : `Type "${expected}" to confirm`
        );
        return;
      }
    }

    setResetLoading(true);
    try {
      const res = await resetVaultConfirmed(resetSecretInput);
      if (!res.ok) {
        setResetErr(res.error || (isAr ? "فشل التحقق" : "Verification failed"));
        return;
      }
      setResetSecretInput("");
      setResetModalOpen(false);
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <h1 className="text-xl font-bold sm:text-2xl">{t.settings.title}</h1>

        {/* Clear, Honest Encryption Architecture Notice */}
        <div className="flex items-start gap-3 rounded-3xl border border-emerald-500/25 bg-emerald-500/8 p-4">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <p className="text-xs leading-relaxed text-emerald-900 dark:text-emerald-200">
            {t.settings.e2eeNotice}
          </p>
        </div>

        {/* Cloud Account & Encrypted Backups */}
        <section className="kanz-card rounded-3xl p-5">
          <div className="mb-4 flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">
                {isAr ? "الحساب السحابي والمزامنة" : "Cloud Account & Sync"}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {isAr
                  ? "مزامنة مشفّرة بين أجهزتك وتفعيل روابط كشوفات الحساب الحية لعملائك"
                  : "Encrypted sync across your devices and live online client links"}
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
                        {isAr ? "آخر مزامنة:" : "Last sync:"}{" "}
                        {formatDateTime(settings.lastCloudSyncAt, settings.language)}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void logoutCloud()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-500/20"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{t.settings.signOut}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => void syncCloudNow()}
                disabled={syncStatus === "syncing"}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${syncStatus === "syncing" ? "animate-spin" : ""}`} />
                <span>
                  {syncStatus === "syncing"
                    ? isAr
                      ? "جارٍ المزامنة..."
                      : "Syncing..."
                    : isAr
                      ? "مزامنة السحابة الآن"
                      : "Sync Cloud Backup Now"}
                </span>
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => openAuthModal("register")}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-xs font-bold text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-700"
              >
                <Cloud className="h-4 w-4" />
                <span>{isAr ? "إنشاء حساب سحابي" : "Create Cloud Account"}</span>
              </button>
              <button
                type="button"
                onClick={() => openAuthModal("login")}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-5 py-3 text-xs font-bold transition hover:bg-[var(--bg-muted)]"
              >
                <LogIn className="h-4 w-4" />
                <span>{isAr ? "تسجيل الدخول لحساب حالي" : "Sign In"}</span>
              </button>
            </div>
          )}

          {/* Password-Protected Portable .kanz Backup */}
          <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
            <p className="mb-2.5 text-xs font-semibold text-[var(--text-secondary)]">
              {isAr
                ? "نسخة احتياطية مشفّرة بكلمة مرور (.kanz — لا يمكن فتحها إلا بكلمة المرور التي تحددها)"
                : "Password-protected backup file (.kanz — encrypted with a password you choose)"}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setExportPass("");
                  setExportPassConfirm("");
                  setExportErr(null);
                  setExportModalOpen(true);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 px-4 py-2 text-xs font-bold hover:bg-[var(--bg-muted)]"
              >
                <Download className="h-4 w-4" />
                <span>{t.settings.exportEncryptedFile}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 px-4 py-2 text-xs font-bold hover:bg-[var(--bg-muted)]"
              >
                <Upload className="h-4 w-4" />
                <span>{t.settings.importEncryptedFile}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".kanz,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    setPendingImportFile(file);
                    setImportPass("");
                    setImportErr(null);
                  }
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
                className="min-h-[44px] w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
              />
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                {t.settings.ownerNameHint}
              </p>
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
                  className="min-h-[44px] w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm outline-none"
                >
                  {ALL_CURRENCY_CODES.map((c) => (
                    <option key={c} value={c}>
                      {c} — {isAr ? CURRENCIES[c].nameAr : CURRENCIES[c].nameEn}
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
                  className="tabular-nums min-h-[44px] w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm font-bold outline-none focus:border-emerald-500"
                />
                <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                  <span dir="ltr" className="tabular-nums inline-block [unicode-bidi:isolate]">
                    1 USD = {(Number(usdRate) || 1500).toLocaleString("en-US")} IQD
                  </span>
                </p>
              </div>
            </div>

            <button
              type="submit"
              className="min-h-[44px] rounded-2xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
            >
              {t.common.save}
            </button>
          </form>
        </section>

        {/* Appearance & Language (مع خيار المظهر التلقائي حسب النظام 2026) */}
        <section className="kanz-card rounded-3xl p-5">
          <h2 className="mb-4 text-base font-bold">{t.settings.appearanceSection}</h2>
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold">{t.settings.language}</span>
              <div className="inline-flex rounded-2xl bg-[var(--bg-muted)] p-1">
                <button
                  type="button"
                  onClick={() => void updateSettings({ language: "ar" })}
                  className={cn(
                    "min-h-[40px] rounded-xl px-4 py-1.5 text-xs font-bold transition",
                    settings.language === "ar"
                      ? "bg-[var(--bg-card)] text-emerald-600 shadow-xs dark:text-emerald-400"
                      : "text-[var(--text-secondary)]"
                  )}
                >
                  العربية
                </button>
                <button
                  type="button"
                  onClick={() => void updateSettings({ language: "en" })}
                  className={cn(
                    "min-h-[40px] rounded-xl px-4 py-1.5 text-xs font-bold transition",
                    settings.language === "en"
                      ? "bg-[var(--bg-card)] text-emerald-600 shadow-xs dark:text-emerald-400"
                      : "text-[var(--text-secondary)]"
                  )}
                >
                  English
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-4">
              <span className="text-sm font-bold">{t.settings.theme}</span>
              <div className="inline-flex rounded-2xl bg-[var(--bg-muted)] p-1">
                {(
                  [
                    { id: "system", label: isAr ? "تلقائي (الجهاز)" : "System" },
                    { id: "light", label: t.settings.light },
                    { id: "dark", label: t.settings.dark },
                  ] as Array<{ id: AppTheme; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => void updateSettings({ theme: opt.id })}
                    className={cn(
                      "min-h-[40px] rounded-xl px-3.5 py-1.5 text-xs font-bold transition",
                      settings.theme === opt.id
                        ? "bg-[var(--bg-card)] text-emerald-600 shadow-xs dark:text-emerald-400"
                        : "text-[var(--text-secondary)]"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Security & Hardened 6-Digit PIN Lock */}
        <section className="kanz-card rounded-3xl p-5">
          <div className="mb-4 flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-emerald-600" />
            <h2 className="text-base font-bold">{t.settings.securitySection}</h2>
          </div>

          <div className="space-y-4">
            <button
              type="button"
              role="switch"
              aria-checked={settings.privacyMode}
              onClick={() => void togglePrivacyMode()}
              className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 px-4 py-3 text-start text-sm font-bold hover:bg-[var(--bg-muted)]"
            >
              <span className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-amber-500" />
                <span>{t.settings.privacyMask}</span>
              </span>
              <span
                className={cn(
                  "rounded-xl px-3 py-1 text-xs font-bold",
                  settings.privacyMode
                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    : "bg-[var(--bg-card)] text-[var(--text-secondary)]"
                )}
              >
                {settings.privacyMode ? t.common.enabled : t.common.disabled}
              </span>
            </button>

            {settings.pinEnabled ? (
              <div className="space-y-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/8 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Lock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      {isAr ? "قفل التطبيق مفعّل" : "App PIN Lock Enabled"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentPinInput("");
                      setDisablePinError(null);
                      setDisablePinModalOpen(true);
                    }}
                    className="min-h-[44px] rounded-xl bg-rose-500/15 px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-500/25"
                  >
                    {t.settings.disablePin}
                  </button>
                </div>

                {/* إعداد القفل التلقائي عند الخمول أو مغادرة التبويب */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-emerald-500/15 pt-3">
                  <label htmlFor="autolock-select" className="text-xs font-semibold text-[var(--text-secondary)]">
                    {isAr ? "القفل التلقائي عند الخمول" : "Auto-Lock Timeout"}
                  </label>
                  <select
                    id="autolock-select"
                    value={String(settings.autoLockMinutes ?? 1)}
                    onChange={(e) =>
                      void updateSettings({
                        autoLockMinutes: Number(e.target.value) as AutoLockMinutes,
                      })
                    }
                    className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-bold outline-none"
                  >
                    <option value="0">{isAr ? "فوراً عند مغادرة التبويب" : "Immediately on tab leave"}</option>
                    <option value="1">{isAr ? "بعد دقيقة واحدة" : "After 1 minute"}</option>
                    <option value="5">{isAr ? "بعد 5 دقائق" : "After 5 minutes"}</option>
                    <option value="15">{isAr ? "بعد 15 دقيقة" : "After 15 minutes"}</option>
                  </select>
                </div>

                {/* الفتح السريع بالبصمة / Face ID (WebAuthn) على الأجهزة الداعمة */}
                {biometricSupported && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-emerald-500/15 pt-3">
                    <div className="flex items-center gap-2">
                      <Fingerprint className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {isAr ? "الفتح السريع بالبصمة / Face ID" : "Biometric / Face ID Unlock"}
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(settings.biometricEnabled)}
                      onClick={async () => {
                        if (settings.biometricEnabled) {
                          await disableBiometricUnlock();
                          showToast(isAr ? "تم إيقاف الفتح بالبصمة" : "Biometric unlock disabled");
                        } else {
                          const res = await enableBiometricUnlock();
                          if (res.ok) {
                            showToast(
                              isAr
                                ? "تم تفعيل الفتح السريع بالبصمة بنجاح"
                                : "Biometric unlock enabled"
                            );
                          } else if (res.error) {
                            showToast(res.error);
                          }
                        }
                      }}
                      className={cn(
                        "min-h-[40px] rounded-xl px-3.5 py-1.5 text-xs font-bold transition",
                        settings.biometricEnabled
                          ? "bg-emerald-600 text-white hover:bg-emerald-700"
                          : "border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                      )}
                    >
                      {settings.biometricEnabled ? t.common.enabled : isAr ? "تفعيل البصمة" : "Enable"}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handleEnablePin} className="space-y-2">
                <label htmlFor="pin-setup-input" className="block text-xs font-semibold text-[var(--text-secondary)]">
                  {t.settings.setPin}
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    id="pin-setup-input"
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={6}
                    dir="ltr"
                    value={newPin}
                    onChange={(e) => {
                      setNewPin(e.target.value.replace(/\D/g, ""));
                      if (pinError) setPinError(null);
                    }}
                    placeholder="••••••"
                    className="tabular-nums min-h-[44px] flex-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] rounded-2xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    {t.common.save}
                  </button>
                </div>
                {pinError && <p className="text-xs font-semibold text-rose-500">{pinError}</p>}
              </form>
            )}
          </div>
        </section>

        {/* Vault Management & Danger Zone — إخفاء البيانات التجريبية عند تسجيل الدخول بحساب حقيقي */}
        <section className="kanz-card rounded-3xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {cloudUser ? (
                <Trash2 className="h-5 w-5 text-rose-500" />
              ) : (
                <Sparkles className="h-5 w-5 text-amber-500" />
              )}
              <div>
                <h2 className="text-sm font-bold">
                  {cloudUser
                    ? isAr
                      ? "تصفير الخزنة (منطقة الخطر)"
                      : "Reset Vault (Danger Zone)"
                    : isAr
                      ? "بيانات تجريبية وتصفير الخزنة"
                      : "Demo Data & Vault Reset"}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {cloudUser
                    ? isAr
                      ? "يمسح جميع الحركات والديون والروابط المشتركة ويتطلب كتابة كلمة مرور حسابك للتأكيد"
                      : "Clears all transactions, debts, and shared links — requires your account password"
                    : isAr
                      ? "جرّب جميع شاشات كنز والرسوم البيانية ببيانات تجريبية أو صفّر الخزنة للبدء من جديد"
                      : "Explore all screens with sample data or reset to a clean vault"}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {!cloudUser && (
                <button
                  type="button"
                  onClick={() => void loadDemoData()}
                  className="min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-4 py-2 text-xs font-bold hover:bg-[var(--bg-muted)]"
                >
                  {isAr ? "تحميل بيانات تجريبية" : "Load Demo"}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setResetSecretInput("");
                  setResetErr(null);
                  setResetModalOpen(true);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{isAr ? "تصفير الخزنة" : "Reset Vault"}</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Verify Current PIN Modal before Disabling */}
      <ModalDialog
        open={disablePinModalOpen}
        onClose={() => setDisablePinModalOpen(false)}
        titleLabel={t.settings.disablePin}
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleConfirmDisablePin} className="space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold">{t.settings.disablePin}</h3>
            <button
              type="button"
              onClick={() => setDisablePinModalOpen(false)}
              aria-label={t.common.close}
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-muted)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            {isAr
              ? "أدخل رمز الـ PIN الحالي لتأكيد إلغاء قفل التطبيق."
              : "Enter your current PIN to confirm disabling app lock."}
          </p>
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            dir="ltr"
            maxLength={6}
            required
            aria-label={isAr ? "رمز الـ PIN الحالي" : "Current PIN"}
            value={currentPinInput}
            onChange={(e) => setCurrentPinInput(e.target.value.replace(/\D/g, ""))}
            placeholder="••••••"
            className="tabular-nums min-h-[48px] w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-4 text-center text-lg font-bold tracking-widest outline-none focus:border-emerald-500"
          />
          {disablePinError && (
            <p className="text-xs font-bold text-rose-500">{disablePinError}</p>
          )}
          <button
            type="submit"
            className="min-h-[46px] w-full rounded-2xl bg-rose-600 py-3 text-xs font-bold text-white hover:bg-rose-700"
          >
            {t.settings.disablePin}
          </button>
        </form>
      </ModalDialog>

      {/* Password-Protected .kanz Export Modal */}
      <ModalDialog
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        titleLabel={t.settings.exportEncryptedFile}
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleExportSubmit} className="space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold">{t.settings.exportEncryptedFile}</h3>
            <button
              type="button"
              onClick={() => setExportModalOpen(false)}
              aria-label={t.common.close}
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-muted)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            {isAr
              ? "اختر كلمة مرور لتشفير ملف النسخة الاحتياطية. ستحتاج نفس كلمة المرور لاحقاً عند استيراد الملف."
              : "Choose a password to encrypt this backup file. You will need the same password to restore it."}
          </p>
          <div className="space-y-2.5">
            <input
              type="password"
              autoComplete="new-password"
              dir="ltr"
              required
              minLength={10}
              aria-label={isAr ? "كلمة مرور النسخة الاحتياطية" : "Backup password"}
              value={exportPass}
              onChange={(e) => setExportPass(e.target.value)}
              placeholder={isAr ? "كلمة مرور قوية (10 أحرف فأكثر)" : "Strong password (10+ chars)"}
              className="min-h-[44px] w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 text-sm outline-none focus:border-emerald-500"
            />
            {exportPass.length > 0 && (
              <div className="space-y-1">
                <div className="grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((level) => (
                    <span
                      key={level}
                      className={cn(
                        "h-1.5 rounded-full transition-all",
                        exportStrength >= level
                          ? strengthColors[exportStrength]
                          : "bg-[var(--border-subtle)]"
                      )}
                    />
                  ))}
                </div>
                <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  {isAr ? "قوة كلمة المرور:" : "Strength:"} {strengthLabels[exportStrength]}
                </p>
              </div>
            )}
            <input
              type="password"
              autoComplete="new-password"
              dir="ltr"
              required
              minLength={10}
              aria-label={isAr ? "تأكيد كلمة المرور" : "Confirm password"}
              value={exportPassConfirm}
              onChange={(e) => setExportPassConfirm(e.target.value)}
              placeholder={isAr ? "تأكيد كلمة المرور" : "Confirm password"}
              className="min-h-[44px] w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 text-sm outline-none focus:border-emerald-500"
            />
          </div>
          {exportErr && <p className="text-xs font-bold text-rose-500">{exportErr}</p>}
          <button
            type="submit"
            className="min-h-[46px] w-full rounded-2xl bg-emerald-600 py-3 text-xs font-bold text-white hover:bg-emerald-700"
          >
            {isAr ? "تشفير وتنزيل الملف" : "Encrypt & Download"}
          </button>
        </form>
      </ModalDialog>

      {/* Password-Protected .kanz Import Modal */}
      <ModalDialog
        open={Boolean(pendingImportFile)}
        onClose={() => setPendingImportFile(null)}
        titleLabel={t.settings.importEncryptedFile}
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleImportSubmit} className="space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold">{t.settings.importEncryptedFile}</h3>
            <button
              type="button"
              onClick={() => setPendingImportFile(null)}
              aria-label={t.common.close}
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-muted)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            {isAr
              ? `أدخل كلمة المرور لفك تشفير الملف: ${pendingImportFile?.name || ""}`
              : `Enter password to decrypt: ${pendingImportFile?.name || ""}`}
          </p>
          <input
            type="password"
            autoComplete="off"
            dir="ltr"
            required
            aria-label={isAr ? "كلمة مرور فك التشفير" : "Decryption password"}
            value={importPass}
            onChange={(e) => setImportPass(e.target.value)}
            placeholder="••••••••"
            className="min-h-[44px] w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 text-sm outline-none focus:border-emerald-500"
          />
          {importErr && <p className="text-xs font-bold text-rose-500">{importErr}</p>}
          <button
            type="submit"
            className="min-h-[46px] w-full rounded-2xl bg-emerald-600 py-3 text-xs font-bold text-white hover:bg-emerald-700"
          >
            {isAr ? "فك التشفير واستيراد البيانات" : "Decrypt & Import"}
          </button>
        </form>
      </ModalDialog>

      {/* Password / PIN Confirmed Vault Reset Modal */}
      <ModalDialog
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        titleLabel={isAr ? "تأكيد تصفير الخزنة" : "Confirm Vault Reset"}
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleConfirmVaultReset} className="space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-rose-600 dark:text-rose-400">
              {isAr ? "تأكيد تصفير الخزنة" : "Confirm Vault Reset"}
            </h3>
            <button
              type="button"
              onClick={() => setResetModalOpen(false)}
              aria-label={t.common.close}
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-muted)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            {cloudUser
              ? isAr
                ? `سيتم مسح جميع الحركات والديون والروابط الحية نهائياً. أدخل كلمة مرور حسابك (${cloudUser.email}) للتأكيد:`
                : `This permanently clears all transactions, debts, and live links. Enter your account password (${cloudUser.email}) to confirm:`
              : settings.pinEnabled
                ? isAr
                  ? "سيتم مسح جميع البيانات المحلية نهائياً. أدخل رمز الـ PIN الحالي للتأكيد:"
                  : "This permanently clears all local data. Enter your current PIN to confirm:"
                : isAr
                  ? "سيتم مسح جميع البيانات المحلية نهائياً. اكتب كلمة «تصفير» في الحقل أدناه للتأكيد:"
                  : 'This permanently clears all local data. Type "RESET" below to confirm:'}
          </p>

          <input
            type={cloudUser || settings.pinEnabled ? "password" : "text"}
            inputMode={!cloudUser && settings.pinEnabled ? "numeric" : "text"}
            autoComplete={cloudUser ? "current-password" : "off"}
            dir={cloudUser || settings.pinEnabled ? "ltr" : isAr ? "rtl" : "ltr"}
            maxLength={!cloudUser && settings.pinEnabled ? 6 : undefined}
            required
            aria-label={
              cloudUser
                ? isAr
                  ? "كلمة مرور الحساب"
                  : "Account password"
                : settings.pinEnabled
                  ? isAr
                    ? "رمز الـ PIN الحالي"
                    : "Current PIN"
                  : isAr
                    ? "كلمة التأكيد"
                    : "Confirmation word"
            }
            value={resetSecretInput}
            onChange={(e) => {
              const v =
                !cloudUser && settings.pinEnabled
                  ? e.target.value.replace(/\D/g, "")
                  : e.target.value;
              setResetSecretInput(v);
              if (resetErr) setResetErr(null);
            }}
            placeholder={
              cloudUser
                ? "••••••••"
                : settings.pinEnabled
                  ? "••••••"
                  : isAr
                    ? "تصفير"
                    : "RESET"
            }
            className="min-h-[46px] w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3.5 text-sm font-bold outline-none focus:border-rose-500"
          />

          {resetErr && <p className="text-xs font-bold text-rose-500">{resetErr}</p>}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setResetModalOpen(false)}
              className="min-h-[46px] rounded-2xl border border-[var(--border-subtle)] text-xs font-bold"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={resetLoading}
              className="min-h-[46px] rounded-2xl bg-rose-600 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {resetLoading ? "..." : isAr ? "تأكيد التصفير" : "Confirm Reset"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </AppShell>
  );
}
