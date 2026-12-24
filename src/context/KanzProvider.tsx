"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import {
  decryptJson,
  encryptJson,
  exportKeyToBase64Url,
  generateAesKey,
  generateSecureToken,
  getOrCreateLocalMasterKey,
  hashPin,
  saveLocalMasterKey,
  verifyPin,
} from "@/lib/crypto/vault-crypto";
import {
  createDefaultSettings,
  db,
  ensureSeedData,
  exportFullVaultSnapshot,
  importFullVaultSnapshot,
} from "@/lib/db/local-db";
import { buildSharedLedgerPayload } from "@/lib/finance/ledger-engine";
import { getTranslations, type TranslationDict } from "@/lib/i18n/translations";
import {
  backupEncryptedVaultToDrive,
  restoreEncryptedVaultFromDrive,
  syncMasterKeyWithGoogleDrive,
} from "@/lib/sync/google-drive";
import {
  getCurrentCloudSession,
  getSupabaseClient,
  isSupabaseConfigured,
  publishSharedLedger,
  pullEncryptedVaultFromCloud,
  pushEncryptedVaultToCloud,
  revokeSharedLedgerToken,
  signInWithGoogle,
  signOutFromSupabase,
} from "@/lib/sync/supabase-sync";
import { createId } from "@/lib/utils";
import type {
  AppLanguage,
  AppTheme,
  Budget,
  Category,
  Contact,
  KanzSettings,
  Transaction,
  VaultSnapshot,
  Wallet,
} from "@/types/kanz";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface KanzContextValue {
  ready: boolean;
  wallets: Wallet[];
  contacts: Contact[];
  transactions: Transaction[];
  categories: Category[];
  budgets: Budget[];
  settings: KanzSettings;
  t: TranslationDict;
  isLocked: boolean;
  unlockWithPin: (pin: string) => Promise<boolean>;
  cloudConfigured: boolean;
  cloudUser: User | null;
  googleDriveToken: string | null;
  syncStatus: "idle" | "syncing" | "synced" | "error";
  toastMessage: string | null;
  showToast: (msg: string) => void;
  // PWA
  canInstallPwa: boolean;
  isIosSafari: boolean;
  triggerPwaInstall: () => Promise<void>;
  // Actions
  refreshAll: () => Promise<void>;
  updateSettings: (patch: Partial<KanzSettings>) => Promise<void>;
  toggleLanguage: () => Promise<void>;
  toggleTheme: () => Promise<void>;
  togglePrivacyMode: () => Promise<void>;
  setPinLock: (pin: string | null) => Promise<void>;
  // Entities
  saveWallet: (wallet: Omit<Wallet, "id" | "createdAt" | "updatedAt"> & { id?: string }) => Promise<Wallet>;
  deleteWallet: (id: string) => Promise<void>;
  saveContact: (
    contact: Omit<Contact, "id" | "createdAt" | "updatedAt" | "shareEnabled" | "shareIncludeNotes"> & {
      id?: string;
      shareEnabled?: boolean;
      shareIncludeNotes?: boolean;
    }
  ) => Promise<Contact>;
  deleteContact: (id: string) => Promise<void>;
  saveTransaction: (
    tx: Omit<Transaction, "id" | "createdAt" | "updatedAt"> & { id?: string }
  ) => Promise<Transaction>;
  deleteTransaction: (id: string) => Promise<void>;
  saveBudget: (budget: Omit<Budget, "id" | "createdAt" | "updatedAt"> & { id?: string }) => Promise<void>;
  deleteBudget: (id: string) => Promise<void>;
  // Live Share Links
  enableOrRefreshContactShare: (contactId: string, options?: { rotate?: boolean; includeNotes?: boolean }) => Promise<string | null>;
  pauseContactShare: (contactId: string) => Promise<void>;
  getContactShareUrl: (contact: Contact) => string | null;
  // Cloud & Backup
  loginWithGoogle: () => Promise<void>;
  logoutGoogle: () => Promise<void>;
  backupToGoogleDriveNow: () => Promise<void>;
  restoreFromGoogleDriveNow: () => Promise<void>;
  exportEncryptedBackupFile: () => Promise<void>;
  importEncryptedBackupFile: (file: File) => Promise<boolean>;
}

