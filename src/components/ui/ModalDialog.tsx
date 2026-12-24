"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
 * حاوية نافذة/درج سفلي تُصيّر عبر createPortal مباشرة داخل document.body
 * - تحفظ onClose داخل ref حتى لا يعاد تشغيل useEffect عند كل حرف يُكتب (يحل مشكلة إغلاق لوحة مفاتيح الهاتف نهائياً!)
 * - تنقل التركيز مرة واحدة فقط عند فتح النافذة (إذا لم يكن هناك حقل مُركّز داخلها)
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
  const onCloseRef = useRef(onClose);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    // نقل التركيز مرة واحدة فقط عند الفتح إذا لم يكن المستخدم قد ركّز على حقل داخل النافذة
    const activeEl = document.activeElement;
    if (panelRef.current && (!activeEl || !panelRef.current.contains(activeEl))) {
      panelRef.current.focus({ preventScroll: true });
    }

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!open || !mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={() => onCloseRef.current()}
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
    </div>,
    document.body
  );
}
