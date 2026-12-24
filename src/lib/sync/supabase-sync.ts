import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import {
  decryptJson,
  encryptJson,
  importKeyFromBase64Url,
} from "@/lib/crypto/vault-crypto";
import type {
  Contact,
  EncryptedPayload,
  SharedLedgerPayload,
  VaultSnapshot,
  WrappedKeyBundle,
} from "@/types/kanz";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

export function isSupabaseConfigured(): boolean {
  return (
    Boolean(SUPABASE_URL) &&
    Boolean(SUPABASE_ANON_KEY) &&
    !SUPABASE_URL.includes("YOUR_PROJECT_ID") &&
    !SUPABASE_ANON_KEY.includes("YOUR_SUPABASE_ANON_KEY")
  );
}

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return cachedClient;
}

/**
 * إنشاء حساب سحابي فوري بالبريد الإلكتروني وكلمة المرور (يعمل مباشرة على Supabase بدون أي إعدادات إضافية)
 */
export async function signUpWithEmailPassword(
  email: string,
  password: string,
  displayName?: string
): Promise<{ user: User | null; needsEmailConfirmation: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { user: null, needsEmailConfirmation: false, error: "SUPABASE_NOT_CONFIGURED" };
  }
  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: { display_name: displayName || "كنز" },
      emailRedirectTo:
        typeof window !== "undefined" ? `${window.location.origin}/settings` : undefined,
    },
  });
  if (error) {
    return { user: null, needsEmailConfirmation: false, error: error.message };
  }
  return {
    user: data.user || null,
    needsEmailConfirmation: !data.session,
  };
}

/**
 * تسجيل الدخول الفوري بالبريد الإلكتروني وكلمة المرور
 */
export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<{ user: User | null; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { user: null, error: "SUPABASE_NOT_CONFIGURED" };
  }
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) {
    return { user: null, error: error.message };
  }
  return { user: data.user || null };
}

/**
 * حفظ واسترجاع حزمة المفتاح الرئيسي المغلّف (Zero-Knowledge Cross-Device Sync)
 */
export async function saveWrappedMasterKey(
  userId: string,
  bundle: WrappedKeyBundle
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  const { error } = await client.from("vault_key_bundles").upsert(
    {
      user_id: userId,
      wrapped_key: bundle.wrapped_key,
      iv: bundle.iv,
      salt: bundle.salt,
      iterations: bundle.iterations,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );
  if (error) throw new Error(error.message);
}

export async function fetchWrappedMasterKey(userId: string): Promise<WrappedKeyBundle | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client
    .from("vault_key_bundles")
    .select("wrapped_key, iv, salt, iterations")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return null;
  return data as WrappedKeyBundle;
}

/**
 * تسجيل الدخول عبر Google OAuth (خيار متقدم عند تفعيل Google Provider في Supabase)
 */
export async function signInWithGoogle(): Promise<{ error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { error: "SUPABASE_NOT_CONFIGURED" };
  }
  const redirectTo =
    typeof window !== "undefined" ? `${window.location.origin}/settings` : undefined;

  const { error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      scopes: "https://www.googleapis.com/auth/drive.appdata",
      queryParams: {
        access_type: "offline",
        prompt: "consent",
      },
    },
  });
  return { error: error?.message };
}

export async function signOutFromSupabase(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.auth.signOut();
}

export async function getCurrentCloudSession(): Promise<{
  user: User | null;
  googleProviderToken: string | null;
}> {
  const client = getSupabaseClient();
  if (!client) return { user: null, googleProviderToken: null };
  const { data } = await client.auth.getSession();
  return {
    user: data.session?.user || null,
    googleProviderToken: data.session?.provider_token || null,
  };
}

/**
 * مزامنة لقطة الخزنة المشفّرة بالكامل مع جدول vault_blobs في Supabase
 */
export async function pushEncryptedVaultToCloud(
  userId: string,
  masterKey: CryptoKey,
  snapshot: VaultSnapshot
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const encrypted = await encryptJson(masterKey, snapshot);
  const { error } = await client.from("vault_blobs").upsert(
    {
      user_id: userId,
      entity_type: "settings",
      entity_id: "full_snapshot_v1",
      ciphertext: encrypted.ciphertext,
      iv: encrypted.iv,
      version: 1,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,entity_type,entity_id" }
  );
  if (error) {
    throw new Error(error.message);
  }
}

export async function pullEncryptedVaultFromCloud(
  userId: string,
  masterKey: CryptoKey
): Promise<VaultSnapshot | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  const { data, error } = await client
    .from("vault_blobs")
    .select("ciphertext, iv, updated_at")
    .eq("user_id", userId)
    .eq("entity_type", "settings")
    .eq("entity_id", "full_snapshot_v1")
    .maybeSingle();

  if (error || !data) return null;
  return decryptJson<VaultSnapshot>(masterKey, data.ciphertext, data.iv);
}

