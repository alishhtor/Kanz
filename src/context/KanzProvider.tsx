"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import {
  clearBiometricStorage,
  isBiometricAvailable,
  registerBiometricUnlock,
  verifyBiometricAndUnlock,
} from "@/lib/crypto/biometric-auth";
import {
  clearStoredLocalMasterKeys,
  decryptBackupWithPassword,
  encryptBackupWithPassword,
  exportKeyToBase64Url,
  generateAesKey,
  generateSecureToken,
  getOrCreateLocalMasterKey,
  hashPin,
  protectLocalMasterKeyWithPin,
  saveLocalMasterKey,
  unlockLocalMasterKeyWithPin,
  unwrapMasterKeyWithPassword,
  verifyPin,
  wrapMasterKeyWithPassword,
} from "@/lib/crypto/vault-crypto";
import {
  createDefaultSettings,
  db,
  ensureSeedData,
  exportFullVaultSnapshot,
  importFullVaultSnapshot,
  resetToCleanVault,
  seedDemoVaultData,
} from "@/lib/db/local-db";
import { buildSharedLedgerPayload } from "@/lib/finance/ledger-engine";
import { getTranslations, type TranslationDict } from "@/lib/i18n/translations";
import {
  fetchWrappedMasterKey,
  getCurrentCloudSession,
  getSupabaseClient,
  isSupabaseConfigured,
  publishSharedLedger,
  pullEncryptedVaultFromCloud,
  pushEncryptedVaultToCloud,
  revokeSharedLedgerToken,
  saveWrappedMasterKey,
  signInWithEmailPassword,
  signOutFromSupabase,
  signUpWithEmailPassword,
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

interface ToastState {
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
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
  biometricSupported: boolean;
  unlockWithPin: (pin: string) => Promise<boolean>;
  unlockWithBiometrics: () => Promise<boolean>;
  enableBiometricUnlock: () => Promise<{ ok: boolean; error?: string }>;
  disableBiometricUnlock: () => Promise<void>;
  resetForgotPinVault: () => Promise<void>;
  cloudConfigured: boolean;
  cloudUser: User | null;
  syncStatus: "idle" | "syncing" | "synced" | "error";
  toast: ToastState | null;
  showToast: (msg: string, undo?: { label: string; onUndo: () => void }) => void;
  // Global Auth Modal Trigger
  authModalOpen: boolean;
  authModalMode: "login" | "register";
  openAuthModal: (mode?: "login" | "register") => void;
  closeAuthModal: () => void;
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
  enablePinLock: (newPin: string) => Promise<{ ok: boolean; error?: string }>;
  disablePinLock: (currentPin: string) => Promise<{ ok: boolean; error?: string }>;
  loadDemoData: () => Promise<void>;
  clearDemoData: () => Promise<void>;
  resetVaultConfirmed: (verificationSecret?: string) => Promise<{ ok: boolean; error?: string }>;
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
  // Cloud Auth & Password-Protected Backups
  registerWithEmail: (email: string, password: string, displayName?: string) => Promise<{ ok: boolean; needsConfirmation?: boolean; error?: string }>;
  loginWithEmail: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  syncCloudNow: () => Promise<void>;
  logoutCloud: () => Promise<void>;
  exportEncryptedBackupFile: (password: string) => Promise<{ ok: boolean; error?: string }>;
  importEncryptedBackupFile: (file: File, password: string) => Promise<{ ok: boolean; error?: string }>;
}

const KanzContext = createContext<KanzContextValue | null>(null);

export function KanzProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [settings, setSettings] = useState<KanzSettings>(createDefaultSettings);
  const [isLocked, setIsLocked] = useState(false);
  const [biometricSupported, setBiometricSupported] = useState(false);

  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [syncStatus, setSyncStatus] = useState<"idle" | "syncing" | "synced" | "error">("idle");
  const [toast, setToast] = useState<ToastState | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<"login" | "register">("register");

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIosSafari, setIsIosSafari] = useState(false);

  const masterKeyRef = useRef<CryptoKey | null>(null);
  const backupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cloudConfigured = isSupabaseConfigured();
  const t = useMemo(() => getTranslations(settings.language), [settings.language]);

  const openAuthModal = useCallback((mode: "login" | "register" = "register") => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => setAuthModalOpen(false), []);

  const showToast = useCallback(
    (message: string, undo?: { label: string; onUndo: () => void }) => {
      setToast({ message, undoLabel: undo?.label, onUndo: undo?.onUndo });
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => setToast(null), undo ? 5200 : 3200);
    },
    []
  );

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

  // تطبيق اللغة والاتجاه وعنوان المتصفح (<title>) والمظهر (بما فيه التلقائي حسب النظام) عند كل تنقل
  useEffect(() => {
    if (typeof document === "undefined" || typeof window === "undefined") return;
    const html = document.documentElement;
    html.lang = settings.language;
    html.dir = settings.language === "ar" ? "rtl" : "ltr";
    document.title = t.appTitle;

    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = () => {
      const shouldBeDark =
        settings.theme === "dark" || (settings.theme === "system" && mq.matches);
      if (shouldBeDark) html.classList.add("dark");
      else html.classList.remove("dark");
    };
    applyTheme();
    mq.addEventListener("change", applyTheme);
    return () => mq.removeEventListener("change", applyTheme);
  }, [settings.language, settings.theme, t.appTitle, pathname]);

  // القفل التلقائي عند الخمول أو مغادرة التبويب (Idle & Visibility Auto-Lock — معيار 2026)
  useEffect(() => {
    if (typeof document === "undefined" || typeof window === "undefined") return;
    if (!settings.pinEnabled || !settings.pinHash || isLocked) return;

    const lockNow = () => {
      masterKeyRef.current = null;
      setIsLocked(true);
    };

    const mins = settings.autoLockMinutes ?? 1;
    let hiddenAt = 0;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;

    const resetIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      if (mins > 0) {
        idleTimer = setTimeout(lockNow, mins * 60 * 1000);
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        if (mins === 0) {
          lockNow();
        }
      } else if (document.visibilityState === "visible" && hiddenAt > 0) {
        const elapsedMs = Date.now() - hiddenAt;
        if (mins === 0 || elapsedMs >= mins * 60 * 1000) {
          lockNow();
        }
        hiddenAt = 0;
      }
    };

    resetIdleTimer();
    const events: Array<keyof WindowEventMap> = ["pointerdown", "keydown", "scroll"];
    events.forEach((ev) => window.addEventListener(ev, resetIdleTimer, { passive: true }));
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      if (idleTimer) clearTimeout(idleTimer);
      events.forEach((ev) => window.removeEventListener(ev, resetIdleTimer));
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [settings.pinEnabled, settings.pinHash, settings.autoLockMinutes, isLocked]);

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

  useEffect(() => {
    let active = true;
    async function init() {
      await ensureSeedData();
      const loadedSettings = (await db.settings.get("main")) || createDefaultSettings();

      if (loadedSettings.pinEnabled && loadedSettings.pinHash) {
        setIsLocked(true);
        // المفتاح الرئيسي يبقى مغلّفاً حتى إدخال رمز PIN الصحيح
        masterKeyRef.current = null;
      } else {
        masterKeyRef.current = await getOrCreateLocalMasterKey();
      }

      if (active) {
        await refreshAll();
        setReady(true);
      }

      if (isSupabaseConfigured()) {
        const { user } = await getCurrentCloudSession();
        if (!active) return;
        setCloudUser(user);

        const client = getSupabaseClient();
        if (client) {
          client.auth.onAuthStateChange((_event, session) => {
            setCloudUser(session?.user || null);
          });
        }
      }
    }

    void init();
    void isBiometricAvailable().then((ok) => {
      if (active) setBiometricSupported(ok);
    });
    return () => {
      active = false;
    };
  }, [refreshAll]);

  const scheduleCloudBackup = useCallback(() => {
    if (backupTimerRef.current) clearTimeout(backupTimerRef.current);
    backupTimerRef.current = setTimeout(async () => {
      if (!masterKeyRef.current || !cloudUser) return;
      setSyncStatus("syncing");
      try {
        const snapshot = await exportFullVaultSnapshot();
        const now = new Date().toISOString();
        await pushEncryptedVaultToCloud(cloudUser.id, masterKeyRef.current, snapshot);
        await db.settings.update("main", { lastCloudSyncAt: now });
        setSettings((prev) => ({ ...prev, lastCloudSyncAt: now }));
        setSyncStatus("synced");
      } catch (err) {
        console.warn("Background sync error:", err);
        setSyncStatus("error");
      }
    }, 1800);
  }, [cloudUser]);

  const syncAllActiveSharedLedgersToCloud = useCallback(async (userId: string) => {
    const [allContacts, allTxs, currentSettings] = await Promise.all([
      db.contacts.toArray(),
      db.transactions.toArray(),
      db.settings.get("main"),
    ]);
    for (const contact of allContacts) {
      if (contact.shareEnabled && contact.shareToken && contact.shareKeyBase64Url) {
        const payload = buildSharedLedgerPayload(
          contact,
          allTxs,
          currentSettings?.ownerDisplayName || "كنز"
        );
        await publishSharedLedger({ contact, payload, userId });
      }
    }
  }, []);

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
      await db.contacts.update(contactId, { shareUpdatedAt: new Date().toISOString() });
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
    const order: AppTheme[] = ["system", "light", "dark"];
    const next = order[(order.indexOf(settings.theme) + 1) % order.length];
    await updateSettings({ theme: next });
  }, [settings.theme, updateSettings]);

  const togglePrivacyMode = useCallback(async () => {
    await updateSettings({ privacyMode: !settings.privacyMode });
  }, [settings.privacyMode, updateSettings]);

  // تفعيل قفل PIN مع تغليف المفتاح الرئيسي وحذف المفتاح الصريح من localStorage
  const enablePinLock = useCallback(
    async (newPin: string): Promise<{ ok: boolean; error?: string }> => {
      if (!/^\d{6}$/.test(newPin)) {
        return {
          ok: false,
          error:
            settings.language === "ar"
              ? "أدخل رمز PIN مكوّن من 6 أرقام"
              : "Enter a 6-digit numeric PIN",
        };
      }
      if (!masterKeyRef.current) {
        masterKeyRef.current = (await getOrCreateLocalMasterKey()) || (await generateAesKey());
      }
      await protectLocalMasterKeyWithPin(masterKeyRef.current, newPin);
      const { hash, salt } = await hashPin(newPin);
      await updateSettings({
        pinEnabled: true,
        pinLength: newPin.length,
        pinHash: hash,
        pinSalt: salt,
      });
      return { ok: true };
    },
    [settings.language, updateSettings]
  );

  // إلغاء قفل PIN يشترط التحقق من الرمز الحالي أولاً!
  const disablePinLock = useCallback(
    async (currentPin: string): Promise<{ ok: boolean; error?: string }> => {
      if (!settings.pinHash || !settings.pinSalt) {
        await updateSettings({ pinEnabled: false, pinLength: undefined, pinHash: undefined, pinSalt: undefined });
        return { ok: true };
      }
      const valid = await verifyPin(currentPin, settings.pinHash, settings.pinSalt);
      if (!valid) {
        return {
          ok: false,
          error:
            settings.language === "ar"
              ? "رمز الـ PIN الحالي غير صحيح"
              : "Current PIN is incorrect",
        };
      }
      if (masterKeyRef.current) {
        await saveLocalMasterKey(masterKeyRef.current);
      }
      await clearBiometricStorage();
      await updateSettings({
        pinEnabled: false,
        pinLength: undefined,
        pinHash: undefined,
        pinSalt: undefined,
        biometricEnabled: false,
        biometricCredentialId: undefined,
      });
      setIsLocked(false);
      return { ok: true };
    },
    [settings.language, settings.pinHash, settings.pinSalt, updateSettings]
  );

  const enableBiometricUnlock = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (!biometricSupported) {
      return {
        ok: false,
        error:
          settings.language === "ar"
            ? "هذا الجهاز أو المتصفح لا يدعم المصادقة البيومترية"
            : "Biometric unlock is not supported on this device",
      };
    }
    if (!masterKeyRef.current) {
      masterKeyRef.current = (await getOrCreateLocalMasterKey()) || (await generateAesKey());
    }
    try {
      const { credentialId } = await registerBiometricUnlock(
        masterKeyRef.current,
        settings.ownerDisplayName
      );
      await updateSettings({
        biometricEnabled: true,
        biometricCredentialId: credentialId,
      });
      return { ok: true };
    } catch {
      return {
        ok: false,
        error:
          settings.language === "ar"
            ? "تم إلغاء تفعيل البصمة أو تعذر التحقق"
            : "Biometric registration was cancelled or failed",
      };
    }
  }, [biometricSupported, settings.language, settings.ownerDisplayName, updateSettings]);

  const disableBiometricUnlock = useCallback(async () => {
    await clearBiometricStorage();
    await updateSettings({
      biometricEnabled: false,
      biometricCredentialId: undefined,
    });
  }, [updateSettings]);

  const unlockWithBiometrics = useCallback(async (): Promise<boolean> => {
    if (!settings.biometricEnabled || !settings.biometricCredentialId) return false;
    try {
      const key = await verifyBiometricAndUnlock(settings.biometricCredentialId);
      if (!key) return false;
      masterKeyRef.current = key;
      setIsLocked(false);
      return true;
    } catch {
      return false;
    }
  }, [settings.biometricEnabled, settings.biometricCredentialId]);

  const unlockWithPin = useCallback(
    async (pin: string): Promise<boolean> => {
      if (!settings.pinHash || !settings.pinSalt) {
        setIsLocked(false);
        return true;
      }
      const ok = await verifyPin(pin, settings.pinHash, settings.pinSalt);
      if (!ok) return false;
      const unwrapped = await unlockLocalMasterKeyWithPin(pin);
      masterKeyRef.current = unwrapped || (await generateAesKey());
      setIsLocked(false);
      return true;
    },
    [settings.pinHash, settings.pinSalt]
  );

  const resetForgotPinVault = useCallback(async () => {
    clearStoredLocalMasterKeys();
    await clearBiometricStorage();
    masterKeyRef.current = await getOrCreateLocalMasterKey();
    await resetToCleanVault();
    await updateSettings({
      pinEnabled: false,
      pinLength: undefined,
      pinHash: undefined,
      pinSalt: undefined,
      biometricEnabled: false,
      biometricCredentialId: undefined,
      onboardingCompleted: false,
    });
    setIsLocked(false);
    await refreshAll();
  }, [refreshAll, updateSettings]);

  const loadDemoData = useCallback(async () => {
    await seedDemoVaultData();
    await refreshAll();
    showToast(
      settings.language === "ar"
        ? "تم تحميل بيانات تجريبية للاستكشاف"
        : "Sample demo data loaded"
    );
  }, [refreshAll, settings.language, showToast]);

  const clearDemoData = useCallback(async () => {
    await resetToCleanVault();
    await refreshAll();
    showToast(
      settings.language === "ar"
        ? "تم تصفير الخزنة — أنت جاهز لبياناتك الحقيقية"
        : "Vault cleared — ready for your real data"
    );
  }, [refreshAll, settings.language, showToast]);

  // تصفير الخزنة المؤكّد: يشترط التحقق من كلمة مرور الحساب عند تسجيل الدخول السحابي (أو رمز الـ PIN محلياً)
  const resetVaultConfirmed = useCallback(
    async (verificationSecret?: string): Promise<{ ok: boolean; error?: string }> => {
      const isAr = settings.language === "ar";

      if (cloudUser?.email) {
        if (!verificationSecret || !verificationSecret.trim()) {
          return {
            ok: false,
            error: isAr
              ? "أدخل كلمة مرور حسابك لتأكيد تصفير الخزنة"
              : "Enter your account password to confirm vault reset",
          };
        }
        const check = await signInWithEmailPassword(cloudUser.email, verificationSecret);
        if (check.error) {
          return {
            ok: false,
            error: isAr ? "كلمة مرور الحساب غير صحيحة" : "Incorrect account password",
          };
        }
      } else if (settings.pinEnabled && settings.pinHash && settings.pinSalt) {
        if (!verificationSecret || !(await verifyPin(verificationSecret, settings.pinHash, settings.pinSalt))) {
          return {
            ok: false,
            error: isAr ? "رمز الـ PIN غير صحيح" : "Incorrect PIN",
          };
        }
      }

      // إبطال جميع الروابط المشتركة النشطة قبل التصفير
      const existingContacts = await db.contacts.toArray();
      for (const c of existingContacts) {
        if (c.shareToken) {
          await revokeSharedLedgerToken(c.shareToken);
        }
      }

      const preservedSettings = {
        ownerDisplayName: settings.ownerDisplayName,
        language: settings.language,
        theme: settings.theme,
        baseCurrency: settings.baseCurrency,
        usdToIqdRate: settings.usdToIqdRate,
        pinEnabled: settings.pinEnabled,
        pinLength: settings.pinLength,
        pinHash: settings.pinHash,
        pinSalt: settings.pinSalt,
        autoLockMinutes: settings.autoLockMinutes,
        biometricEnabled: settings.biometricEnabled,
        biometricCredentialId: settings.biometricCredentialId,
      };

      await resetToCleanVault();
      await db.settings.update("main", {
        ...preservedSettings,
        onboardingCompleted: true,
        isDemoDataLoaded: false,
        updatedAt: new Date().toISOString(),
      });

      if (cloudUser && masterKeyRef.current) {
        try {
          const cleanSnap = await exportFullVaultSnapshot();
          await pushEncryptedVaultToCloud(cloudUser.id, masterKeyRef.current, cleanSnap);
          await db.settings.update("main", { lastCloudSyncAt: new Date().toISOString() });
        } catch (err) {
          console.warn("Cloud clean vault push error:", err);
        }
      }

      await refreshAll();
      showToast(
        isAr
          ? "تم تصفير الخزنة بنجاح — يمكنك البدء من جديد"
          : "Vault reset successfully — ready to start fresh"
      );
      return { ok: true };
    },
    [cloudUser, refreshAll, settings, showToast]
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
      if (!existing) return;
      await db.transactions.delete(id);
      if (existing.contactId) {
        await syncContactSharedLedgerIfActive(existing.contactId);
      }
      await refreshAll();
      scheduleCloudBackup();
      showToast(settings.language === "ar" ? "تم حذف الحركة" : "Transaction deleted", {
        label: settings.language === "ar" ? "تراجع" : "Undo",
        onUndo: () => {
          void (async () => {
            await db.transactions.put(existing);
            if (existing.contactId) {
              await syncContactSharedLedgerIfActive(existing.contactId);
            }
            await refreshAll();
            scheduleCloudBackup();
          })();
        },
      });
    },
    [refreshAll, scheduleCloudBackup, settings.language, showToast, syncContactSharedLedgerIfActive]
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
        : process.env.NEXT_PUBLIC_APP_URL || "https://kanz-opal.vercel.app";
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

  const registerWithEmail = useCallback(
    async (email: string, password: string, displayName?: string) => {
      const res = await signUpWithEmailPassword(email, password, displayName);
      if (res.error) return { ok: false, error: res.error };

      if (!masterKeyRef.current) {
        masterKeyRef.current = (await getOrCreateLocalMasterKey()) || (await generateAesKey());
      }

      if (res.user && !res.needsEmailConfirmation && masterKeyRef.current) {
        setCloudUser(res.user);
        setSyncStatus("syncing");
        try {
          // عدم نقل البيانات التجريبية إطلاقاً عند إنشاء حساب حقيقي جديد
          const currentLocalSettings = await db.settings.get("main");
          if (currentLocalSettings?.isDemoDataLoaded) {
            await resetToCleanVault();
          }

          const wrapped = await wrapMasterKeyWithPassword(masterKeyRef.current, password);
          await saveWrappedMasterKey(res.user.id, wrapped);
          if (displayName) {
            await db.settings.update("main", {
              ownerDisplayName: displayName,
              onboardingCompleted: true,
              isDemoDataLoaded: false,
            });
          } else {
            await db.settings.update("main", {
              onboardingCompleted: true,
              isDemoDataLoaded: false,
            });
          }
          const snapshot = await exportFullVaultSnapshot();
          await pushEncryptedVaultToCloud(res.user.id, masterKeyRef.current, snapshot);
          await syncAllActiveSharedLedgersToCloud(res.user.id);
          await db.settings.update("main", { lastCloudSyncAt: new Date().toISOString() });
          await refreshAll();
          setSyncStatus("synced");
        } catch (err) {
          console.warn("Initial cloud vault push:", err);
          setSyncStatus("error");
        }
      }
      return { ok: true, needsConfirmation: res.needsEmailConfirmation };
    },
    [refreshAll, syncAllActiveSharedLedgersToCloud]
  );

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      const res = await signInWithEmailPassword(email, password);
      if (res.error || !res.user) {
        return { ok: false, error: res.error || "Login failed" };
      }
      setCloudUser(res.user);
      setSyncStatus("syncing");
      try {
        const bundle = await fetchWrappedMasterKey(res.user.id);
        if (bundle) {
          const unwrappedKey = await unwrapMasterKeyWithPassword(bundle, password);
          masterKeyRef.current = unwrappedKey;
          if (!settings.pinEnabled) {
            await saveLocalMasterKey(unwrappedKey);
          }
          const cloudSnap = await pullEncryptedVaultFromCloud(res.user.id, unwrappedKey);
          if (cloudSnap) {
            await importFullVaultSnapshot({
              ...cloudSnap,
              settings: { ...cloudSnap.settings, onboardingCompleted: true, isDemoDataLoaded: false },
            });
            await refreshAll();
          }
        } else {
          // تنظيف البيانات التجريبية قبل أول مزامنة لحساب حقيقي
          const currentLocalSettings = await db.settings.get("main");
          if (currentLocalSettings?.isDemoDataLoaded) {
            await resetToCleanVault();
          }
          if (!masterKeyRef.current) {
            masterKeyRef.current = (await getOrCreateLocalMasterKey()) || (await generateAesKey());
          }
          const wrapped = await wrapMasterKeyWithPassword(masterKeyRef.current, password);
          await saveWrappedMasterKey(res.user.id, wrapped);
          const snapshot = await exportFullVaultSnapshot();
          await pushEncryptedVaultToCloud(res.user.id, masterKeyRef.current, snapshot);
        }
        await syncAllActiveSharedLedgersToCloud(res.user.id);
        await db.settings.update("main", {
          lastCloudSyncAt: new Date().toISOString(),
          onboardingCompleted: true,
        });
        await refreshAll();
        setSyncStatus("synced");
        return { ok: true };
      } catch (err) {
        console.warn("Vault unlock error:", err);
        setSyncStatus("error");
        return {
          ok: false,
          error:
            settings.language === "ar"
              ? "تم تسجيل الدخول لكن تعذر فتح النسخة المشفّرة بكلمة المرور هذه"
              : "Signed in, but could not unlock encrypted vault with this password",
        };
      }
    },
    [refreshAll, settings.language, settings.pinEnabled, syncAllActiveSharedLedgersToCloud]
  );

  const syncCloudNow = useCallback(async () => {
    if (!cloudUser || !masterKeyRef.current) return;
    setSyncStatus("syncing");
    try {
      const snapshot = await exportFullVaultSnapshot();
      await pushEncryptedVaultToCloud(cloudUser.id, masterKeyRef.current, snapshot);
      await syncAllActiveSharedLedgersToCloud(cloudUser.id);
      const now = new Date().toISOString();
      await updateSettings({ lastCloudSyncAt: now });
      setSyncStatus("synced");
      showToast(
        settings.language === "ar" ? "تمت مزامنة بياناتك بنجاح" : "Encrypted vault synced"
      );
    } catch {
      setSyncStatus("error");
      showToast(settings.language === "ar" ? "تعذرت المزامنة حالياً" : "Sync failed");
    }
  }, [cloudUser, settings.language, showToast, syncAllActiveSharedLedgersToCloud, updateSettings]);

  const logoutCloud = useCallback(async () => {
    await signOutFromSupabase();
    setCloudUser(null);
    showToast(settings.language === "ar" ? "تم تسجيل الخروج" : "Signed out");
  }, [settings.language, showToast]);

  // تصدير نسخة احتياطية مشفّرة بكلمة مرور بدون تضمين أي مفتاح خام في الملف!
  const exportEncryptedBackupFile = useCallback(
    async (password: string): Promise<{ ok: boolean; error?: string }> => {
      if (password.length < 10) {
        return {
          ok: false,
          error:
            settings.language === "ar"
              ? "أدخل كلمة مرور قوية من 10 أحرف على الأقل لحماية ملف النسخة"
              : "Enter a strong password of at least 10 characters",
        };
      }
      const snapshot = await exportFullVaultSnapshot();
      const bundle = await encryptBackupWithPassword(snapshot, password);
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `kanz-backup-${new Date().toISOString().slice(0, 10)}.kanz`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(
        settings.language === "ar"
          ? "تم تنزيل النسخة الاحتياطية المحمية بكلمة مرور (.kanz)"
          : "Password-protected backup downloaded (.kanz)"
      );
      return { ok: true };
    },
    [settings.language, showToast]
  );

  // استيراد وفك تشفير نسخة .kanz بكلمة مرور المستخدم فقط
  const importEncryptedBackupFile = useCallback(
    async (file: File, password: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as {
          app?: string;
          version?: number;
          salt?: string;
          iterations?: number;
          payload?: { ciphertext: string; iv: string };
        };
        const snapshot = await decryptBackupWithPassword<VaultSnapshot>(parsed, password);
        await importFullVaultSnapshot(snapshot);
        await refreshAll();
        showToast(
          settings.language === "ar"
            ? "تم استيراد النسخة الاحتياطية بنجاح"
            : "Backup imported successfully"
        );
        return { ok: true };
      } catch {
        return {
          ok: false,
          error:
            settings.language === "ar"
              ? "كلمة المرور غير صحيحة أو الملف غير صالح"
              : "Incorrect password or invalid backup file",
        };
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
    biometricSupported,
    unlockWithPin,
    unlockWithBiometrics,
    enableBiometricUnlock,
    disableBiometricUnlock,
    resetForgotPinVault,
    cloudConfigured,
    cloudUser,
    syncStatus,
    toast,
    showToast,
    authModalOpen,
    authModalMode,
    openAuthModal,
    closeAuthModal,
    canInstallPwa: Boolean(deferredPrompt),
    isIosSafari,
    triggerPwaInstall,
    refreshAll,
    updateSettings,
    toggleLanguage,
    toggleTheme,
    togglePrivacyMode,
    enablePinLock,
    disablePinLock,
    loadDemoData,
    clearDemoData,
    resetVaultConfirmed,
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
    registerWithEmail,
    loginWithEmail,
    syncCloudNow,
    logoutCloud,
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
