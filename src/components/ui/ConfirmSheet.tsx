"use client";

import React from "react";
import { AlertTriangle, X } from "lucide-react";
import { ModalDialog } from "@/components/ui/ModalDialog";

interface ConfirmSheetProps {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmSheet({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  danger = true,
  onConfirm,
  onCancel,
}: ConfirmSheetProps) {
  return (
    <ModalDialog open={open} onClose={onCancel} titleLabel={title} maxWidthClass="max-w-sm">
      <div className="p-5">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
              danger
                ? "bg-rose-500/15 text-rose-500"
                : "bg-emerald-500/15 text-emerald-500"
            }`}
          >
            <AlertTriangle className="h-5 w-5" />
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label={cancelLabel}
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h3 className="text-base font-bold">{title}</h3>
        {description && (
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            {description}
          </p>
        )}

        <div className="mt-5 flex gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] flex-1 rounded-2xl border border-[var(--border-subtle)] px-4 py-3 text-xs font-bold text-[var(--text-secondary)] transition hover:bg-[var(--bg-muted)]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-[44px] flex-1 rounded-2xl px-4 py-3 text-xs font-bold text-white transition active:scale-[0.98] ${
              danger
                ? "bg-rose-600 hover:bg-rose-700"
                : "bg-emerald-600 hover:bg-emerald-700"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