// ============================================================================
// الروابط الحية المشفرة (Encrypted Live Share Links)
// ============================================================================

const LOCAL_SHARE_PREFIX = "kanz_local_shared_ledger_";

export interface StoredSharedRecord {
  share_token: string;
  ciphertext: string;
  iv: string;
  is_active: boolean;
  updated_at: string;
}

/**
 * نشر أو تحديث كشف حساب مشفر للرابط الحي (يُحفظ محلياً + في Supabase عند التفعيل)
 */
export async function publishSharedLedger(params: {
  contact: Contact;
  payload: SharedLedgerPayload;
  userId?: string | null;
}): Promise<void> {
  const { contact, payload, userId } = params;
  if (!contact.shareToken || !contact.shareKeyBase64Url) return;

  const shareKey = await importKeyFromBase64Url(contact.shareKeyBase64Url);
  const encrypted: EncryptedPayload = await encryptJson(shareKey, payload);
  const now = new Date().toISOString();

  const localRecord: StoredSharedRecord = {
    share_token: contact.shareToken,
    ciphertext: encrypted.ciphertext,
    iv: encrypted.iv,
    is_active: contact.shareEnabled,
    updated_at: now,
  };

  // تخزين محلي مشفر للمعاينة الفورية وللعمل الأوفلاين
  if (typeof window !== "undefined") {
    window.localStorage.setItem(
      `${LOCAL_SHARE_PREFIX}${contact.shareToken}`,
      JSON.stringify(localRecord)
    );
  }

  // الرفع الفوري إلى Supabase للروابط الحية العالمية
  const client = getSupabaseClient();
  if (client && userId) {
    const { error } = await client.from("shared_ledgers").upsert(
      {
        share_token: contact.shareToken,
        owner_id: userId,
        contact_entity_id: contact.id,
        ciphertext: encrypted.ciphertext,
        iv: encrypted.iv,
        is_active: contact.shareEnabled,
        updated_at: now,
      },
      { onConflict: "share_token" }
    );
    if (error) {
      console.error("Failed to sync shared ledger to Supabase:", error.message);
    }
  }
}

export async function revokeSharedLedgerToken(shareToken: string): Promise<void> {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(`${LOCAL_SHARE_PREFIX}${shareToken}`);
  }
  const client = getSupabaseClient();
  if (client) {
    await client.from("shared_ledgers").delete().eq("share_token", shareToken);
  }
}

/**
 * قراءة كشف الحساب المشفر من Supabase (أو التخزين المحلي في وضع المعاينة المحلية)
 */
export async function fetchSharedLedgerCiphertext(
  shareToken: string
): Promise<StoredSharedRecord | null> {
  const client = getSupabaseClient();
  if (client) {
    const { data, error } = await client
      .from("shared_ledgers")
      .select("share_token, ciphertext, iv, is_active, updated_at")
      .eq("share_token", shareToken)
      .eq("is_active", true)
      .maybeSingle();

    if (!error && data) {
      return data as StoredSharedRecord;
    }
  }

  // fallback للمعاينة المحلية المشفرة على نفس الجهاز
  if (typeof window !== "undefined") {
    const raw = window.localStorage.getItem(`${LOCAL_SHARE_PREFIX}${shareToken}`);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredSharedRecord;
      if (parsed.is_active) return parsed;
    }
  }

  return null;
}

/**
 * الاشتراك اللحظي بالتحديثات (Supabase Realtime + أحداث التخزين المحلي)
 */
export function subscribeToSharedLedger(
  shareToken: string,
  onUpdate: (record: StoredSharedRecord | null) => void
): () => void {
  const cleanups: Array<() => void> = [];

  const client = getSupabaseClient();
  if (client) {
    const channel = client
      .channel(`shared_ledger:${shareToken}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "shared_ledgers",
          filter: `share_token=eq.${shareToken}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            onUpdate(null);
            return;
          }
          const rec = payload.new as StoredSharedRecord;
          onUpdate(rec?.is_active ? rec : null);
        }
      )
      .subscribe();

    cleanups.push(() => {
      void client.removeChannel(channel);
    });
  }

  if (typeof window !== "undefined") {
    const storageKey = `${LOCAL_SHARE_PREFIX}${shareToken}`;
    const handler = (e: StorageEvent) => {
      if (e.key !== storageKey) return;
      if (!e.newValue) {
        onUpdate(null);
        return;
      }
      try {
        const parsed = JSON.parse(e.newValue) as StoredSharedRecord;
        onUpdate(parsed.is_active ? parsed : null);
      } catch {
        onUpdate(null);
      }
    };
    window.addEventListener("storage", handler);
    cleanups.push(() => window.removeEventListener("storage", handler));
  }

  return () => {
    cleanups.forEach((fn) => fn());
  };
}
