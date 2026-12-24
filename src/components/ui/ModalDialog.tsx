"use client";

import React, { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  titleLabel: string;
  children: React.ReactNode;
  maxWidthClass?: string;
  className?: string;
}

/**
 * حاوية نافذة/درج سفلي موحدة تدعم إمكانية الوصول الكاملة:
 * - role="dialog" + aria-modal="true"
 * - الإغلاق عبر مفتاح Escape
 * - منع تمرير الخلفية
 * - طبقة z-[60] أعلى دائماً من شريط التنقل السفلي (z-30)
 */
export function ModalDialog({
  open,
  onClose,
  titleLabel,
  children,
  maxWidthClass = "max-w-md",
  className,
}: ModalDialogProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    // نقل التركيز داخل النافذة لدعم لوحة المفاتيح
    panelRef.current?.focus();

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={titleLabel}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "animate-kanz-sheet kanz-card flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[2rem] outline-none sm:rounded-[2rem]",
          maxWidthClass,
          className
        )}
      >
        {children}
      </div>
    </div>
  );
}
