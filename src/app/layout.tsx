import type { Metadata, Viewport } from "next";
import "./globals.css";
import { KanzProvider } from "@/context/KanzProvider";

export const metadata: Metadata = {
  title: "كنز — محفظتك ودفتر ديونك",
  description:
    "تطبيق ويب تثبيتي لإدارة المحافظ والمصاريف وديون الأفراد والشركات بمزامنة سحابية مشفرة وروابط كشف حساب حية.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "كنز | Kanz",
  },
  icons: {
    icon: [
      { url: "/icons/kanz-icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

// WCAG 1.4.4: عدم تعطيل التكبير باللمس (إزالة maximumScale: 1)
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#059669" },
    { media: "(prefers-color-scheme: dark)", color: "#070B12" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen antialiased selection:bg-emerald-500/20 selection:text-emerald-700 dark:selection:text-emerald-300">
        <KanzProvider>{children}</KanzProvider>
      </body>
    </html>
  );
}
