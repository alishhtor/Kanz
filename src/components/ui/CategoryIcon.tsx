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
  return <Icon className={className} />;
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
      ? "h-9 w-9 text-xs rounded-xl"
      : size === "lg"
        ? "h-14 w-14 text-lg rounded-2xl"
        : "h-11 w-11 text-sm rounded-2xl";

  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

  return (
    <div
      className={`flex shrink-0 items-center justify-center bg-gradient-to-br font-bold shadow-xs ${palette} ${dims}`}
    >
      {initials || "؟"}
    </div>
  );
}
