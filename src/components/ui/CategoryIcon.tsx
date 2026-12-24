"use client";

import React from "react";
import {
  Briefcase,
  Car,
  HeartPulse,
  Home,
  Laptop,
  ShoppingCart,
  Sparkles,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
  Zap,
} from "lucide-react";
import { CURRENCIES, type CurrencyCode } from "@/types/kanz";

const ICON_MAP = {
  Utensils,
  ShoppingCart,
  Car,
  Zap,
  Home,
  HeartPulse,
  Briefcase,
  Tag,
  Wallet,
  TrendingUp,
  Laptop,
  Sparkles,
} as const;

export function CategoryIcon({
  name,
  className = "h-4.5 w-4.5",
}: {
  name?: string;
  className?: string;
}) {
  const Icon = ICON_MAP[(name as keyof typeof ICON_MAP) || "Tag"] || Tag;
  return <Icon className={className} aria-hidden="true" />;
}

const ARABIC_PREFIXES = new Set([
  "شركة",
  "مؤسسة",
  "مكتب",
  "محل",
  "مصنع",
  "مجموعة",
  "متجر",
  "معرض",
  "دار",
]);

/**
 * استخراج رمز ذكي للأفاتار بدون تشويه الأحرف العربية المتصلة (لا يعرض "شا" أو "مد" أو "أع")
 * - للأسماء العربية: حرف واحد واضح من الكلمة الجوهرية (مثلاً "ن" لشركة النور، "د" لمؤسسة دجلة، "أ" لأحمد)
 * - للأسماء اللاتينية: حرفان واضحان (مثل AT)
 */
export function getSmartAvatarInitial(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return "؟";
  const isArabic = /[\u0600-\u06FF]/.test(cleaned);
  const words = cleaned.split(/\s+/).filter(Boolean);

  if (isArabic) {
    const meaningful =
      words.find((w) => !ARABIC_PREFIXES.has(w)) || words[0];
    const withoutAl =
      meaningful.startsWith("ال") && meaningful.length > 2
        ? meaningful.slice(2)
        : meaningful;
    return withoutAl[0] || meaningful[0] || "؟";
  }

  return words
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

export function ContactAvatar({
  name,
  kind,
  size = "md",
}: {
  name: string;
  kind: "individual" | "company";
  size?: "sm" | "md" | "lg";
}) {
  const palette =
    kind === "company"
      ? "from-amber-500 to-orange-600 text-white"
      : "from-emerald-500 to-teal-700 text-white";

  const dims =
    size === "sm"
      ? "h-10 w-10 text-sm rounded-xl"
      : size === "lg"
        ? "h-14 w-14 text-xl rounded-2xl"
        : "h-11 w-11 text-base rounded-2xl";

  return (
    <div
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center bg-gradient-to-br font-bold shadow-xs ${palette} ${dims}`}
    >
      {getSmartAvatarInitial(name)}
    </div>
  );
}

export function CurrencyBadge({ code }: { code: CurrencyCode }) {
  const meta = CURRENCIES[code] || CURRENCIES.IQD;
  return (
    <span
      dir="ltr"
      className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-muted)] px-2.5 py-1 text-[11px] font-bold [unicode-bidi:isolate]"
    >
      <span
        aria-hidden="true"
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: meta.badgeColor }}
      />
      <span>{meta.code}</span>
    </span>
  );
}

/**
 * عزل رموز الفواتير والأرقام المختلطة مثل (#108) داخل الجمل العربية لمنع انقلاب اتجاهها (BiDi)
 */
export function BiDiSafeText({ text }: { text: string }) {
  const parts = text.split(/(#[A-Za-z0-9-]+|\+\d{6,})/g);
  return (
    <>
      {parts.map((part, idx) =>
        /^(#[A-Za-z0-9-]+|\+\d{6,})$/.test(part) ? (
          <span key={idx} dir="ltr" className="tabular-nums inline-block [unicode-bidi:isolate]">
            {part}
          </span>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  );
}