const KanzContext = createContext<KanzContextValue | null>(null);

export function KanzProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [settings, setSettings] = useState<KanzSettings>(createDefaultSettings);
  const [isLocked, setIsLocked] = useState(false);

  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [googleDriveToken, setGoogleDriveToken] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<"idle" | "syncing" | "synced" | "error">("idle");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIosSafari, setIsIosSafari] = useState(false);

  const masterKeyRef = useRef<CryptoKey | null>(null);
  const backupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cloudConfigured = isSupabaseConfigured();
  const t = useMemo(() => getTranslations(settings.language), [settings.language]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 3200);
  }, []);

  const refreshAll = useCallback(async () => {
    const [w, c, tx, cat, b, s] = await Promise.all([
      db.wallets.toArray(),
      db.contacts.toArray(),
      db.transactions.orderBy("date").reverse().toArray(),
      db.categories.toArray(),
      db.budgets.toArray(),
      db.settings.get("main"),
    ]);
    setWallets(w);
    setContacts(c);
    setTransactions(tx);
    setCategories(cat);
    setBudgets(b);
    if (s) setSettings(s);
  }, []);

  // تطبيق اللغة والاتجاه (RTL/LTR) والوضع الليلي والنهاري على عنصر HTML
  useEffect(() => {
    if (typeof document === "undefined") return;
    const html = document.documentElement;
    html.lang = settings.language;
    html.dir = settings.language === "ar" ? "rtl" : "ltr";
    if (settings.theme === "dark") {
      html.classList.add("dark");
    } else {
      html.classList.remove("dark");
    }
  }, [settings.language, settings.theme]);

  // تسجيل Service Worker ومستمع تثبيت PWA
  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    const ua = navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua);
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsIosSafari(isIos && !isStandalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  // تهيئة قاعدة البيانات المحلية، مفتاح التشفير، وجلسة السحابة
  useEffect(() => {
    let active = true;
    async function init() {
      await ensureSeedData();
      masterKeyRef.current = await getOrCreateLocalMasterKey();

      const loadedSettings = (await db.settings.get("main")) || createDefaultSettings();
      if (loadedSettings.pinEnabled && loadedSettings.pinHash) {
        setIsLocked(true);
      }

      if (active) {
        await refreshAll();
        setReady(true);
      }

      // فحص جلسة Supabase / Google OAuth إن وُجدت
      if (isSupabaseConfigured()) {
        const { user, googleProviderToken } = await getCurrentCloudSession();
        if (!active) return;
        setCloudUser(user);
        setGoogleDriveToken(googleProviderToken);

        if (user && googleProviderToken && masterKeyRef.current) {
          try {
            const { key, source } = await syncMasterKeyWithGoogleDrive(
              googleProviderToken,
              masterKeyRef.current
            );
            masterKeyRef.current = key;
            await saveLocalMasterKey(key);

            // إذا كان الجهاز جديداً والمفتاح جاء من Drive، نسترجع السحابة تلقائياً
            if (source === "drive") {
              const localTxCount = await db.transactions.count();
              if (localTxCount === 0) {
                const cloudSnap = await pullEncryptedVaultFromCloud(user.id, key);
                if (cloudSnap) {
                  await importFullVaultSnapshot(cloudSnap);
                  if (active) await refreshAll();
                }
              }
            }
          } catch (err) {
            console.warn("Drive key sync skipped:", err);
          }
        }

        const client = getSupabaseClient();
        if (client) {
          client.auth.onAuthStateChange((_event, session) => {
            setCloudUser(session?.user || null);
            if (session?.provider_token) {
              setGoogleDriveToken(session.provider_token);
            }
          });
        }
      }
    }

    void init();
    return () => {
      active = false;
    };
  }, [refreshAll]);

  // مزامنة تلقائية مؤجلة (Debounced) إلى Supabase وGoogle Drive بعد كل تعديل
  const scheduleCloudBackup = useCallback(() => {
    if (backupTimerRef.current) clearTimeout(backupTimerRef.current);
    backupTimerRef.current = setTimeout(async () => {
      if (!masterKeyRef.current) return;
      if (!cloudUser && !googleDriveToken) return;
      setSyncStatus("syncing");
      try {
        const snapshot = await exportFullVaultSnapshot();
        if (cloudUser) {
          await pushEncryptedVaultToCloud(cloudUser.id, masterKeyRef.current, snapshot);
        }
        if (googleDriveToken && snapshot.settings.autoDriveBackup) {
          const res = await backupEncryptedVaultToDrive(
            googleDriveToken,
            masterKeyRef.current,
            snapshot
          );
          await db.settings.update("main", { lastDriveBackupAt: res.modifiedTime });
          setSettings((prev) => ({ ...prev, lastDriveBackupAt: res.modifiedTime }));
        }
        setSyncStatus("synced");
      } catch (err) {
        console.warn("Background sync error:", err);
        setSyncStatus("error");
      }
    }, 2200);
  }, [cloudUser, googleDriveToken]);

  // إعادة نشر كشف الحساب المشفّر للعميل فوراً عند أي حركة تخصه
  const syncContactSharedLedgerIfActive = useCallback(
    async (contactId: string) => {
      const contact = await db.contacts.get(contactId);
      if (!contact || !contact.shareEnabled || !contact.shareToken || !contact.shareKeyBase64Url) {
        return;
      }
      const [allTxs, currentSettings] = await Promise.all([
        db.transactions.toArray(),
        db.settings.get("main"),
      ]);
      const payload = buildSharedLedgerPayload(
        contact,
        allTxs,
        currentSettings?.ownerDisplayName || "كنز"
      );
      await publishSharedLedger({
        contact,
        payload,
        userId: cloudUser?.id,
      });
      const now = new Date().toISOString();
      await db.contacts.update(contactId, { shareUpdatedAt: now });
    },
    [cloudUser]
  );

  const updateSettings = useCallback(
    async (patch: Partial<KanzSettings>) => {
      const current = (await db.settings.get("main")) || createDefaultSettings();
      const updated: KanzSettings = {
        ...current,
        ...patch,
        id: "main",
        updatedAt: new Date().toISOString(),
      };
      await db.settings.put(updated);
      setSettings(updated);
      scheduleCloudBackup();
    },
    [scheduleCloudBackup]
  );

  const toggleLanguage = useCallback(async () => {
    const next: AppLanguage = settings.language === "ar" ? "en" : "ar";
    await updateSettings({ language: next });
  }, [settings.language, updateSettings]);

  const toggleTheme = useCallback(async () => {
    const next: AppTheme = settings.theme === "dark" ? "light" : "dark";
    await updateSettings({ theme: next });
  }, [settings.theme, updateSettings]);

  const togglePrivacyMode = useCallback(async () => {
    await updateSettings({ privacyMode: !settings.privacyMode });
  }, [settings.privacyMode, updateSettings]);

  const setPinLock = useCallback(
    async (pin: string | null) => {
      if (!pin) {
        await updateSettings({ pinEnabled: false, pinHash: undefined, pinSalt: undefined });
        setIsLocked(false);
        return;
      }
      const { hash, salt } = await hashPin(pin);
      await updateSettings({ pinEnabled: true, pinHash: hash, pinSalt: salt });
    },
    [updateSettings]
  );

  const unlockWithPin = useCallback(
    async (pin: string): Promise<boolean> => {
      if (!settings.pinHash || !settings.pinSalt) {
        setIsLocked(false);
        return true;
      }
      const ok = await verifyPin(pin, settings.pinHash, settings.pinSalt);
      if (ok) setIsLocked(false);
      return ok;
    },
    [settings.pinHash, settings.pinSalt]
  );

  const saveWallet = useCallback(
    async (input: Omit<Wallet, "id" | "createdAt" | "updatedAt"> & { id?: string }) => {
      const now = new Date().toISOString();
      const existing = input.id ? await db.wallets.get(input.id) : undefined;
      const wallet: Wallet = {
        ...input,
        id: input.id || createId("wal"),
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      await db.wallets.put(wallet);
      await refreshAll();
      scheduleCloudBackup();
      return wallet;
    },
    [refreshAll, scheduleCloudBackup]
  );

  const deleteWallet = useCallback(
    async (id: string) => {
      await db.wallets.delete(id);
      await refreshAll();
      scheduleCloudBackup();
    },
    [refreshAll, scheduleCloudBackup]
  );

  const saveContact = useCallback(
    async (
      input: Omit<Contact, "id" | "createdAt" | "updatedAt" | "shareEnabled" | "shareIncludeNotes"> & {
        id?: string;
        shareEnabled?: boolean;
        shareIncludeNotes?: boolean;
      }
    ) => {
      const now = new Date().toISOString();
      const existing = input.id ? await db.contacts.get(input.id) : undefined;
      const contact: Contact = {
        ...existing,
        ...input,
        id: input.id || createId("cnt"),
        shareEnabled: input.shareEnabled ?? existing?.shareEnabled ?? false,
        shareIncludeNotes: input.shareIncludeNotes ?? existing?.shareIncludeNotes ?? true,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      await db.contacts.put(contact);
      if (contact.shareEnabled) {
        await syncContactSharedLedgerIfActive(contact.id);
      }
      await refreshAll();
      scheduleCloudBackup();
      return contact;
    },
    [refreshAll, scheduleCloudBackup, syncContactSharedLedgerIfActive]
  );

  const deleteContact = useCallback(
    async (id: string) => {
      const existing = await db.contacts.get(id);
      if (existing?.shareToken) {
        await revokeSharedLedgerToken(existing.shareToken);
      }
      await db.contacts.delete(id);
      await refreshAll();
      scheduleCloudBackup();
    },
    [refreshAll, scheduleCloudBackup]
  );

  const saveTransaction = useCallback(
    async (input: Omit<Transaction, "id" | "createdAt" | "updatedAt"> & { id?: string }) => {
      const now = new Date().toISOString();
      const existing = input.id ? await db.transactions.get(input.id) : undefined;
      const tx: Transaction = {
        ...input,
        id: input.id || createId("tx"),
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      await db.transactions.put(tx);
      if (tx.contactId) {
        await syncContactSharedLedgerIfActive(tx.contactId);
      }
      await refreshAll();
      scheduleCloudBackup();
      return tx;
    },
    [refreshAll, scheduleCloudBackup, syncContactSharedLedgerIfActive]
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      const existing = await db.transactions.get(id);
      await db.transactions.delete(id);
      if (existing?.contactId) {
        await syncContactSharedLedgerIfActive(existing.contactId);
      }
      await refreshAll();
      scheduleCloudBackup();
    },
    [refreshAll, scheduleCloudBackup, syncContactSharedLedgerIfActive]
  );

  const saveBudget = useCallback(
    async (input: Omit<Budget, "id" | "createdAt" | "updatedAt"> & { id?: string }) => {
      const now = new Date().toISOString();
      const existing = input.id ? await db.budgets.get(input.id) : undefined;
      await db.budgets.put({
        ...input,
        id: input.id || createId("bdg"),
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      });
      await refreshAll();
      scheduleCloudBackup();
    },
    [refreshAll, scheduleCloudBackup]
  );

  const deleteBudget = useCallback(
    async (id: string) => {
      await db.budgets.delete(id);
      await refreshAll();
      scheduleCloudBackup();
    },
    [refreshAll, scheduleCloudBackup]
  );

  const getContactShareUrl = useCallback((contact: Contact): string | null => {
    if (!contact.shareEnabled || !contact.shareToken || !contact.shareKeyBase64Url) return null;
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    return `${origin}/s/${contact.shareToken}#k=${contact.shareKeyBase64Url}`;
  }, []);

  const enableOrRefreshContactShare = useCallback(
    async (contactId: string, options?: { rotate?: boolean; includeNotes?: boolean }) => {
      const contact = await db.contacts.get(contactId);
      if (!contact) return null;

      let shareToken = contact.shareToken;
      let shareKeyBase64Url = contact.shareKeyBase64Url;

      if (options?.rotate && shareToken) {
        await revokeSharedLedgerToken(shareToken);
        shareToken = undefined;
        shareKeyBase64Url = undefined;
      }

      if (!shareToken || !shareKeyBase64Url) {
        shareToken = generateSecureToken(18);
        const key = await generateAesKey();
        shareKeyBase64Url = await exportKeyToBase64Url(key);
      }

      const now = new Date().toISOString();
      const updatedContact: Contact = {
        ...contact,
        shareToken,
        shareKeyBase64Url,
        shareEnabled: true,
        shareIncludeNotes:
          options?.includeNotes !== undefined ? options.includeNotes : contact.shareIncludeNotes,
        shareUpdatedAt: now,
        updatedAt: now,
      };
      await db.contacts.put(updatedContact);

      const [allTxs, currentSettings] = await Promise.all([
        db.transactions.toArray(),
        db.settings.get("main"),
      ]);
      const payload = buildSharedLedgerPayload(
        updatedContact,
        allTxs,
        currentSettings?.ownerDisplayName || "كنز"
      );

      await publishSharedLedger({
        contact: updatedContact,
        payload,
        userId: cloudUser?.id,
      });

      await refreshAll();
      scheduleCloudBackup();
      return getContactShareUrl(updatedContact);
    },
    [cloudUser, getContactShareUrl, refreshAll, scheduleCloudBackup]
  );

  const pauseContactShare = useCallback(
    async (contactId: string) => {
      const contact = await db.contacts.get(contactId);
      if (!contact) return;
      if (contact.shareToken) {
        await revokeSharedLedgerToken(contact.shareToken);
      }
      await db.contacts.update(contactId, {
        shareEnabled: false,
        updatedAt: new Date().toISOString(),
      });
      await refreshAll();
      scheduleCloudBackup();
    },
    [refreshAll, scheduleCloudBackup]
  );

  const loginWithGoogle = useCallback(async () => {
    const res = await signInWithGoogle();
    if (res.error) {
      showToast(
        res.error === "SUPABASE_NOT_CONFIGURED"
          ? settings.language === "ar"
            ? "أضف مفاتيح Supabase في ملف البيئة أولاً (راجع SETUP.md)"
            : "Configure Supabase env keys first (see SETUP.md)"
          : res.error
      );
    }
  }, [settings.language, showToast]);

  const logoutGoogle = useCallback(async () => {
    await signOutFromSupabase();
    setCloudUser(null);
    setGoogleDriveToken(null);
    showToast(settings.language === "ar" ? "تم تسجيل الخروج" : "Signed out");
  }, [settings.language, showToast]);

  const backupToGoogleDriveNow = useCallback(async () => {
    if (!googleDriveToken || !masterKeyRef.current) {
      showToast(
        settings.language === "ar"
          ? "سجّل الدخول بحساب جوجل أولاً لتفعيل النسخ الاحتياطي على Drive"
          : "Sign in with Google first to enable Google Drive backups"
      );
      return;
    }
    setSyncStatus("syncing");
    try {
      const snapshot = await exportFullVaultSnapshot();
      const res = await backupEncryptedVaultToDrive(
        googleDriveToken,
        masterKeyRef.current,
        snapshot
      );
      await updateSettings({ lastDriveBackupAt: res.modifiedTime });
      setSyncStatus("synced");
      showToast(
        settings.language === "ar"
          ? "تم حفظ نسخة احتياطية مشفّرة على Google Drive بنجاح"
          : "Encrypted backup saved to Google Drive"
      );
    } catch {
      setSyncStatus("error");
      showToast(
        settings.language === "ar"
          ? "تعذر الاتصال بـ Google Drive، أعد تسجيل الدخول بجوجل"
          : "Google Drive backup failed; please sign in again"
      );
    }
  }, [googleDriveToken, settings.language, showToast, updateSettings]);

  const restoreFromGoogleDriveNow = useCallback(async () => {
    if (!googleDriveToken || !masterKeyRef.current) {
      showToast(
        settings.language === "ar"
          ? "سجّل الدخول بحساب جوجل أولاً للاسترجاع من Drive"
          : "Sign in with Google first to restore from Drive"
      );
      return;
    }
    setSyncStatus("syncing");
    try {
      const { key } = await syncMasterKeyWithGoogleDrive(googleDriveToken, masterKeyRef.current);
      masterKeyRef.current = key;
      await saveLocalMasterKey(key);
      const restored = await restoreEncryptedVaultFromDrive(googleDriveToken, key);
      if (!restored) {
        showToast(
          settings.language === "ar"
            ? "لا توجد نسخة احتياطية محفوظة في Google Drive بعد"
            : "No backup found in Google Drive yet"
        );
        setSyncStatus("idle");
        return;
      }
      await importFullVaultSnapshot(restored.snapshot);
      await refreshAll();
      setSyncStatus("synced");
      showToast(
        settings.language === "ar"
          ? "تم استرجاع بياناتك المشفّرة من Google Drive بنجاح"
          : "Encrypted vault restored from Google Drive"
      );
    } catch {
      setSyncStatus("error");
      showToast(
        settings.language === "ar"
          ? "فشل استرجاع النسخة الاحتياطية من Drive"
          : "Failed to restore from Google Drive"
      );
    }
  }, [googleDriveToken, refreshAll, settings.language, showToast]);

  const exportEncryptedBackupFile = useCallback(async () => {
    if (!masterKeyRef.current) return;
    const snapshot = await exportFullVaultSnapshot();
    const encrypted = await encryptJson(masterKeyRef.current, snapshot);
    const keyB64 = await exportKeyToBase64Url(masterKeyRef.current);
    const bundle = {
      app: "KanzVaultBackup",
      version: 1,
      exportedAt: new Date().toISOString(),
      payload: encrypted,
      // يُضمّن المفتاح داخل الملف المُصدَّر يدوياً ليتمكن المستخدم من استرجاعه على أي جهاز آخر بسهولة
      keyHint: keyB64,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kanz-backup-${new Date().toISOString().slice(0, 10)}.kanz`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(
      settings.language === "ar" ? "تم تنزيل النسخة المشفّرة (.kanz)" : "Encrypted backup downloaded"
    );
  }, [settings.language, showToast]);

  const importEncryptedBackupFile = useCallback(
    async (file: File): Promise<boolean> => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as {
          app?: string;
          payload?: { ciphertext: string; iv: string };
          keyHint?: string;
        };
        if (!parsed.payload?.ciphertext || !parsed.payload?.iv) return false;
        let key = masterKeyRef.current;
        if (parsed.keyHint) {
          const { importKeyFromBase64Url } = await import("@/lib/crypto/vault-crypto");
          key = await importKeyFromBase64Url(parsed.keyHint);
        }
        if (!key) return false;
        const snapshot = await decryptJson<VaultSnapshot>(
          key,
          parsed.payload.ciphertext,
          parsed.payload.iv
        );
        await importFullVaultSnapshot(snapshot);
        await refreshAll();
        showToast(
          settings.language === "ar"
            ? "تم استيراد النسخة الاحتياطية بنجاح"
            : "Backup imported successfully"
        );
        return true;
      } catch {
        showToast(
          settings.language === "ar"
            ? "تعذر فك تشفير الملف — تأكد أنه ملف كنز صحيح"
            : "Could not decrypt backup file"
        );
        return false;
      }
    },
    [refreshAll, settings.language, showToast]
  );

  const triggerPwaInstall = useCallback(async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
    }
  }, [deferredPrompt]);

  const value: KanzContextValue = {
    ready,
    wallets,
    contacts,
    transactions,
    categories,
    budgets,
    settings,
    t,
    isLocked,
    unlockWithPin,
    cloudConfigured,
    cloudUser,
    googleDriveToken,
    syncStatus,
    toastMessage,
    showToast,
    canInstallPwa: Boolean(deferredPrompt),
    isIosSafari,
    triggerPwaInstall,
    refreshAll,
    updateSettings,
    toggleLanguage,
    toggleTheme,
    togglePrivacyMode,
    setPinLock,
    saveWallet,
    deleteWallet,
    saveContact,
    deleteContact,
    saveTransaction,
    deleteTransaction,
    saveBudget,
    deleteBudget,
    enableOrRefreshContactShare,
    pauseContactShare,
    getContactShareUrl,
    loginWithGoogle,
    logoutGoogle,
    backupToGoogleDriveNow,
    restoreFromGoogleDriveNow,
    exportEncryptedBackupFile,
    importEncryptedBackupFile,
  };

  return <KanzContext.Provider value={value}>{children}</KanzContext.Provider>;
}

export function useKanz(): KanzContextValue {
  const ctx = useContext(KanzContext);
  if (!ctx) throw new Error("useKanz must be used inside KanzProvider");
  return ctx;
}
