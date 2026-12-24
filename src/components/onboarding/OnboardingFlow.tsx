"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Cloud,
  Languages,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Wallet,
} from "lucide-react";
import { useKanz } from "@/context/KanzProvider";
import { CloudAuthModal } from "@/components/auth/CloudAuthModal";
import { cn } from "@/lib/utils";

export function OnboardingFlow() {
  const {
    settings,
    wallets,
    updateSettings,
    saveWallet,
    toggleLanguage,
    toggleTheme,
    loadDemoData,
  } = useKanz();

  const isAr = settings.language === "ar";
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [displayName, setDisplayName] = useState("");
  const [iqdStart, setIqdStart] = useState("");
  const [usdStart, setUsdStart] = useState("");
  const [usdRate, setUsdRate] = useState(String(settings.usdToIqdRate || 1500));
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const NextIcon = isAr ? ArrowLeft : ArrowRight;

  const finishSetup = async () => {
    const iqdW = wallets.find((w) => w.currency === "IQD");
    const usdW = wallets.find((w) => w.currency === "USD");
    const iqdVal = Number(iqdStart.replace(/,/g, "")) || 0;
    const usdVal = Number(usdStart.replace(/,/g, "")) || 0;

    if (iqdW && iqdVal > 0) {
      await saveWallet({ ...iqdW, initialBalance: iqdVal });
    }
    if (usdW && usdVal > 0) {
      await saveWallet({ ...usdW, initialBalance: usdVal });
    }

    await updateSettings({
      ownerDisplayName:
        displayName.trim() || (isAr ? "حسابي في كنز" : "My Kanz Vault"),
      usdToIqdRate: Number(usdRate) > 0 ? Number(usdRate) : 1500,
      onboardingCompleted: true,
    });
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-page)] px-4 py-8">
      <div className="animate-kanz-fade w-full max-w-md">
        {/* Top Quick Switchers */}
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {[1, 2, 3].map((idx) => (
              <span
                key={idx}
                className={cn(
                  "h-1.5 rounded-full transition-all",
                  step === idx
                    ? "w-8 bg-emerald-500"
                    : step > idx
                      ? "w-4 bg-emerald-500/40"
                      : "w-4 bg-[var(--border-subtle)]"
                )}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void toggleLanguage()}
              className="flex h-9 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-xs font-bold"
            >
              <Languages className="h-3.5 w-3.5" />
              <span>{isAr ? "EN" : "عربي"}</span>
            </button>
            <button
              type="button"
              onClick={() => void toggleTheme()}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]"
            >
              {settings.theme === "dark" ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-slate-600" />
              )}
            </button>
          </div>
        </div>

        {/* Main Card */}
        <div className="kanz-card overflow-hidden rounded-[2rem]">
          {/* Step 1: Welcome & Identity */}
          {step === 1 && (
            <div>
              <div className="kanz-hero-vault relative px-6 py-8 text-center text-white">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-white/12 text-amber-300 shadow-lg ring-1 ring-white/20 backdrop-blur-md">
                  <ShieldCheck className="h-9 w-9" />
                </div>
                <h1 className="text-2xl font-bold tracking-tight">
                  {isAr ? "أهلاً بك في كنز" : "Welcome to Kanz"}
                </h1>
                <p className="mt-2 text-xs leading-relaxed text-emerald-100/85">
                  {isAr
                    ? "محفظتك الذكية ودفتر ديون الأفراد والشركات، بتشفير AES-256 وروابط كشف حساب حية لعملائك."
                    : "Your encrypted personal wallet & business debt ledger with real-time shareable client links."}
                </p>
              </div>

              <div className="space-y-4 p-6">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-[var(--text-secondary)]">
                    {isAr ? "اسمك أو اسم متجرك / شركتك" : "Your Name or Business Name"}
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder={isAr ? "مثال: علي — مكتب النور" : "e.g. Ali Trading"}
                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-4 py-3.5 text-sm font-medium outline-none focus:border-emerald-500"
                  />
                  <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
                    {isAr
                      ? "يظهر هذا الاسم لعملائك في كشوفات الحساب والروابط الحية."
                      : "Shown to your contacts on live statements and receipts."}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-700 active:scale-[0.98]"
                >
                  <span>{isAr ? "متابعة الإعداد السريع" : "Quick Setup"}</span>
                  <NextIcon className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => void loadDemoData()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] py-3 text-xs font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--bg-muted)]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                  <span>
                    {isAr
                      ? "استكشاف التطبيق ببيانات تجريبية جاهزة"
                      : "Explore with sample demo data"}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Step 2: Starting Balances & IQD/USD Rate */}
          {step === 2 && (
            <div className="space-y-5 p-6">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                  <Wallet className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold">
                    {isAr ? "أرصدة محافظك الأساسية" : "Starting Wallet Balances"}
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {isAr
                      ? "اختياري — يمكنك التعديل أو إضافة محافظ أخرى لاحقاً"
                      : "Optional — edit or add more wallets anytime"}
                  </p>
                </div>
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                    🇮🇶 {isAr ? "رصيد المحفظة النقدية (دينار عراقي IQD)" : "Cash Wallet (IQD)"}
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    dir="ltr"
                    value={iqdStart}
                    onChange={(e) => setIqdStart(e.target.value)}
                    placeholder="0"
                    className="tabular-nums w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-4 py-3 text-base font-bold outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                    🇺🇸 {isAr ? "رصيد خزنة الدولار (USD)" : "USD Safe / Vault"}
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    dir="ltr"
                    value={usdStart}
                    onChange={(e) => setUsdStart(e.target.value)}
                    placeholder="0"
                    className="tabular-nums w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-4 py-3 text-base font-bold outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                    {isAr ? "سعر الصرف المعتمد (1 دولار = ؟ دينار)" : "Exchange Rate (1 USD = ? IQD)"}
                  </label>
                  <input
                    type="number"
                    dir="ltr"
                    value={usdRate}
                    onChange={(e) => setUsdRate(e.target.value)}
                    className="tabular-nums w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-4 py-3 text-sm font-bold outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="flex-1 rounded-2xl border border-[var(--border-subtle)] py-3 text-xs font-bold text-[var(--text-secondary)]"
                >
                  {isAr ? "السابق" : "Back"}
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="flex-[2] rounded-2xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-md shadow-emerald-600/25 hover:bg-emerald-700"
                >
                  {isAr ? "التالي" : "Next"}
                </button>
              </div>
            </div>
          )}

          {/* Step 3: Cloud Sync vs Instant Local Start */}
          {step === 3 && (
            <div className="space-y-4 p-6">
              <div className="text-center">
                <div className="mx-auto mb-3 flex h-13 w-13 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                  <Cloud className="h-6 w-6" />
                </div>
                <h2 className="text-lg font-bold">
                  {isAr ? "احفظ بياناتك بأمان تام" : "Protect & Sync Your Vault"}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {isAr
                    ? "أنشئ حساباً سحابياً مشفّراً خلال 10 ثوانٍ لتعمل الروابط الحية لعملائك وتتزامن بياناتك تلقائياً بين أجهزتك."
                    : "Create a free encrypted cloud account in 10 seconds to enable live online client links & automatic cross-device backup."}
                </p>
              </div>

              <button
                type="button"
                onClick={async () => {
                  await finishSetup();
                  setAuthModalOpen(true);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-700 active:scale-[0.98]"
              >
                <Cloud className="h-4.5 w-4.5" />
                <span>
                  {isAr ? "تفعيل السحابة المشفّرة (مجاناً)" : "Enable Free Encrypted Cloud"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void finishSetup()}
                className="w-full rounded-2xl border border-[var(--border-subtle)] py-3.5 text-xs font-bold text-[var(--text-primary)] transition hover:bg-[var(--bg-muted)]"
              >
                {isAr ? "ابدأ فوراً بدون حساب (لاحقاً من الإعدادات)" : "Start Immediately (Set up later)"}
              </button>

              <button
                type="button"
                onClick={() => setStep(2)}
                className="w-full py-1 text-center text-xs text-[var(--text-secondary)] hover:underline"
              >
                {isAr ? "رجوع للخطوة السابقة" : "Back to previous step"}
              </button>
            </div>
          )}
        </div>
      </div>

      <CloudAuthModal
        open={authModalOpen}
        initialMode="register"
        onClose={() => setAuthModalOpen(false)}
      />
    </div>
  );
}
