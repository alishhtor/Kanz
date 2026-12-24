"use client";

import React, { useState } from "react";
import { CheckCircle2, Cloud, Eye, EyeOff, Lock, Mail, ShieldCheck, User, X } from "lucide-react";
import { useKanz } from "@/context/KanzProvider";
import { cn } from "@/lib/utils";

interface CloudAuthModalProps {
  open: boolean;
  initialMode?: "login" | "register";
  onClose: () => void;
  onSuccess?: () => void;
}

export function CloudAuthModal({
  open,
  initialMode = "register",
  onClose,
  onSuccess,
}: CloudAuthModalProps) {
  const { settings, registerWithEmail, loginWithEmail, showToast } = useKanz();
  const isAr = settings.language === "ar";

  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [name, setName] = useState(
    settings.ownerDisplayName === "حسابي في كنز" ? "" : settings.ownerDisplayName
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (password.length < 6) {
      setErrorMsg(
        isAr ? "كلمة المرور يجب أن تكون 6 أحرف على الأقل" : "Password must be at least 6 characters"
      );
      return;
    }

    setLoading(true);
    try {
      if (mode === "register") {
        const res = await registerWithEmail(email, password, name.trim() || undefined);
        if (!res.ok) {
          setErrorMsg(res.error || (isAr ? "تعذر إنشاء الحساب" : "Sign up failed"));
          return;
        }
        if (res.needsConfirmation) {
          setConfirmationSent(true);
          return;
        }
        showToast(
          isAr
            ? "تم إنشاء حسابك وتفعيل التشفير والمزامنة السحابية!"
            : "Account created & encrypted cloud sync active!"
        );
        onSuccess?.();
        onClose();
      } else {
        const res = await loginWithEmail(email, password);
        if (!res.ok) {
          setErrorMsg(
            res.error === "Invalid login credentials"
              ? isAr
                ? "البريد الإلكتروني أو كلمة المرور غير صحيحة"
                : "Invalid email or password"
              : res.error || (isAr ? "تعذر تسجيل الدخول" : "Sign in failed")
          );
          return;
        }
        showToast(
          isAr
            ? "أهلاً بعودتك! تم فك تشفير ومزامنة خزنتك"
            : "Welcome back! Your encrypted vault is synced"
        );
        onSuccess?.();
        onClose();
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-kanz-sheet kanz-card w-full max-w-md rounded-t-3xl p-6 sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-md shadow-emerald-600/25">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">
                {isAr ? "خزنة كنز السحابية المشفّرة" : "Kanz Encrypted Cloud Vault"}
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {isAr
                  ? "مزامنة تلقائية بين أجهزتك + روابط حية مشفرة"
                  : "Auto cross-device sync + live encrypted client links"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[var(--bg-muted)] p-2 text-[var(--text-secondary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {confirmationSent ? (
          <div className="space-y-4 py-4 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h3 className="text-base font-bold">
              {isAr ? "تحقق من بريدك الإلكتروني" : "Check your inbox"}
            </h3>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              {isAr
                ? `أرسلنا رابط تفعيل إلى ${email}. اضغط عليه ثم سجّل الدخول بكلمة مرورك لفتح خزنتك المشفّرة تلقائياً.`
                : `We sent a confirmation link to ${email}. Confirm it then sign in to activate your encrypted cloud vault.`}
            </p>
            <button
              type="button"
              onClick={() => {
                setConfirmationSent(false);
                setMode("login");
              }}
              className="w-full rounded-2xl bg-emerald-600 py-3 text-xs font-bold text-white"
            >
              {isAr ? "الانتقال لتسجيل الدخول" : "Continue to Sign In"}
            </button>
          </div>
        ) : (
          <>
            {/* Mode Switcher */}
            <div className="mb-4 grid grid-cols-2 rounded-2xl bg-[var(--bg-muted)] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setErrorMsg(null);
                }}
                className={cn(
                  "rounded-xl py-2 text-xs font-bold transition",
                  mode === "register"
                    ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)]"
                )}
              >
                {isAr ? "إنشاء حساب جديد" : "Create Account"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setErrorMsg(null);
                }}
                className={cn(
                  "rounded-xl py-2 text-xs font-bold transition",
                  mode === "login"
                    ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)]"
                )}
              >
                {isAr ? "تسجيل الدخول" : "Sign In"}
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === "register" && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    {isAr ? "الاسم أو اسم المتجر / الشركة" : "Your Name or Business Name"}
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={isAr ? "مثال: علي للتجارة" : "e.g. Ali Trading"}
                      className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 py-3 pe-3.5 ps-10 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  {isAr ? "البريد الإلكتروني" : "Email Address"}
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                  <input
                    type="email"
                    dir="ltr"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 py-3 pe-3.5 ps-10 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  {isAr ? "كلمة المرور (تُستخدم لتغليف مفتاح التشفير)" : "Password (wraps your vault key)"}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                  <input
                    type={showPass ? "text" : "password"}
                    dir="ltr"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 py-3 pe-10 ps-10 text-sm outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((s) => !s)}
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)]"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <p className="rounded-xl bg-rose-500/12 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {errorMsg}
                </p>
              )}

              <div className="flex items-start gap-2 rounded-2xl bg-emerald-500/8 p-3 text-[11px] leading-relaxed text-emerald-800 dark:text-emerald-300">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <span>
                  {isAr
                    ? "تشفير بصفر معرفة: يتم تغليف مفتاح خزنتك محلياً بكلمة مرورك قبل المزامنة، ولا يمكن لأي خادم قراءة أرصدتك أو ديونك."
                    : "Zero-Knowledge E2EE: your vault key is wrapped locally before sync. No server can ever read your balances or debts."}
                </span>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50"
              >
                {loading
                  ? "..."
                  : mode === "register"
                    ? isAr
                      ? "إنشاء حساب وتفعيل المزامنة"
                      : "Create Account & Sync"
                    : isAr
                      ? "دخول وفتح الخزنة"
                      : "Sign In & Unlock Vault"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
