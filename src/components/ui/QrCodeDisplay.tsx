"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";

export function QrCodeDisplay({ value, size = 180 }: { value: string; size?: number }) {
  const [dataUrl, setDataUrl] = useState<string>("");

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 2,
      color: { dark: "#064E3B", light: "#FFFFFF" },
      errorCorrectionLevel: "M",
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="animate-pulse rounded-2xl bg-[var(--bg-muted)]"
      />
    );
  }

  return (
    <div className="inline-flex flex-col items-center rounded-2xl border border-emerald-500/20 bg-white p-3 shadow-sm">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={dataUrl}
        alt="Kanz Live Encrypted Link QR Code"
        width={size}
        height={size}
        className="rounded-xl"
      />
    </div>
  );
}
