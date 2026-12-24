"use client";

import React, { useEffect, useState } from "react";
import { Delete, Fingerprint, Lock, RotateCcw, ShieldCheck } from "lucide-react";
import { useKanz } from "@/context/KanzProvider";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { triggerHaptic } from "@/lib/utils";

const LOCKOUT_KEY = "kanz_pin_lockout_v1";

interface LockoutState {
  failedAttempts: number;
  lockedUntil: number;
}

function readLockout(): LockoutState {
  if (typeof window === "undefined") return { failedAttempts: 0, lockedUntil: 0 };
  try {
    const raw = window.localStorage.getItem(LOCKOUT_KEY);
    if (!raw) return { failedAttempts: 0, lockedUntil: 0 };
    return JSON.parse(raw) as LockoutState;
  } catch {
    return { failedAttempts: 0, lockedUntil: 0 };
  }
}

function writeLockout(state: LockoutState) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(LOCKOUT_KEY, JSON.stringify(state));
}

export function PinLockScreen() {
  const {
    settings,
    t,
    biometricSupported,
    unlockWithPin,
    unlockWithBiometrics,
    resetForgotPinVault,
  } = useKanz();
  const isAr = settings.language === "ar";
  const targetLen = settings.pinLength || 6;

  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);
  const [bioLoading, setBioLoading] = useState(false);
  const [lockout, setLockout] = useState<LockoutState>(() => readLockout());
  const [remainingSec, setRemainingSec] = useState(0);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  useEffect(() => {
    const updateTimer = () => {
      const diff = Math.max(0, Math.ceil((lockout.lockedUntil - Date.now()) / 1000));
      setRemainingSec(diff);
    };
    updateTimer();
    const id = setInterval(updateTimer, 500);
    return () => clearInterval(id);
  }, [lockout.lockedUntil]);

  const isTemporarilyLocked = remainingSec > 0;

  const attemptUnlock = async (candidate: string) => {
    if (isTemporarilyLocked) return;
    const ok = await unlockWithPin(candidate);
    if (ok) {
      writeLockout({ failedAttempts: 0, lockedUntil: 0 });
      setLockout({ failedAttempts: 0, lockedUntil: 0 });
      setError(false);
      return;
    }

    const nextFails = lockout.failedAttempts + 1;
    let delaySec = 0;
    if (nextFails >= 10) delaySec = 300;
    else if (nextFails >= 8) delaySec = 120;
    else if (nextFails >= 5) delaySec = 30;

    const nextState: LockoutState = {
      failedAttempts: nextFails,
      lockedUntil: delaySec > 0 ? Date.now() + delaySec * 1000 : 0,
    };
    writeLockout(nextState);
    setLockout(nextState);
    setError(true);
    setPin("");
  };

  const handleDigit = async (d: string) => {
    if (isTemporarilyLocked || pin.length >= targetLen) return;
    triggerHaptic(8);
    const next = pin + d;
    setPin(next);
    setError(false);
    if (next.length === targetLen) {
      await attemptUnlock(next);
    }
  };

  const handleSubmit = async () => {
    if (isTemporarilyLocked || pin.length < 4) return;
    await attemptUnlock(pin);
  };

  const handleBiometricUnlock = async () => {
    if (bioLoading) return;
    setBioLoading(true);
    setError(false);
    try {
      const ok = await unlockWithBiometrics();
      if (ok) {
        triggerHaptic(12);
        writeLockout({ failedAttempts: 0, lockedUntil: 0 });
      }
    } finally {
      setBioLoading(false);
    }
  };

  const showBiometricBtn =
    biometricSupported && Boolean(settings.biometricEnabled && settings.biometricCredentialId);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] p-6">
      <div className="kanz-card w-full max-w-sm rounded-3xl p-7 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600/12 text-emerald-600 dark:text-emerald-400">
          <Lock className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-bold">{t.appName}</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          {t.settings.enterPinToUnlock}
        </p>

        {/* عدد الدوائر مطابق تماماً لطول رمز الـ PIN */}
        <div className="my-6 flex justify-center gap-3" dir="ltr" aria-hidden="true">
          {Array.from({ length: targetLen }).map((_, i) => (
            <div
              key={i}
              className={`h-3.5 w-3.5 rounded-full transition ${
                i < pin.length
                  ? "scale-110 bg-emerald-600"
                  : "border border-[var(--border-subtle)] bg-[var(--bg-muted)]"
              }`}
            />
          ))}
        </div>

        {isTemporarilyLocked ? (
          <p className="mb-4 rounded-xl bg-amber-500/12 px-3 py-2 text-xs font-bold text-amber-700 dark:text-amber-300">
            {isAr
              ? `محاولات خاطئة متعددة — يرجى الانتظار ${remainingSec} ثانية`
              : `Too many failed attempts — wait ${remainingSec}s`}
          </p>
        ) : error ? (
          <p className="mb-4 text-xs font-bold text-rose-500">
            {t.settings.wrongPin}{" "}
            {lockout.failedAttempts >= 3 && (
              <span>
                ({isAr ? `المحاولة ${lockout.failedAttempts} من 5` : `Attempt ${lockout.failedAttempts}/5`})
              </span>
            )}
          </p>
        ) : null}

        <div className="grid grid-cols-3 gap-3" dir="ltr">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((n) => (
            <button
              key={n}
              type="button"
              disabled={isTemporarilyLocked}
              onClick={() => void handleDigit(n)}
              aria-label={n}
              className="tabular-nums h-14 rounded-2xl bg-[var(--bg-muted)] text-lg font-bold transition hover:bg-emerald-500/15 active:scale-95 disabled:opacity-40"
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            disabled={isTemporarilyLocked}
            onClick={() => setPin((p) => p.slice(0, -1))}
            aria-label={isAr ? "مسح الرقم الأخير" : "Backspace"}
            className="flex h-14 items-center justify-center rounded-2xl bg-[var(--bg-muted)] text-[var(--text-secondary)] transition hover:bg-rose-500/15 hover:text-rose-500 disabled:opacity-40"
          >
            <Delete className="h-5 w-5" />
          </button>
          <button
            type="button"
            disabled={isTemporarilyLocked}
            onClick={() => void handleDigit("0")}
            aria-label="0"
            className="tabular-nums h-14 rounded-2xl bg-[var(--bg-muted)] text-lg font-bold transition hover:bg-emerald-500/15 active:scale-95 disabled:opacity-40"
          >
            0
          </button>
          <button
            type="button"
            disabled={isTemporarilyLocked}
            onClick={() => void handleSubmit()}
            aria-label={isAr ? "فتح التطبيق" : "Unlock"}
            className="flex h-14 items-center justify-center rounded-2xl bg-emerald-600 text-white transition hover:bg-emerald-700 disabled:opacity-40"
          >
            <ShieldCheck className="h-5 w-5" />
          </button>
        </div>

        {showBiometricBtn && (
          <button
            type="button"
            disabled={bioLoading}
            onClick={() => void handleBiometricUnlock()}
            className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-bold text-emerald-700 transition hover:bg-emerald-500/18 active:scale-[0.98] disabled:opacity-50 dark:text-emerald-300"
          >
            <Fingerprint className="h-5 w-5" />
            <span>
              {bioLoading
                ? "..."
                : isAr
                  ? "الفتح السريع بالبصمة / Face ID"
                  : "Unlock with Biometrics / Face ID"}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setResetConfirmOpen(true)}
          className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 px-3 text-xs font-semibold text-[var(--text-secondary)] hover:text-rose-500"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{isAr ? "نسيت رمز الـ PIN؟ تصفير الخزنة المحلية" : "Forgot PIN? Reset local vault"}</span>
        </button>
      </div>

      <ConfirmSheet
        open={resetConfirmOpen}
        title={isAr ? "تصفير الخزنة المحلية وإزالة القفل؟" : "Reset local vault and remove PIN?"}
        description={
          isAr
            ? "سيتم مسح البيانات المحفوظة محلياً على هذا الجهاز وإزالة رمز القفل. إذا كان لديك حساب سحابي، يمكنك تسجيل الدخول لاستعادة بياناتك المشفّرة."
            : "This clears local data on this device and removes the PIN lock. If you have a cloud account, sign in afterward to restore your encrypted vault."
        }
        confirmLabel={isAr ? "نعم، تصفير محلي" : "Reset Local Vault"}
        cancelLabel={t.common.cancel}
        onCancel={() => setResetConfirmOpen(false)}
        onConfirm={async () => {
          writeLockout({ failedAttempts: 0, lockedUntil: 0 });
          setResetConfirmOpen(false);
          await resetForgotPinVault();
        }}
      />
    </div>
  );
}
