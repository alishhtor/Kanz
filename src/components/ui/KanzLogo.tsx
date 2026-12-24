import React, { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * الشعار الموحد لتطبيق «كنز» (Kanz):
 * محفظة ذكية فاخرة تحتضن جوهرة ذهبية مقطوعة — مصممة بأسلوب 2026 Fintech
 * تُستخدم بشكل موحد في التطبيق بالكامل وأيقونات التثبيت على أندرويد وآيفون.
 */
export function KanzLogo({
  size = 40,
  className,
}: {
  size?: number;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const bgId = `kanzBg_${uid}`;
  const walletId = `kanzWallet_${uid}`;
  const gemTopId = `kanzGemTop_${uid}`;
  const gemBottomId = `kanzGemBottom_${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={cn("shrink-0 rounded-[24%]", className)}
    >
      <defs>
        <linearGradient id={bgId} x1="24" y1="16" x2="488" y2="496" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="48%" stopColor="#047857" />
          <stop offset="100%" stopColor="#062825" />
        </linearGradient>
        <linearGradient id={walletId} x1="96" y1="148" x2="416" y2="392" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.07" />
        </linearGradient>
        <linearGradient id={gemTopId} x1="256" y1="176" x2="256" y2="270" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
        <linearGradient id={gemBottomId} x1="256" y1="256" x2="256" y2="352" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>

      {/* Squircle Base */}
      <rect width="512" height="512" rx="124" fill={`url(#${bgId})`} />
      <rect
        x="10"
        y="10"
        width="492"
        height="492"
        rx="114"
        stroke="#FFFFFF"
        strokeOpacity="0.18"
        strokeWidth="6"
      />

      {/* Upper Card / Vault Flap */}
      <path
        d="M140 162V138C140 117.013 157.013 100 178 100H334C354.987 100 372 117.013 372 138V162"
        stroke="#FCD34D"
        strokeOpacity="0.92"
        strokeWidth="22"
        strokeLinecap="round"
      />

      {/* Glass Wallet Body */}
      <rect
        x="88"
        y="156"
        width="336"
        height="244"
        rx="54"
        fill={`url(#${walletId})`}
        stroke="#FFFFFF"
        strokeOpacity="0.34"
        strokeWidth="8"
      />

      {/* Faceted Golden Kanz Gem (Treasure Symbol) */}
      <polygon points="256,184 328,256 256,282 184,256" fill={`url(#${gemTopId})`} />
      <polygon points="184,256 256,282 328,256 256,356" fill={`url(#${gemBottomId})`} />
      <polygon points="256,184 288,256 256,282 224,256" fill="#FEF9C3" fillOpacity="0.55" />

      {/* Sleek Side Clasp Accent */}
      <rect
        x="344"
        y="244"
        width="92"
        height="68"
        rx="34"
        fill="#064E3B"
        stroke="#A7F3D0"
        strokeOpacity="0.7"
        strokeWidth="7"
      />
      <circle cx="376" cy="278" r="13" fill="#FCD34D" />
    </svg>
  );
}
