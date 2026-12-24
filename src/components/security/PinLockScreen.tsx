"use client";

import React, { useState } from "react";
import { Delete, Lock, ShieldCheck } from "lucide-react";
import { useKanz } from "@/context/KanzProvider";

export function PinLockScreen() {
  const { t, unlockWithPin } = useKanz();
  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);

  const handleDigit = async (d: string) => {
    if (pin.length >= 6) return;
    const next = pin + d;
    setPin(next);
    setError(false);

    if (next.length >= 4) {
      const ok = await unlockWithPin(next);
      if (!ok && next.length === 6) {
        setError(true);
        setPin("");
      }
    }
  };

  const handleSubmit = async () => {
    if (pin.length < 4) return;
    const ok = await unlockWithPin(pin);
    if (!ok) {
      setError(true);
      setPin("");
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] p-6">
      <div className="w-full max-w-sm rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-7 text-center shadow-xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600/12 text-emerald-600 dark:text-emerald-400">
          <Lock className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-bold">{t.appName}</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">{t.settings.enterPinToUnlock}</p>

        <div className="my-6 flex justify-center gap-3" dir="ltr">
          {[0, 1, 2, 3, 4, 5].map((i) => (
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

        {error && (
          <p className="mb-4 text-xs font-semibold text-rose-500">{t.settings.wrongPin}</p>
        )}

        <div className="grid grid-cols-3 gap-3" dir="ltr">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => void handleDigit(n)}
              className="tabular-nums h-13 rounded-2xl bg-[var(--bg-muted)] text-lg font-bold transition hover:bg-emerald-500/15 active:scale-95"
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPin((p) => p.slice(0, -1))}
            className="flex h-13 items-center justify-center rounded-2xl bg-[var(--bg-muted)] text-[var(--text-secondary)] transition hover:bg-rose-500/15 hover:text-rose-500"
          >
            <Delete className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => void handleDigit("0")}
            className="tabular-nums h-13 rounded-2xl bg-[var(--bg-muted)] text-lg font-bold transition hover:bg-emerald-500/15 active:scale-95"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            className="flex h-13 items-center justify-center rounded-2xl bg-emerald-600 text-white transition hover:bg-emerald-700"
          >
            <ShieldCheck className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
