"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import { useKanz } from "@/context/KanzProvider";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { generateRecoveryCode } from "@/lib/crypto/vault-crypto";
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
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [recoverySavedAck, setRecoverySavedAck] = useState(false);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setErrorMsg(null);
      setConfirmationSent(false);
      setRecoveryCode(null);
      setRecoverySavedAck(false);
      setName(settings.ownerDisplayName === "حسابي في كنز" ? "" : settings.ownerDisplayName);
    }
  }, [open, initialMode, settings.ownerDisplayName]);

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
          setRecoveryCode(generateRecoveryCode());
          setConfirmationSent(true);
          return;
        }
        setRecoveryCode(generateRecoveryCode());
        showToast(
          isAr ? "تم إنشاء حسابك وتفعيل المزامنة المشفّرة" : "Account created & encrypted sync active"
        );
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
          isAr ? "أهلاً بعودتك! تمت استعادة بياناتك بنجاح" : "Welcome back! Your vault is synced"
        );
        onSuccess?.();
        onClose();
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleLabel={isAr ? "الحساب السحابي في كنز" : "Kanz Cloud Account"}
      maxWidthClass="max-w-md"
    >
      <div className="kanz-scroll overflow-y-auto p-6">
        <div className="mb-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-md shadow-emerald-600/25">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">
                {isAr ? "الحساب السحابي والمزامنة" : "Cloud Account & Sync"}
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {isAr
                  ? "مزامنة مشفّرة بين أجهزتك وتفعيل روابط العملاء الحية"
                  : "Encrypted sync across devices & live client links"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? "إغلاق" : "Close"}
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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
                ? `أرسلنا رابط التفعيل إلى ${email}. بعد التأكيد سجّل الدخول بكلمة مرورك لتفعيل المزامنة.`
                : `We sent a confirmation link to ${email}. Confirm it then sign in to activate cloud sync.`}
            </p>
            {recoveryCode && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
                <code dir="ltr" className="tabular-nums text-xs font-bold text-amber-700 dark:text-amber-300">
                  {recoveryCode}
                </code>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(recoveryCode);
                    showToast(isAr ? "تم نسخ رمز المرجع" : "Copied");
                  }}
                  aria-label={isAr ? "نسخ الرمز" : "Copy code"}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-600 text-white"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setConfirmationSent(false);
                setRecoveryCode(null);
                setMode("login");
              }}
              className="min-h-[44px] w-full rounded-2xl bg-emerald-600 py-3 text-xs font-bold text-white"
            >
              {isAr ? "الانتقال لتسجيل الدخول" : "Continue to Sign In"}
            </button>
          </div>
        ) : recoveryCode ? (
          <div className="space-y-4 py-2 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h3 className="text-base font-bold">
              {isAr ? "تم تفعيل حسابك السحابي بنجاح" : "Cloud Account Activated"}
            </h3>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              {isAr
                ? "احفظ كلمة المرور ومرجع الاسترداد التالي في مكان آمن. تُشفّر بياناتك بكلمة مرورك ولا يمكننا استعادتها إذا فُقدت."
                : "Save your password and account reference safely. Your encrypted data cannot be recovered if your password is lost."}
            </p>
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
              <code dir="ltr" className="tabular-nums text-xs font-bold text-amber-700 dark:text-amber-300">
                {recoveryCode}
              </code>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(recoveryCode);
                  showToast(isAr ? "تم نسخ رمز المرجع" : "Copied");
                }}
                aria-label={isAr ? "نسخ الرمز" : "Copy code"}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-600 text-white"
              >
                <Copy className="h-4 w-4" />
              </button>
            </div>
            <label className="flex min-h-[40px] cursor-pointer items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={recoverySavedAck}
                onChange={(e) => setRecoverySavedAck(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-600"
              />
              <span>
                {isAr
                  ? "أؤكد أنني حفظت كلمة المرور ومرجع الاسترداد في مكان آمن"
                  : "I saved my password and recovery reference safely"}
              </span>
            </label>
            <button
              type="button"
              disabled={!recoverySavedAck}
              onClick={() => {
                onSuccess?.();
                onClose();
              }}
              className="min-h-[48px] w-full rounded-2xl bg-emerald-600 py-3 text-sm font-bold text-white disabled:opacity-45"
            >
              {isAr ? "المتابعة إلى كنز" : "Continue to Kanz"}
            </button>
          </div>
        ) : (
          <>
            <div className="mb-4 grid grid-cols-2 rounded-2xl bg-[var(--bg-muted)] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setErrorMsg(null);
                }}
                className={cn(
                  "min-h-[44px] rounded-xl py-2 text-xs font-bold transition",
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
                  "min-h-[44px] rounded-xl py-2 text-xs font-bold transition",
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
                  <label htmlFor="auth-name" className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                    {isAr ? "اسم الحساب أو المتجر" : "Account or Business Name"}
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                    <input
                      id="auth-name"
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
                <label htmlFor="auth-email" className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {isAr ? "البريد الإلكتروني" : "Email Address"}
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                  <input
                    id="auth-email"
                    type="email"
                    dir="ltr"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 py-3 pe-3.5 ps-10 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="auth-pass" className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                  {isAr ? "كلمة المرور" : "Password"}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                  <input
                    id="auth-pass"
                    type={showPass ? "text" : "password"}
                    dir="ltr"
                    required
                    minLength={6}
                    autoComplete={mode === "register" ? "new-password" : "current-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 py-3 pe-12 ps-10 text-sm outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((s) => !s)}
                    aria-label={showPass ? (isAr ? "إخفاء كلمة المرور" : "Hide password") : (isAr ? "إظهار كلمة المرور" : "Show password")}
                    className="absolute end-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-[var(--text-secondary)]"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {mode === "register" ? (
                  <p className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-amber-700 dark:text-amber-300">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      {isAr
                        ? "تُستخدم كلمة المرور لحماية بياناتك السحابية ولا يمكن استعادتها إن فُقدت — احفظها في مكان آمن."
                        : "Your password protects your cloud vault and cannot be reset if lost — keep it somewhere safe."}
                    </span>
                  </p>
                ) : (
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                    {isAr
                      ? "نسيت كلمة المرور؟ لأن البيانات مشفّرة بكلمة مرورك الخاصة، لا يمكن فك تشفيرها بدونها. يمكنك إنشاء حساب جديد ببريد مختلف أو المتابعة بالنسخة المحلية."
                      : "Forgot your password? Because your vault is encrypted with your password, it cannot be recovered without it. You can create a new account or continue locally."}
                  </p>
                )}
              </div>

              {errorMsg && (
                <p className="rounded-xl bg-rose-500/12 px-3 py-2 text-xs font-bold text-rose-600 dark:text-rose-400">
                  {errorMsg}
                </p>
              )}

              <div className="flex items-start gap-2 rounded-2xl bg-emerald-500/8 p-3 text-[11px] leading-relaxed text-emerald-800 dark:text-emerald-300">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <span>
                  {isAr
                    ? "بياناتك تُشفّر قبل مغادرة جهازك ولا يستطيع أي خادم الاطلاع على أرصدتك أو ديونك."
                    : "Your data is encrypted before leaving your device so no server can ever read it."}
                </span>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="min-h-[48px] w-full rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50"
              >
                {loading
                  ? "..."
                  : mode === "register"
                    ? isAr
                      ? "إنشاء حساب وتفعيل المزامنة"
                      : "Create Account & Sync"
                    : isAr
                      ? "دخول واستعادة الحساب"
                      : "Sign In & Restore"}
              </button>
            </form>
          </>
        )}
      </div>
    </ModalDialog>
  );
}
